import { lookup } from "node:dns/promises";
import ip from "ipaddr.js";
import { Agent, fetch } from "undici";
import { BridgeError, readRequest, readResponse } from "./protocol";

export const runtime = "nodejs";

function reply(value: unknown, status = 200) {
  return Response.json(value, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

function publicEndpoint(url: string) {
  const invalid = new BridgeError("请使用标准 HTTPS 公网地址");
  let target: URL;
  try {
    target = new URL(url);
  } catch {
    throw invalid;
  }
  if (
    target.protocol !== "https:" ||
    target.username ||
    target.password ||
    target.port ||
    target.hash ||
    target.hostname.includes(":") ||
    /(^|\.)(localhost|local|internal)\.?$/i.test(target.hostname)
  )
    throw invalid;
  return target;
}

export async function POST(req: Request) {
  // NEXT_PUBLIC_* is inlined at build time. Also honor a launch-time override.
  const env = process.env;
  if (
    process.env.NEXT_PUBLIC_DEMO_ONLY === "1" ||
    env.NEXT_PUBLIC_DEMO_ONLY === "1"
  ) {
    return reply({ error: "试玩模式不连接外部服务" }, 403);
  }
  let agent: Agent | undefined;
  let signal: AbortSignal | undefined;
  try {
    const { url, key, body, model, session, protocol } = await readRequest(req);
    const target = publicEndpoint(url);
    signal = AbortSignal.any([
      req.signal,
      AbortSignal.timeout(model ? 60_000 : 22_000),
    ]);
    signal.throwIfAborted();
    // Pin the checked address for this request, retaining the original hostname
    // for TLS verification. Never follow a redirect with the user's bearer key.
    const { address, family } = await lookup(target.hostname, { family: 4 });
    if (ip.parse(address).range() !== "unicast")
      throw new BridgeError("仅支持公网服务");
    agent = new Agent({
      connect: {
        autoSelectFamily: false,
        lookup: (_, opts, cb) =>
          opts.all
            ? cb(null, [{ address, family }])
            : cb(null, address, family),
      },
    });
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: model
        ? "application/json"
        : "application/json, text/event-stream",
    };
    if (key) headers.Authorization = "Bearer " + key;
    if (!model && session) headers["Mcp-Session-Id"] = session;
    if (!model && protocol) headers["MCP-Protocol-Version"] = protocol;
    const response = await fetch(target, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      redirect: "error",
      dispatcher: agent,
      signal,
    });
    const data = await readResponse(response, model, body.id);
    return reply({
      data,
      session: model ? null : response.headers.get("mcp-session-id"),
    });
  } catch (error) {
    if (error instanceof BridgeError)
      return reply({ error: error.message }, error.status);
    if (signal?.aborted) return reply({ error: "请求超时或已取消" }, 504);
    return reply({ error: "连接失败，请检查服务地址与网络状态" }, 502);
  } finally {
    await agent?.destroy().catch(() => {});
  }
}
