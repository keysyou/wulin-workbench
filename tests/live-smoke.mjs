// Start the local app first. Set CHROME_PATH, then run node tests/live-smoke.mjs.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const base = new URL(process.env.BASE_URL || "http://127.0.0.1:3319");
assert.ok(
  ["127.0.0.1", "[::1]", "localhost"].includes(base.hostname) &&
    base.protocol === "http:" &&
    !base.username &&
    !base.password,
  "BASE_URL 必须指向本机 HTTP 服务",
);
assert.ok(
  process.env.CHROME_PATH,
  "请设置 CHROME_PATH 指向本机 Chromium 可执行文件",
);

const token = "offline_smoke_fixture_only";
const events = [];
const failures = [];
const tools = ["status", "train"].map((name) => ({
  name,
  description: name === "status" ? "状态" : "练功",
  inputSchema: {
    type: "object",
    properties: { token: { type: "string" } },
    required: ["token"],
  },
}));
let trained = 0;
let allowModel = false;
const modelKey = "mock_model_fixture_only";
let vitals = "气血 90/120 饱食 85";
tools.push({
  name: "buy",
  description: "测试商铺",
  inputSchema: {
    type: "object",
    properties: {
      token: { type: "string" },
      req_id: { type: "string" },
      item: { type: "string", enum: ["肉包子", "粗布衣"] },
      quantity: { type: "integer", minimum: 1, maximum: 20 },
      full: { type: "boolean" },
    },
    required: ["token", "item", "quantity", "full"],
  },
});

