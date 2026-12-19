// Run from the project root with npm test.
import assert from "node:assert/strict";
import test from "node:test";
import {
  demoBag,
  demoEncounter,
  demoProgress,
  demoShop,
  grades,
  localTools,
  locations,
  parseHero,
  play,
  checkAutoStatus,
  start,
} from "./game.ts";
import { shortcutList, availableAuto } from "./client.ts";

test("正式托管需要完整的气血与饱食回执，并包含临界值", () => {
  for (const text of [
    "姓名：测试侠",
    "气血 70/100",
    "气血 70 饱食 50",
    "气血 30/100 饱食 20",
    "气血 95/100 饱食 14",
  ])
    assert.ok(checkAutoStatus(text));
  assert.equal(checkAutoStatus("【气血】31/100　饱食度：15"), "");
  assert.equal(checkAutoStatus("| HP | 31 / 100 | 饱食 | 15 |"), "");
});
test("快捷栏适配工具增减，托管不选需要额外参数的工具", () => {
  const tools = ["join", "status", "train", "meditate"].map((name) => ({
    name,
    inputSchema: { required: name === "train" ? ["action"] : ["token"] },
  }));
  assert.deepEqual(
    shortcutList(
      tools,
      ["fight", "train", "move"],
      ["meditate", "join", "meditate", "unknown"],
    ),
    ["meditate", "train", "status"],
  );
  assert.deepEqual(
    availableAuto(tools).map((t) => t.name),
    ["status", "meditate"],
  );
});

const act = (h, action, item) => play(h, action, { item }).h;
const move = (h, location) => play(h, "move", { location }).h;
const coins = (h) => h.silver * 100 + h.coin;

test("正式状态使用服务端境界，未返回境界时保留原值", () => {
  const h = parseHero("力/敏/体 200/200/200\n境界：准武者", start);
  assert.equal(h.rank, "准武者");
  assert.equal(h.body, 200);
  assert.equal(parseHero("力 300 敏 300 体 300", h).rank, h.rank);
  assert.equal(
    parseHero("【入品武者·三品】 力敏体 10/10/10", h).rank,
    "入品武者·三品",
  );
  assert.equal(
    parseHero("凡人\n当前境界：入品武者·一品", h).rank,
    "入品武者·一品",
  );
  assert.equal(parseHero('{"rank":"先天宗师"}', h).rank, "先天宗师");
  const bracketed = parseHero(
    "身份：掌门\n【境界】入品武者（五品）\n银两 3 铜钱 20",
    h,
  );
  assert.equal(bracketed.rank, "入品武者（五品）");
  assert.equal(coins(bracketed), 320);
  assert.equal(
    parseHero("| 境界 | 入品武者 · 七品 |", h).rank,
    "入品武者 · 七品",
  );
});

test("旧存档、查看与错误操作不改变原始数据", () => {
  const h = Object.freeze({ ...start });
  assert.deepEqual(
    demoBag(h).map((x) => x.name),
    ["木剑", "粗布衣", "肉包子"],
  );
  for (const action of ["status", "shop", "bag", "loadout"]) {
    assert.deepEqual(play(h, action).h, h);
  }
  assert.throws(() => act(h, "breakthrough"), /12 次/);
  assert.throws(() => move(h, "不存在"), /黑石村/);
  assert.throws(() => act(h, "buy"), /还差 10/);
  assert.throws(() => act(h, "equip", "肉包子"), /武器或衣甲/);
  assert.equal(new Set(localTools.map((t) => t.name)).size, localTools.length);
});

test("第 12 次练功后能手动入品，九品后仍可精进", () => {
  let h = start;
  let turns = 0;
  for (const [index, target] of grades.entries()) {
    while (!demoProgress(h).ready && turns++ < 200) h = act(h, "train");
    if (index === 0) {
      assert.equal(turns, 12);
      assert.equal(h.rank, start.rank);
    }
    const p = demoProgress(h);
    assert.equal(p.target, target);
    assert.ok(p.total >= target && p.ready);
    h = act(h, "breakthrough");
    assert.equal(h.rank, p.next);
    assert.equal(h.hp, h.max);
  }
  assert.ok(demoProgress(h).maxed);
  assert.match(h.rank, /九品/);
  assert.throws(() => act(h, "breakthrough"), /九品/);
  const end = act({ ...h, xp: 11090 }, "train");
  assert.ok(end.body > h.body && end.xp > 11090);
});

