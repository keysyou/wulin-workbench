import { lookup } from "node:dns/promises";
import ip from "ipaddr.js";
import { Agent, fetch } from "undici";
export const runtime = "nodejs";
export async function POST(req: Request) {
  let agent: Agent | undefined;
  try {
    if (!req.headers.get("content-type")?.startsWith("application/json"))
      throw Error("请求格式错误");
    const { url, key, body, model, session, protocol } = await req.json();
    const target = new URL(url);
    if (
      target.protocol !== "https:" ||
      target.username ||
      target.password ||
      target.port
    )
      throw Error("请使用标准 HTTPS 公网地址");
    const { address, family } = await lookup(target.hostname, { family: 4 });
    if (ip.parse(address).range() !== "unicast") throw Error("仅支持公网服务");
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
      signal: AbortSignal.timeout(model ? 60000 : 22000),
    });
    if (!response.ok)
      throw Error(
        `服务返回 HTTP ${response.status}，请检查地址、密钥或服务状态`,
      );
    let data,
      raw = "";
    const decoder = new TextDecoder();
    const stream = response.headers
      .get("content-type")
      ?.includes("text/event-stream");
    if (response.body)
      for await (const chunk of response.body) {
        raw += decoder.decode(chunk, { stream: true });
        if (raw.length > 3000000) throw Error("响应过长");
        if (stream) {
          for (const part of raw.split(/\r?\n\r?\n/)) {
            try {
              const item = JSON.parse(
                part
                  .split(/\r?\n/)
                  .filter((x) => x.startsWith("data:"))
                  .map((x) => x.slice(5))
                  .join("\n"),
              );
              if (item.id === body.id) data = item;
            } catch {}
          }
          if (data) break;
        }
      }
    if (!stream && raw) data = JSON.parse(raw);
    if (data?.error) throw Error(data.error.message || "远端调用失败");
    if (body.id && !data) throw Error("未收到 MCP 回执");
    return Response.json({
      data,
      session: response.headers.get("mcp-session-id"),
    });
  } catch (e) {
    return Response.json(
      { error: e instanceof Error ? e.message : "连接失败" },
      { status: 400 },
    );
  } finally {
    await agent?.destroy();
  }
}
