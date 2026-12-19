import type { Response as UpstreamResponse } from "undici";

// Only these local messages may reach the client. Transport and upstream
// errors sometimes contain credentials, query strings or the submitted prompt.
export class BridgeError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

const METHODS = new Set([
  "initialize",
  "notifications/initialized",
  "tools/list",
  "tools/call",
  "ping",
]);

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function header(value: unknown) {
  if (value == null || value === "") return "";
  if (typeof value !== "string" || !/^[\x21-\x7e]{1,8192}$/.test(value)) {
    throw new BridgeError("密钥、会话或协议版本格式不正确");
  }
  return value;
}

// Measure the bytes actually received, including decoded chunked responses.
async function* textChunks(
  body: Request["body"] | UpstreamResponse["body"],
  limit: number,
  tooLarge: BridgeError,
) {
  if (!body) return;
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let complete = false;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      limit -= value.byteLength;
      if (limit < 0) throw tooLarge;
      const text = decoder.decode(value, { stream: true });
      if (text) yield text;
    }
    complete = true;
    yield decoder.decode();
  } finally {
    if (!complete) void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

export async function readRequest(req: Request) {
  const origin = req.headers.get("origin");
  const host = req.headers.get("host") ?? new URL(req.url).host;
  if (
    (origin && origin !== "https://" + host && origin !== "http://" + host) ||
    ["cross-site", "same-site"].includes(
      req.headers.get("sec-fetch-site") ?? "",
    )
  ) {
    throw new BridgeError("仅允许从本站发起请求", 403);
  }
  if (
    !/^application\/json\s*(?:;|$)/i.test(req.headers.get("content-type") ?? "")
  ) {
    throw new BridgeError("请使用 JSON 格式", 415);
  }
  const limit = 1_048_576;
  const tooLarge = new BridgeError("请求不能超过 1 MiB", 413);
  if (Number(req.headers.get("content-length")) > limit) throw tooLarge;
  let text = "";
  for await (const part of textChunks(req.body, limit, tooLarge)) text += part;
  const invalid = new BridgeError("请求格式错误");
  let input: unknown;
  try {
    input = JSON.parse(text);
  } catch {
    throw invalid;
  }
  if (!record(input) || !record(input.body) || typeof input.url !== "string") {
    throw invalid;
  }
  const { body } = input;
  const model = input.model === true;
  if (model) {
    if (
      typeof body.model !== "string" ||
      !body.model.trim() ||
      !Array.isArray(body.messages) ||
      !body.messages.length ||
      body.stream
    ) {
      throw new BridgeError("请使用非流式的聊天补全请求");
    }
  } else if (
    body.jsonrpc !== "2.0" ||
    typeof body.method !== "string" ||
    !METHODS.has(body.method) ||
    (body.method === "notifications/initialized"
      ? body.id !== undefined
      : typeof body.id !== "string" && typeof body.id !== "number")
  ) {
    throw new BridgeError("不支持的 MCP 请求");
  }
  return {
    body,
    model,
    url: input.url,
    key: header(input.key),
    session: header(input.session),
    protocol: header(input.protocol),
  };
}

// Parse each line once. A CRLF pair, a UTF-8 character or a JSON payload may
// cross a chunk boundary. Servers can keep the stream open after our reply.
async function* events(chunks: AsyncIterable<string>) {
  let pending = "";
  let afterCR = false;
  const data: string[] = [];
  for await (let chunk of chunks) {
    if (!chunk) continue;
    if (afterCR && chunk[0] === "\n") chunk = chunk.slice(1);
    afterCR = chunk.endsWith("\r");
    const lines = chunk.split(/\r\n?|\n/);
    lines[0] = pending + lines[0];
    pending = lines.pop()!;
    for (const line of lines) {
      if (line.startsWith("data:")) data.push(line.slice(5).replace(/^ /, ""));
      else if (!line && data.length) {
        yield data.join("\n");
        data.length = 0;
      }
    }
  }
  if (pending.startsWith("data:")) data.push(pending.slice(5));
  if (data.length) yield data.join("\n");
}

function parse(text: string) {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new BridgeError("服务未返回有效的 JSON，请检查接口地址", 502);
  }
}

function checkReply(value: unknown, model: boolean, id: unknown) {
  if (record(value)) {
    if (value.error != null) {
      const code = record(value.error) ? value.error.code : undefined;
      const suffix = Number.isSafeInteger(code) ? `（错误码 ${code}）` : "";
      throw new BridgeError(
        (model ? "模型调用失败" : "MCP 调用失败") + suffix,
        502,
      );
    }
    if (model && Array.isArray(value.choices)) {
      const message: unknown = value.choices[0]?.message;
      if (
        record(message) &&
        ((typeof message.content === "string" && message.content.trim()) ||
          (Array.isArray(message.content) && message.content.length) ||
          (Array.isArray(message.tool_calls) && message.tool_calls.length))
      )
        return value;
    }
    if (
      !model &&
      value.id === id &&
      "result" in value &&
      !("method" in value) &&
      (value.jsonrpc === undefined || value.jsonrpc === "2.0")
    )
      return value;
  }
  throw new BridgeError(
    model ? "模型没有返回有效消息" : "未收到对应的 MCP 回执",
    502,
  );
}

export async function readResponse(
  response: UpstreamResponse,
  model: boolean,
  id: unknown,
) {
  if (!response.ok) {
    throw new BridgeError(
      `服务返回 HTTP ${response.status}，请检查地址、密钥或服务状态`,
      502,
    );
  }
  const stream = response.headers
    .get("content-type")
    ?.toLowerCase()
    .includes("text/event-stream");
  const notification = !model && id === undefined;
  if (
    notification &&
    (stream || response.status === 202 || response.status === 204)
  ) {
    return;
  }
  const chunks = textChunks(
    response.body,
    3_000_000,
    new BridgeError("响应过长", 502),
  );
  if (stream) {
    if (model) throw new BridgeError("请将模型接口设置为非流式响应", 502);
    for await (const data of events(chunks)) {
      const text = data.trim();
      if (text === "[DONE]") break;
      if (!text || /^(ping|pong|heartbeat)$/i.test(text)) continue;
      const reply = parse(data);
      if (!record(reply) || "method" in reply) continue;
      if (reply.id === id || (reply.id == null && reply.error != null)) {
        return checkReply(reply, false, id);
      }
    }
    throw new BridgeError("未收到对应的 MCP 回执", 502);
  }
  let text = "";
  for await (const part of chunks) text += part;
  if (notification && !text.trim()) return;
  return checkReply(parse(text), model, id);
}
