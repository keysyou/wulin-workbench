import { chromium } from "playwright-core";
import { strict as assert } from "node:assert";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { mkdir } from "node:fs/promises";
const url = pathToFileURL(resolve("dist/jianghu-offline.html")).href;
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
});
const errors = [];
await mkdir("dist/previews", { recursive: true });
try {
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
    [1280, 720],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height },
      reducedMotion: "reduce",
      hasTouch: width < 500,
    });
    page.setDefaultTimeout(3500);
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text().slice(0, 150));
    });
    page.on("dialog", (d) => d.accept());
    await page.route(/^https?:/, (r) => {
      errors.push(r.request().url());
      return r.abort();
    });
    await page.goto(url);
    await page.waitForFunction(() => !!localStorage.wulinDemo);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({
      path: "dist/previews/home-" + width + ".png",
      fullPage: true,
    });
    const layout = await page.evaluate(() => [
      document.documentElement.scrollWidth,
      document.documentElement.scrollHeight,
      document.querySelector(".feed").clientHeight,
      document.querySelector(".feed").scrollHeight,
    ]);
    console.log(width, layout);
    assert.equal(layout[0], width);
    if (width === 1280) continue;
    const action = (name) =>
      page.locator('button[data-action="' + name + '"]').click();
    const button = (name) =>
      page.getByRole("button", { name, exact: true }).click();
    const hero = () =>
      page.evaluate(() => JSON.parse(localStorage.wulinDemo).h);
    const close = () => button("关闭");
    await button("全部指令");
    await page.screenshot({
      path: "dist/previews/commands-" + width + ".png",
      fullPage: true,
    });
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "移动" })
      .click();
    await page.screenshot({
      path: "dist/previews/map-" + width + ".png",
      fullPage: true,
    });
    await page.getByRole("button", { name: /渡口/ }).click();
    assert.equal((await hero()).place, "渡口");
    await action("move");
    await page.getByRole("button", { name: /黑石村/ }).click();
    await action("fight");
    await action("eat");
    await action("meditate");
    assert.equal((await hero()).hp, 100);
    for (let i = 0; i < 2; i++) await action("fight");
    await button("行囊");
    await page.screenshot({
      path: "dist/previews/bag-" + width + ".png",
      fullPage: true,
    });
    await button("锁定木剑");
    assert.ok((await hero()).locked.includes("wood"));
    await button("装备");
    assert.equal((await hero()).weapon, "iron");
    await close();
    await action("shop");
    await button("10 铜 · 买入");
    await close();
    assert.equal((await hero()).buns, 3);
    await page.getByLabel("托管设置").click();
    await button("12 回合");
    await button("开启托管");
    await page.waitForFunction(
      () => JSON.parse(localStorage.wulinDemo).h.power >= 20,
      null,
      { timeout: 12000 },
    );
    await action("breakthrough");
    await page.getByText("入品武者·一品", { exact: true }).first().waitFor();
    await page.reload();
    await page.getByText("入品武者·一品", { exact: true }).first().waitFor();
    await action("move");
    await page.getByRole("button", { name: /县城/ }).click();
    await page.screenshot({
      path: "dist/previews/town-" + width + ".png",
      fullPage: true,
    });
    await page.getByTitle("设置", { exact: true }).click();
    await button("存档管理");
    const pending = page.waitForEvent("download");
    await button("导出试玩存档");
    const file = await (await pending).path();
    await button("重新开始试玩");
    assert.equal((await hero()).rank, "凡人");
    await button("本地试玩");
    await page.locator("input[type=file]").setInputFiles(file);
    await page.waitForFunction(
      () => JSON.parse(localStorage.wulinDemo).h.place === "县城",
    );
    await button("全部指令");
    await button("调整快捷栏");
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "购买", exact: true })
      .click();
    await button("保存快捷栏");
    await page.reload();
    await action("buy");
    await page.getByRole("dialog", { name: "商铺" }).waitFor();
    await close();
    await page.close();
  }
  assert.deepEqual(errors, []);
  console.log("离线桌面与手机流程已通过。");
} finally {
  if (errors.length) console.log(errors.slice(0, 10));
  await browser.close();
}