test("钱庄自动找零、进位并拒绝透支", () => {
  const h = play({ ...start, silver: 1, coin: 3 }, "buy").h;
  assert.equal(h.silver, 0);
  assert.equal(h.coin, 93);
  assert.equal(h.buns, start.buns + 1);
  const won = act(h, "fight");
  assert.equal(won.silver, 1);
  assert.equal(won.coin, 8);
  assert.throws(() => act({ ...start, coin: 9 }, "buy"), /还差 1 铜/);
  assert.throws(() => act({ ...start, silver: 1 }, "buy", "寒霜剑"), /没有/);
});

test("三地的敌手、商铺、掉落、战损与战斗预览相符", () => {
  const foes = new Set(),
    drops = new Set(),
    shops = new Set(),
    costs = new Set();
  for (const [key, place] of Object.entries(locations)) {
    const h = move(start, key);
    assert.equal(h.place, place);
    const e = demoEncounter(h);
    foes.add(e.enemy);
    drops.add(e.drop);
    costs.add(e.damage);
    shops.add(
      demoShop(h)
        .map((g) => g.name)
        .join(),
    );
    const won = act(h, "fight");
    assert.equal(won.hp, h.hp - e.damage);
    assert.equal(won.food, h.food - e.food);
    assert.equal(won.xp, h.xp + e.xp);
    assert.equal(coins(won), coins(h) + e.reward);
    assert.equal(demoBag(won).find((g) => g.name === e.drop)?.count, 1);
    assert.throws(() => act({ ...h, hp: e.damage }, "fight"), /打坐/);
    assert.throws(() => act({ ...h, food: e.food - 1 }, "fight"), /进食/);
    const rested = act(won, "meditate");
    assert.ok(rested.hp > won.hp && rested.hp <= rested.max);
  }
  for (const seen of [foes, drops, shops, costs]) assert.ok(seen.size >= 3);
});

test("换装影响历练，锁定、唯一和已装备物品不可出售", () => {
  assert.throws(() => act(start, "sell", "木剑"), /唯一/);
  const bought = act({ ...start, silver: 1 }, "buy", "青铁剑");
  assert.throws(() => act(bought, "buy", "青铁剑"), /已拥有/);
  const locked = act(bought, "lock", "iron");
  assert.throws(() => act(locked, "sell", "iron"), /锁定/);
  const equipped = act(locked, "equip", "青铁剑");
  assert.ok(demoEncounter(equipped).damage < demoEncounter(bought).damage);
  const back = act(equipped, "equip", "木剑");
  assert.deepEqual(demoEncounter(back), demoEncounter(bought));
  const armored = act(act(back, "buy", "熟皮甲"), "equip", "leather");
  assert.ok(demoEncounter(armored).damage < demoEncounter(back).damage);
  assert.throws(() => act(armored, "sell", "leather"), /正在装备/);
  const unlocked = act(armored, "lock", "青铁剑");
  const sold = act(unlocked, "sell", "青铁剑");
  assert.equal(coins(sold) - coins(unlocked), 18);
  assert.throws(() => act(sold, "sell", "木剑"), /唯一/);
  assert.throws(() => act(sold, "sell", "青铁剑"), /已有/);
  assert.deepEqual(locked.locked, ["iron"]);
  assert.equal(bought.inventory.iron, 1);
});

test("三胜赠剑只触发一次，进度可序列化", () => {
  let h = start;
  for (let i = 0; i < 3; i++) h = act(h, "fight");
  assert.equal(demoBag(h).find((g) => g.id === "iron")?.count, 1);
  h = act(h, "sell", "iron");
  for (let i = 0; i < 3; i++) h = act(act(h, "meditate"), "fight");
  assert.equal(h.inventory.iron, 0);
  assert.equal(h.inventory.ore, 6);
  assert.deepEqual(demoBag(JSON.parse(JSON.stringify(h))), demoBag(h));
});

test("无钱、断粮时仍可回村领粥继续历练", () => {
  const hungry = { ...start, food: 0, buns: 0 };
  const town = move(hungry, "县城");
  assert.throws(() => act(town, "eat"), /黑石村/);
  const fed = act(move(town, "黑石村"), "eat");
  assert.ok(act(fed, "fight").coin > 0);
});
