// The portable edition only serves the bundled game and its same-origin bridge.
const { spawn } = require("node:child_process");
const { readFileSync } = require("node:fs");
const { createServer } = require("node:http");
const { join } = require("node:path");

if (Number(process.versions.node.split(".")[0]) < 22) {
  console.error("Please install Node.js 22 or newer.");
  process.exit(1);
}

const { POST } = require("../src/app/api/bridge/route.ts");
const host = "127.0.0.1";
const port = 3329;
const authority = host + ":" + port;
const origin = "http://" + authority;
const html = readFileSync(join(__dirname, "index.html"));

function fail(res, status, error) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    Connection: "close",
  });
  res.end(JSON.stringify({ error }));
}

async function handle(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Content-Security-Policy", "frame-ancestors 'none'");
  res.setHeader("Cross-Origin-Resource-Policy", "same-origin");

  // Reject DNS rebinding, cross-site navigation and requests from other tabs'
  // origins. Do not accept aliases or trust proxy-supplied forwarded headers.
  const site = req.headers["sec-fetch-site"];
  if (
    req.socket.remoteAddress !== host ||
    req.headersDistinct.host?.length !== 1 ||
    req.headers.host !== authority ||
    (req.headers.origin !== undefined && req.headers.origin !== origin) ||
    (site !== undefined && site !== "same-origin" && site !== "none")
  )
    return fail(res, 403, "仅允许本机同源访问");

  if (req.url === "/" || req.url === "/index.html") {
    if (req.method !== "GET" && req.method !== "HEAD")
      return fail(res, 405, "请求方法不支持");
    res.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Length": html.length,
    });
    return res.end(req.method === "GET" ? html : undefined);
  }

  if (req.url !== "/api/bridge") return fail(res, 404, "地址不存在");
  if (req.method !== "POST") return fail(res, 405, "请求方法不支持");
  if (
    req.headers.origin !== origin ||
    (site !== undefined && site !== "same-origin")
  ) {
    return fail(res, 403, "请从本机游戏页面发起请求");
  }

  // Pass the stream through to the shared route so its byte limits, SSRF
  // checks, response handling and timeouts also apply in the portable edition.
  const controller = new AbortController();
  res.once("close", () => controller.abort());
  const request = new Request(origin + req.url, {
    method: "POST",
    headers: req.headers,
    body: req,
    duplex: "half",
    signal: controller.signal,
  });
  const result = await POST(request);
  const bytes = Buffer.from(await result.arrayBuffer());
  res.writeHead(result.status, {
    "Content-Type": "application/json; charset=utf-8",
  });
  res.end(bytes);
}

const server = createServer(
  {
    headersTimeout: 5_000,
    requestTimeout: 15_000,
    keepAliveTimeout: 5_000,
  },
  (req, res) => {
    handle(req, res).catch(() => {
      if (!res.headersSent && !res.destroyed)
        fail(res, 500, "本地服务暂时无法完成请求");
    });
  },
);
server.maxConnections = 32;
server.on("error", (error) => {
  console.error(
    error.code === "EADDRINUSE"
      ? "Port 3329 is already in use. No browser was opened."
      : "Could not start the local game server.",
  );
  process.exitCode = 1;
});

server.listen({ host, port, exclusive: true }, () => {
  const url = origin + "/";
  console.log("Game ready at " + url + "  (Ctrl+C to stop)");
  if (process.platform !== "win32" || process.env.NO_OPEN === "1") return;
  // A fixed URL is the only argument accepted by the Windows browser launcher.
  const cmd = join(
    process.env.SystemRoot || "C:\\Windows",
    "System32",
    "cmd.exe",
  );
  const browser = spawn(cmd, ["/d", "/c", "start", url], {
    windowsHide: true,
    stdio: "ignore",
  });
  browser.on("error", () => console.warn("Open " + url + " in a browser."));
  browser.unref();
});