// Deliberately supply more than enough stats for nine ranks. The server still
// reports 准武者, so a client-side rerank would fail the visible profile check.
function rpc({ model, body, key }) {
  if (model) {
    assert.ok(allowModel, "循环练功不应调用大模型");
    assert.equal(key, modelKey);
    assert.ok(!JSON.stringify(body).includes(token));
    assert.ok(!JSON.stringify(body).includes(modelKey));
    assert.deepEqual(
      body.tools.map((t) => t.function.name),
      ["status", "train"],
    );
    assert.ok(body.tools.every((t) => !t.function.parameters.properties.token));
    events.push("model");
    return {
      data: {
        choices: [
          {
            message: {
              tool_calls: [{ function: { name: "train", arguments: "{}" } }],
            },
          },
        ],
      },
    };
  }
  const { method, id, params } = body;
  events.push(method === "tools/call" ? params.name : method);
  let result;
  switch (method) {
    case "initialize":
      result = {
        protocolVersion: params.protocolVersion,
        capabilities: { tools: {} },
        serverInfo: { name: "offline-test", version: "1" },
      };
      break;
    case "notifications/initialized":
      return { data: null };
    case "tools/list":
      result = { tools };
      break;
    case "tools/call": {
      assert.equal(params.arguments.token, token, "工具调用须使用本次模拟令牌");
      if (params.name === "buy") {
        assert.equal(params.arguments.item, "肉包子");
        assert.equal(params.arguments.quantity, 6);
        assert.equal(params.arguments.full, false);
        assert.ok(params.arguments.req_id);
        result = { content: [{ type: "text", text: "已核对按钮参数" }] };
        break;
      }
      assert.ok(
        ["status", "train"].includes(params.name),
        "收到非预期正式操作",
      );
      const text =
        params.name === "train"
          ? "离线练功回执第" + ++trained + "式"
          : [
              "姓名：疏影客　境界：准武者　位置：渡口",
              "力/敏/体 " + (200 + trained) + "/190/180",
              vitals + " 银两 1 铜钱 20",
            ].join("\n");
      result = { content: [{ type: "text", text }] };
      break;
    }
    default:
      assert.fail("未知 MCP 方法 " + method);
  }
  return { session: "mock-session", data: { jsonrpc: "2.0", id, result } };
}

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  headless: true,
  args: [
    "--disable-background-networking",
    "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1",
    "--proxy-server=http://127.0.0.1:1",
    "--proxy-bypass-list=localhost;127.0.0.1;[::1]",
  ],
});
try {
  const context = await browser.newContext({
    serviceWorkers: "block",
    viewport: { width: 1440, height: 960 },
  });
  // Intercept before creating any page. The actual bridge never handles a POST.
  await context.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === base.origin && url.pathname === "/api/bridge") {
      try {
        assert.equal(request.method(), "POST");
        const json = rpc(request.postDataJSON());
        return route.fulfill({ json });
      } catch (err) {
        failures.push(err.message);
        return route.fulfill({ status: 400, json: { error: err.message } });
      }
    }
    if (
      url.origin === base.origin &&
      request.method() === "GET" &&
      !url.pathname.startsWith("/api/")
    ) {
      return route.continue();
    }
    failures.push(
      "已拦截意外请求 " + request.method() + " " + url.origin + url.pathname,
    );
    return route.abort();
  });
  await context.routeWebSocket("**/*", (socket) => {
    const url = new URL(socket.url());
    if (
      url.protocol === "ws:" &&
      url.host === base.host &&
      url.pathname.startsWith("/_next/")
    ) {
      socket.connectToServer();
    } else {
      failures.push("已拦截意外 WebSocket " + url.origin);
      socket.close();
    }
  });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.on("pageerror", (error) => failures.push(error.message));
  page.on("dialog", (dialog) => dialog.accept());
  await page.clock.install();
  await page.goto(base.href, { timeout: 30000 });
  const button = (name) => page.getByRole("button", { name, exact: true });
  const heroName = (name) =>
    page.getByRole("heading", { level: 2, name, exact: true }).waitFor();
  const rank = () =>
    page
      .locator("span")
      .filter({ hasText: /^\s*准武者\s*$/ })
      .first()
      .waitFor();
  const settings = () => page.getByTitle("设置", { exact: true }).click();
  const demo = () => page.evaluate(() => JSON.parse(localStorage.wulinDemo).h);
  const startLoop = async () => {
    await page.getByLabel("托管设置", { exact: true }).click();
    await button("开启托管").click();
    await page.getByRole("dialog").waitFor({ state: "hidden" });
  };
  const paint = () =>
    page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
  const tick = async () => {
    // Let React install the next timeout, then skip a whole scheduling interval.
    await paint();
    await page.clock.fastForward(10000);
    await paint();
  };

  await page.waitForFunction(() => !!localStorage.wulinDemo);
  const first = await demo();
  await heroName(first.name);
  await startLoop();
  await tick();
  await page.waitForFunction(
    (xp) => JSON.parse(localStorage.wulinDemo).h.xp > xp,
    first.xp,
  );
  await settings();
  const saved = await demo();
  assert.deepEqual(events, [], "默认试玩与循环练功必须离线");
  assert.deepEqual(failures, []);

  await button("角色接入").click();
  await page.getByLabel("已有角色 Token").fill(token);
  await button("验证并进入江湖").click();
  await heroName("疏影客");
  await rank();
  await tick();
  assert.deepEqual(
    events,
    ["initialize", "notifications/initialized", "tools/list", "status"],
    "切入正式角色后，不应接着执行试玩托管",
  );
  assert.deepEqual(await demo(), saved);
  assert.equal(await page.locator(".actions button").count(), 3);
  await button("全部指令").click();
  await button("调整快捷栏").click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "状态", exact: true })
    .click();
  await button("保存快捷栏").click();
  assert.equal(
    await page.locator(".actions button").first().getAttribute("data-action"),
    "status",
  );

  await button("练功").click();
  await page.getByText("离线练功回执第1式").first().waitFor();
  await rank();
  assert.deepEqual(
    events.slice(4),
    ["train", "status"],
    "练功后应刷新服务端状态",
  );
  assert.equal(
    await page.evaluate(
      (secret) => JSON.stringify(localStorage).includes(secret),
      token,
    ),
    false,
    "身份令牌不能写入 localStorage",
  );
  await button("全部指令").click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "购买", exact: true })
    .click();
  await button("肉包子").click();
  await button("5").click();
  await button("增加数量").click();
  await button("否").click();
  await button("执行购买").click();
  await page.getByText("已核对按钮参数").waitFor();
  assert.deepEqual(events.slice(-2), ["buy", "status"]);

  await settings();
  await button("模型设置").click();
  await page.getByLabel("API Key").fill(modelKey);
  await button("保存配置").click();
  allowModel = true;
  await page.getByLabel("托管设置", { exact: true }).click();
  await button("AI 决策").click();
  await button("1 回合").click();
  await page.getByLabel("行动目标").fill("练功 " + token);
  await button("开启托管").click();
  await tick();
  await page.getByText("离线练功回执第2式", { exact: false }).first().waitFor();
  assert.deepEqual(events.slice(-4), ["status", "model", "train", "status"]);
  allowModel = false;
  await page.getByLabel("托管设置", { exact: true }).click();
  await button("循环练功").click();
  await button("4 回合").click();
  await button("关闭").click();

  vitals = "气血 12/120 饱食 80";
  await startLoop();
  await tick();
  await page.getByText(/托管已暂停/).waitFor();
  assert.equal(trained, 2, "托管前状态发生变化，不得继续练功");
  vitals = "气血 95/120 饱食 80";
  await page.getByTitle("刷新状态").click();
  await page
    .getByText(/气血 95\/120/)
    .first()
    .waitFor();

  await startLoop();
  await tick();
  await page.getByText("离线练功回执第3式").first().waitFor();
  await settings();
  const beforeExit = [...events];
  await button("返回本地试玩").click();
  await heroName(saved.name);
  await tick();
  assert.deepEqual(events, beforeExit, "退出正式角色后不应再调用桥接服务");
  assert.deepEqual(
    await demo(),
    saved,
    "切回试玩后应恢复原进度且停止正式服托管",
  );
  assert.deepEqual(failures, []);
  console.log(
    "通过：试玩离线、模拟登录、服务端境界、练功回执、双向切换及托管停止。",
  );
} catch (error) {
  console.error("模拟请求记录", events, "拦截与页面错误", failures);
  throw error;
} finally {
  await browser.close();
}
