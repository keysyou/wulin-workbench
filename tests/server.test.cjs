// Run with node --test tests/server.test.cjs. No database or network required.
require("tsx/cjs");
const { test, mock } = require("node:test");
const assert = require("node:assert/strict");
const dns = require("node:dns/promises");
const undici = require("undici");

delete process.env.DATABASE_URL;
delete process.env.NEXT_PUBLIC_DEMO_ONLY;
const lookup = mock.method(dns, "lookup", async (name) => ({
  address: name === "game.example" ? "93.184.216.34" : "127.0.0.1",
  family: 4,
}));
let upstream;
const send = mock.method(undici, "fetch", async () => {
  throw Error("unexpected network request");
});
const { GET } = require("../src/app/api/health/route.ts");
const { POST } = require("../src/app/api/bridge/route.ts");

const key = "secret-test-value";
const rpc = { jsonrpc: "2.0", method: "tools/list", id: 0 };
const chat = {
  model: true,
  body: { model: "test", messages: [{ role: "user", content: "问路" }] },
};
function post(input = {}, headers = {}) {
  return POST(
    new Request("https://client.example/api/bridge", {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify({
        url: "https://game.example/mcp",
        key,
        body: rpc,
        ...input,
      }),
    }),
  );
}

test("health reports a working standalone client without PostgreSQL", async () => {
  const response = await GET();
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true });
});

test("demo mode refuses even well-formed calls before DNS", async () => {
  process.env.NEXT_PUBLIC_DEMO_ONLY = "1";
  try {
    assert.equal((await post()).status, 403);
    assert.equal(lookup.mock.callCount(), 0);
  } finally {
    delete process.env.NEXT_PUBLIC_DEMO_ONLY;
  }
});

test("invalid requests are rejected before a connection is made", async () => {
  assert.equal(
    (await post({}, { origin: "https://other.example" })).status,
    403,
  );
  assert.equal((await post({}, { "content-type": "text/plain" })).status, 415);
  assert.equal((await post({ key: "x\r\ny" })).status, 400);
  assert.equal((await post({ padding: "武".repeat(350_000) })).status, 413);
  assert.equal((await post({}, { "content-length": "9000000" })).status, 413);
  for (const url of [
    "http://game.example",
    "https://a:b@game.example",
    "https://game.example:8080",
    "https://[::1]",
    "https://127.1",
    "https://private.example",
  ]) {
    assert.equal((await post({ url })).status, 400);
  }
  assert.equal(send.mock.callCount(), 0);
});

test("SSE matches ID 0 across UTF-8 and CRLF boundaries, closing a persistent stream", async () => {
  const bytes = new TextEncoder().encode(
    [
      ": heartbeat",
      "",
      "event: ping",
      "data: ping",
      "",
      'data: {"method":"notifications/progress"}',
      "",
      'data: {"id":1,"result":{}}',
      "",
      "event: message",
      'data: {"jsonrpc":"2.0","id":0,',
      'data: "result":{"text":"江湖"}}',
      "",
      "",
    ].join("\r\n"),
  );
  let offset = 0,
    cancelled = false;
  const body = new ReadableStream({
    pull(controller) {
      if (offset < bytes.length)
        controller.enqueue(bytes.slice(offset, ++offset));
    },
    cancel() {
      cancelled = true;
    },
  });
  send.mock.mockImplementationOnce(async (_, options) => {
    upstream = options;
    return new Response(body, {
      headers: {
        "content-type": "text/event-stream; charset=utf-8",
        "mcp-session-id": "new-session",
      },
    });
  });
  const response = await post({
    session: "old-session",
    protocol: "2025-03-26",
  });
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), {
    data: { jsonrpc: "2.0", id: 0, result: { text: "江湖" } },
    session: "new-session",
  });
  assert.equal(cancelled, true);
  assert.equal(upstream.redirect, "error");
  assert.equal(upstream.headers.Authorization, "Bearer " + key);
  assert.equal(upstream.headers["Mcp-Session-Id"], "old-session");
  assert.equal(upstream.headers["MCP-Protocol-Version"], "2025-03-26");
  assert.deepEqual(JSON.parse(upstream.body), rpc);
});

test("MCP initialization notifications accept empty 202 replies", async () => {
  send.mock.mockImplementationOnce(
    async () => new Response(null, { status: 202 }),
  );
  const response = await post({
    body: { jsonrpc: "2.0", method: "notifications/initialized" },
  });
  assert.deepEqual(await response.json(), { session: null });
});

test("non-streamed tool calls are returned unchanged", async () => {
  const data = {
    choices: [{ message: { content: null, tool_calls: [{ id: "action" }] } }],
  };
  send.mock.mockImplementationOnce(async () => Response.json(data));
  assert.deepEqual(await (await post(chat)).json(), { data, session: null });
});

test("reply IDs, byte limit and errors are checked without echoing secrets", async () => {
  const error = { code: -32602, message: key };
  for (const [input, answer] of [
    [{}, () => Response.json({ id: 9, result: {} })],
    [{}, () => Response.json({ id: 0, error })],
    [
      {},
      () =>
        new Response("data: " + JSON.stringify({ id: null, error }) + "\n\n", {
          headers: { "content-type": "text/event-stream" },
        }),
    ],
    [{}, () => Response.json({ id: 0, result: "江".repeat(1_000_000) })],
    [chat, () => Response.json({ error })],
    [chat, () => Response.json({ choices: [] })],
    [chat, () => Response.json({ choices: [{ message: { content: " " } }] })],
    [chat, () => new Response(key, { status: 401 })],
    [chat, () => new Response(key)],
    [
      chat,
      () => {
        throw Error(key);
      },
    ],
  ]) {
    send.mock.mockImplementationOnce(answer);
    const response = await post(input);
    assert.equal(response.status, 502);
    const result = await response.json();
    assert.ok(result.error);
    assert.ok(!JSON.stringify(result).includes(key));
  }
});
