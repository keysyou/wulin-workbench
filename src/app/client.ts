import {
  start,
  type Hero,
  type Config,
  config,
  type Tool,
  demoBag,
  demoEncounter,
} from "./game";
export const offline = process.env.NEXT_PUBLIC_DEMO_ONLY === "1";
export const initial = [
  ["江湖", "暮色初临，你背着一柄木剑，踏入黑石村。"],
  ["见闻", "铁匠搁下手中的活计，朝村口望了一眼。"],
  ["传闻", "「山贼又拦了路，少侠可愿去瞧瞧？」"],
  ["提示", "点「练功」磨炼身手，去「历练」赚取盘缠。"],
];
export type Save = { h: Hero; logs: string[][] };
export const demo: Save = { h: start, logs: initial };
export const sceneArt: Record<string, string> = {
  黑石村: "village",
  渡口: "river",
  县城: "town",
};
export const art = (place: string) =>
  "var(--art-" + (sceneArt[place] || "village") + ")";
export function validateSave(value: unknown): Save {
  const s = value as Save;
  if (
    !s?.h ||
    !Array.isArray(s.logs) ||
    !s.logs.every(
      (l) =>
        Array.isArray(l) &&
        l.length >= 2 &&
        l.every((t) => typeof t === "string"),
    )
  )
    throw Error("存档格式不正确。");
  const h = s.h;
  for (const [k, v] of Object.entries(start)) {
    const val = h[k as keyof typeof start];
    if (
      typeof v === "number"
        ? !Number.isSafeInteger(val) || Number(val) < 0 || Number(val) > 1e8
        : typeof val !== "string" || !val.trim() || val.length > 32
    )
      throw Error("存档缺少有效角色数据。");
  }
  if (
    !Object.hasOwn(sceneArt, h.place) ||
    h.hp > h.max ||
    !h.max ||
    h.food > 100 ||
    !h.power ||
    !h.body ||
    h.coin >= 100 ||
    (h.locked &&
      (!Array.isArray(h.locked) || h.locked.some((i) => typeof i !== "string")))
  )
    throw Error("存档状态不正确。");
  for (const obj of [h.inventory, h.wins])
    if (
      obj !== undefined &&
      (!obj ||
        typeof obj !== "object" ||
        Array.isArray(obj) ||
        Object.values(obj).some(
          (x) => !Number.isSafeInteger(x) || x < 0 || x > 1e8,
        ))
    )
      throw Error("物品或战绩数据不正确。");
  demoBag(h);
  demoEncounter(h);
  return { h, logs: s.logs.slice(-100) };
}
export function loadDemo(): Save {
  try {
    return validateSave(
      JSON.parse(localStorage.getItem("wulinDemo") || "null"),
    );
  } catch {
    return demo;
  }
}
export function loadConfig(): Config {
  if (offline) return config;
  try {
    const raw = JSON.parse(localStorage.wulinConfig || "{}");
    const session = JSON.parse(sessionStorage.wulinSession || "{}");
    const c = { ...config };
    for (const k of Object.keys(c) as (keyof Config)[]) {
      const v = (["auth", "key", "token"].includes(k) ? session : raw)[k];
      if (typeof v === "string") c[k] = v;
    }
    // Never restore credentials into an endpoint changed by a different tab.
    if (session.url !== c.url) {
      c.auth = "";
      c.token = "";
    }
    if (session.base !== c.base) c.key = "";
    return c;
  } catch {
    return config;
  }
}
export function download(name: string, text: string) {
  const url = URL.createObjectURL(
    new Blob([text], { type: "text/plain;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.download = name;
  a.href = url;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
export const privateNames = ["recover", "join", "delete_character"];
export function shortcutList(
  list: Tool[],
  preferred: string[],
  saved?: string[],
) {
  const available = new Set(
    list.map((t) => t.name).filter((n) => !privateNames.includes(n)),
  );
  return Array.from(
    new Set([
      ...(Array.isArray(saved) ? saved : []),
      ...preferred,
      ...available,
    ]),
  )
    .filter((name) => available.has(name))
    .slice(0, 7);
}
export function saveSession({ key, token, auth, url, base }: Config) {
  sessionStorage.setItem(
    "wulinSession",
    JSON.stringify({ key, token, auth, url, base }),
  );
}
export const readOnly = ["status", "bag", "loadout", "leaderboard"];
export const needsApproval = (name: string, live: boolean, ai: boolean) =>
  (live &&
    ![
      ...readOnly,
      "train",
      "meditate",
      "fight",
      "move",
      "eat",
      "shop",
    ].includes(name)) ||
  (ai && !["train", "meditate", "move", ...readOnly].includes(name)) ||
  name === "sell";
export function availableAuto(tools: Tool[]) {
  return tools.filter(
    (t) =>
      ["train", "meditate", "status", "loadout", "bag"].includes(t.name) &&
      !t.inputSchema.required?.some((k) => k !== "token" && k !== "req_id"),
  );
}
let audio: AudioContext | undefined;
export function sound(action: string) {
  try {
    audio ??= new AudioContext();
    const ctx = audio;
    if (ctx.state === "suspended") void ctx.resume();
    const notes: Record<string, number[]> = {
      fight: [196, 293.66],
      move: [392, 440, 587],
      train: [329.63, 493.88],
      breakthrough: [293.66, 392, 440, 587.33, 880],
      eat: [523, 659],
      meditate: [261, 392],
      buy: [880, 1046],
    };
    (notes[action] || [440, 659]).forEach((freq, i) => {
      const t = ctx.currentTime + i * 0.098;
      [1, 2.005, 3.01].forEach((k, j) => {
        const o = ctx.createOscillator(),
          v = ctx.createGain();
        o.frequency.value = freq * k;
        v.gain.setValueAtTime(0.0001, t);
        v.gain.exponentialRampToValueAtTime(0.066 / (j + 1), t + 0.009);
        v.gain.exponentialRampToValueAtTime(0.0001, t + 0.95 / (j + 1));
        o.connect(v);
        v.connect(ctx.destination);
        o.start(t);
        o.stop(t + 1);
      });
    });
  } catch {
    /* Audio may be disabled by the browser. */
  }
}
