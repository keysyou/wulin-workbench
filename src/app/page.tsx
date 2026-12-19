"use client";
import { useState, useRef, useEffect, type ReactNode } from "react";
import {
  Mountain,
  Backpack,
  BookOpen,
  Trophy,
  Settings,
  MapPin,
  Map as MapIcon,
  ScrollText,
  Trash2,
  HeartPulse,
  Wheat,
  Coins,
  ChevronRight,
  Swords,
  HandFist,
  Wind,
  Shield,
  Flame,
  SendHorizontal,
  Footprints,
  Bot,
  CircleHelp,
  UserRound,
  RefreshCw,
  Utensils,
  Feather,
  Plug,
  Store,
  Volume2,
  VolumeX,
  ChevronDown,
  ArrowUpFromLine,
  Download,
  NotebookText,
  ChartNoAxesColumn,
  Archive,
  Filter,
  Sparkles,
  ShoppingCart,
  LockKeyhole,
  Coins as CoinIcon,
  Sword,
} from "lucide-react";
import {
  offline,
  demo,
  loadDemo,
  download,
  validateSave,
  type Save,
  art,
  loadConfig,
  privateNames,
  readOnly,
  needsApproval,
  availableAuto,
  saveSession,
  shortcutList,
  sound,
} from "./client";
import { Commands, Parameters, Shortcuts, fields } from "./commands";
import { Market, Progress, Atlas, Journal, Modal } from "./panels";
import { demoProgress, demoEncounter } from "./game";
import {
  config,
  Config,
  Wulin,
  Args,
  Tool,
  start,
  locations,
  grades,
  localTools,
  play,
  labels,
  parseHero,
  readVitals,
  checkAutoStatus,
  decide,
} from "./game";
const nav = [
  ["江湖", Mountain],
  ["行囊", Backpack],
  ["功法", BookOpen],
  ["江湖榜", Trophy],
] as const;
const defaults = [
  "train",
  "fight",
  "meditate",
  "eat",
  "breakthrough",
  "shop",
  "move",
];
const icons: Record<string, typeof HandFist> = {
  train: HandFist,
  fight: Swords,
  meditate: Flame,
  eat: Utensils,
  breakthrough: ArrowUpFromLine,
  shop: Store,
  move: Footprints,
  equip: Sword,
  lock: LockKeyhole,
  status: UserRound,
  loadout: BookOpen,
  bag: Backpack,
  leaderboard: Trophy,
  buy: ShoppingCart,
  sell: CoinIcon,
  board: NotebookText,
  market: Store,
};
const error = (e: unknown) => (e instanceof Error ? e.message : String(e));
function field(
  label: string,
  value: string,
  set: (s: string) => void,
  type = "text",
  hint = "",
) {
  return (
    <label>
      {label}
      <input
        type={type}
        value={value}
        placeholder={hint}
        autoComplete="off"
        onChange={(e) => set(e.target.value)}
      />
    </label>
  );
}
export default function Home() {
  const [cfg, C] = useState(config),
    [draft, D] = useState(config),
    [tools, T] = useState<Tool[]>([]),
    [save, S] = useState<Save>(demo),
    [ready, R] = useState(false),
    [online, O] = useState("未连接"),
    [modal, M] = useState(""),
    [busy, B] = useState(false),
    [note, N] = useState(""),
    [msg, Q] = useState(""),
    [answer, A] = useState(""),
    [user, U] = useState(""),
    [code, K] = useState(""),
    [spawn, P] = useState("blackstone_village"),
    [goal, G] = useState("稳步练功，提升功法境界"),
    [auto, F] = useState(0),
    [tool, L] = useState<Tool>(),
    [params, V] = useState<Args>({}),
    [status, Z] = useState(""),
    [receipt, H] = useState(""),
    [filter, setFilter] = useState("全部"),
    [mode, setMode] = useState("练功"),
    [count, setCount] = useState(4),
    [audio, setAudio] = useState(false),
    [storageWarn, setStorageWarn] = useState(""),
    [calls, setCalls] = useState(0),
    [typing, setTyping] = useState(false),
    [shortcuts, setShortcuts] = useState<Record<string, string[]>>({}),
    [deletion, setDeletion] = useState("");
  const client = useRef(new Wulin(config)),
    feed = useRef<HTMLDivElement>(null),
    stop = useRef(false);
  const { h, logs } = save;
  const live = !!cfg.token;
  const list = live ? tools : localTools;
  const keymap = live ? "online" : "demo";
  const mapped = shortcutList(list, defaults, shortcuts[keymap]);
  const vitals = live ? readVitals(status) : h;
  const autoWarning = live ? checkAutoStatus(status) : "";
  const canTrain = list.some(
    (t) =>
      t.name === "train" &&
      !t.inputSchema.required?.some((k) => k !== "token" && k !== "req_id"),
  );
  const progress = demoProgress(h);
  const encounter = live ? null : demoEncounter(h);
  const show = (s = "") => {
    if (s !== "身份凭据") H("");
    N("");

    A("");
    M(s);
  };
  function append(kind: string, text: string, hero = h) {
    S((old) => ({ h: hero, logs: [...old.logs, [kind, text]].slice(-100) }));
    setFilter("全部");
  }
  useEffect(() => {
    const c = loadConfig();
    const w = (client.current = new Wulin(c));
    // Client-only restoration. A local game does not contact either service.
    void Promise.resolve().then(async () => {
      if (client.current !== w) return;
      C(c);
      D(c);
      try {
        const { demo, online } = JSON.parse(localStorage.wulinButtons || "{}");
        setShortcuts({ demo, online });
      } catch {}
      R(true);
      try {
        setAudio(localStorage.wulinSound === "on");
      } catch {}
      if (!c.token) {
        S(loadDemo());
        return;
      }
      B(true);
      O("连接中");
      try {
        const ts = await w.connect();
        const status = await w.call("status");
        if (client.current !== w) return;
        T(ts);
        Z(status);
        O("已连接");
        S({
          h: parseHero(status, { ...start, name: "江湖客" }),
          logs: [["状态", status]],
        });
      } catch {
        if (client.current !== w) return;
        const out = { ...c, token: "", auth: "" };
        client.current = new Wulin(out);
        O("未连接");
        C(out);
        D(out);
        try {
          saveSession(out);
        } catch {}
        S({
          ...loadDemo(),
          logs: [
            ...loadDemo().logs,
            ["系统", "正式服连接未恢复。已回到本地试玩，请在设置中重新接入。"],
          ],
        });
      } finally {
        B(false);
      }
    });
    return () => {
      stop.current = true;
      client.current = new Wulin(config);
    };
  }, []);
  useEffect(() => {
    if (!ready || live) return;
    try {
      localStorage.setItem("wulinDemo", JSON.stringify(save));
    } catch {
      queueMicrotask(() =>
        setStorageWarn("浏览器禁止保存，请在设置中导出试玩存档。"),
      );
    }
  }, [ready, live, save]);
  useEffect(() => {
    if (feed.current) feed.current.scrollTop = feed.current.scrollHeight;
  }, [logs, busy, filter]);
  function store(c: Config) {
    stopAuto();
    const { url, base, model } = c;
    if (!offline)
      try {
        localStorage.setItem(
          "wulinConfig",
          JSON.stringify({ url, base, model }),
        );
        saveSession(c);
      } catch {
        setStorageWarn("当前浏览器禁用了存储。请自行备份身份令牌。");
      }
    C(c);
    D(c);
    client.current.cfg = c;
  }
  function leave() {
    const out = { ...cfg, token: "", auth: "" };
    client.current = new Wulin(out);
    store(out);
    Z("");
    T([]);
    O("未连接");
    K("");
    U("");
    G("稳步练功，提升功法境界");
    Q("");
    setMode("练功");
    setCalls(0);
    S(loadDemo());
    show();
    setFilter("全部");
  }
  function settings(s = "设置") {
    stopAuto();
    D(cfg);
    K("");
    U("");
    show(s);
  }
  async function guard(task: () => Promise<void>) {
    if (busy) return;
    B(true);
    N("");
    try {
      await task();
    } catch (e) {
      N(error(e));
    } finally {
      B(false);
    }
  }
  async function bind(mode: string) {
    await guard(async () => {
      stopAuto();
      if (offline) throw Error("离线版未连接服务器");
      let c = { ...draft, token: draft.token.trim() };
      const w = new Wulin(c);
      const ts = await w.connect();
      let raw = "";
      if (mode === "join" || mode === "recover") {
        w.cfg = { ...c, token: "" };
        if (!/^[a-zA-Z0-9_\u4e00-\u9fa5]{2,12}$/.test(user))
          throw Error("名字须为 2–12 个汉字、字母、数字或下划线");
        raw = await w.call(
          mode,
          mode === "join"
            ? { name: user, location: spawn }
            : { name: user, recovery_code: code },
        );
        H(raw);
        M("身份凭据");
        const token = raw.match(
          /(?:token|身份钥匙)[^a-zA-Z0-9_\-]{0,36}([a-z0-9_.\-]{8,})/i,
        )?.[1];
        if (!token) return;
        c = { ...c, token };
        w.cfg = c;
        D(c);
      }
      if (mode === "test") {
        N(`连接成功 · 发现 ${ts.length} 个 MCP 工具`);
        return;
      }
      const s = c.token ? await w.call("status") : "";
      const same = c.token === cfg.token && c.url === cfg.url;
      if (!same) {
        G("稳步练功，提升功法境界");
        setFilter("全部");
        Q("");
        setCalls(0);
        setMode("练功");
      }
      client.current = w;
      T(ts);
      O("已连接");
      store(c);
      Z(s);
      if (c.token) {
        const base = same
          ? h
          : { ...start, name: user || "江湖客", place: locations[spawn] };
        S({
          h: parseHero(s, base),
          logs: same
            ? logs
            : [
                ["系统", "正式角色已接入。以下为服务器状态。"],
                ["状态", s],
              ],
        });
      } else if (live) S(loadDemo());
      if (!raw) show();
      else N("已绑定正式角色，请妥善备份以下内容。");
    });
  }
  function stopAuto() {
    stop.current = true;
    F(0);
  }
  async function act(
    name: string,
    args: Args = {},
    intent = "",
    panel = "",
    automatic = false,
  ) {
    if (busy || !ready || (automatic && stop.current)) return;
    if (!automatic) stopAuto();
    B(true);
    N("");
    if (!panel) show();
    let chosen = name,
      hero = h,
      raw = status,
      text = "",
      sent = false;
    const w = client.current;
    try {
      if (live && (!w.tools.length || offline))
        throw Error("请在设置中重新连接正式服。");
      if (automatic && live) {
        // Recheck at dispatch time, including after background tab suspension.
        raw = await w.call("status");
        if (stop.current || w !== client.current) return;
        Z(raw);
        hero = parseHero(raw, h);
        const reason = checkAutoStatus(raw);
        if (reason) {
          stopAuto();
          append("提示", "托管已暂停。" + reason, hero);
          return;
        }
      }
      if (intent) {
        if (!cfg.key || offline) throw Error("请先在模型设置中填写密钥。");
        if (live && !raw) raw = await w.call("status");
        if (automatic && stop.current) return;
        setCalls((x) => x + 1);
        const next = await decide(
          cfg,
          automatic ? availableAuto(list) : list,
          intent,
          (live ? raw : JSON.stringify(h)) +
            "\n" +
            logs
              .slice(-3)
              .filter((x) => x[0] !== "状态")
              .map((x) => x[1].slice(0, 420))
              .join("\n"),
        );
        if ((automatic && stop.current) || client.current !== w) return;
        chosen = next.name;
        args = next.args;
      }
      if (privateNames.includes(chosen))
        throw Error("请通过角色设置管理身份。");
      if (!args || typeof args !== "object" || Array.isArray(args))
        throw Error("参数必须是 JSON 对象。");
      args = { ...args };
      delete args.token;
      delete args.req_id;
      if (automatic) {
        if (!availableAuto(list).some((t) => t.name === chosen))
          throw Error("本次行动不在托管范围内。");
        args = {};
      }
      if (needsApproval(chosen, live, !!intent)) {
        stopAuto();
        if (
          !confirm(
            (live ? "正式服将真实结算" : "仅影响本地试玩") +
              "\n确认执行「" +
              (labels[chosen] || chosen) +
              "」？\n" +
              JSON.stringify(args),
          )
        )
          return;
      }
      if (live) {
        if (chosen === "bag" && !w.tools.some((t) => t.name === "bag")) {
          chosen = "status";
          args = { full: true };
        }
        sent = true;
        text = await w.call(chosen, args);
        hero = { ...hero, turn: h.turn + (readOnly.includes(chosen) ? 0 : 1) };
        if (chosen === "status") raw = text;
        else if (!readOnly.includes(chosen)) {
          try {
            raw = await w.call("status");
          } catch {
            raw = "";
            text += "\n状态同步失败，请手动刷新。";
            stopAuto();
          }
        }
        Z(raw);
        if (raw) hero = parseHero(raw, hero);
      } else {
        const r = play(h, chosen, args);
        hero = r.h;
        text = r.text;
      }
      if (w !== client.current) return;
      if (panel) A(text);
      if (!panel || (!readOnly.includes(chosen) && chosen !== "shop"))
        append(
          labels[chosen] || chosen,
          (automatic ? "〔托管〕" : intent ? "〔AI〕" : "") + text,
          hero,
        );
      else S((old) => ({ ...old, h: hero }));
      if (audio && !readOnly.includes(chosen)) sound(chosen);
      if (automatic && !stop.current) {
        if (
          (live && checkAutoStatus(raw)) ||
          hero.hp <= hero.max * 0.3 ||
          hero.food < 15 ||
          (!live && demoProgress(hero).ready)
        ) {
          stopAuto();
          append("提示", "托管已暂停。请检查气血、饱食或突破条件。", hero);
        } else F((x) => Math.max(0, x - 1));
      }
    } catch (e) {
      stopAuto();
      if (live && (sent || automatic)) Z("");
      const err =
        error(e) + (sent ? "\n请先查看状态核对结算，再决定是否重试。" : "");
      if (panel) A(err);
      else append("系统", err);
    } finally {
      B(false);
    }
  }
  useEffect(() => {
    if (!auto || busy || modal || stop.current) return;
    const id = setTimeout(
      () =>
        act(
          mode === "AI" ? "" : "train",
          {},
          mode === "AI" ? goal : "",
          "",
          true,
        ),
      live || mode === "AI" ? 2500 : 750,
    );
    return () => clearTimeout(id);
  });
  function inspect(s: string) {
    if (busy) return;
    show(s);
    if (!live) {
      if (s === "角色详情") A(play(h, "status").text);
      return;
    }
    const name =
      (
        {
          行囊: "bag",
          功法: "loadout",
          江湖榜: "leaderboard",
          商铺: "shop",
        } as Record<string, string>
      )[s] || "status";
    void act(name, name === "leaderboard" ? { type: "total" } : {}, "", s);
  }
  function select(t: Tool) {
    L(t);
    V({});
    show("工具参数");
  }
  function quick(name: string) {
    if (busy) return;
    if (!live && ["buy", "sell", "lock", "equip"].includes(name))
      return show(name === "buy" ? "商铺" : "行囊");
    if (name === "more") return show("全部指令");
    if (name === "move") {
      V({});
      return show("江湖地图");
    }
    const panel = (
      {
        bag: "行囊",
        loadout: "功法",
        leaderboard: "江湖榜",
        shop: "商铺",
      } as Record<string, string>
    )[name];
    if (panel) return inspect(panel);
    if (name === "breakthrough" && !live && !progress.ready)
      return show("功法");
    if (
      !live &&
      name === "eat" &&
      h.buns === 0 &&
      h.food < 100 &&
      h.coin + h.silver * 100 >= 10
    )
      return show("商铺");
    const tool = list.find((t) => t.name === name);
    if (!tool) return show("全部指令");
    if (
      (live &&
        !["train", "fight", "meditate", "status"].includes(name) &&
        fields(tool).length > 0) ||
      tool.inputSchema.required?.some((k) => !["token", "req_id"].includes(k))
    )
      return select(tool);
    void act(name);
  }
  function send() {
    const q = msg.trim();
    if (busy) return;
    if (!q) {
      show("全部指令");
      return;
    }
    Q("");
    const [first, ...rest] = q.replace(/^\//, "").split(/\s+/);
    const t = list.find((x) => x.name === first || labels[x.name] === first);
    if (t) {
      if (privateNames.includes(t.name)) return settings("角色接入");
      if (!rest.length) return quick(t.name);
      if (t.name === "move") return act("move", { location: rest[0] });
      try {
        const v = JSON.parse(rest.join(" "));
        return act(t.name, v);
      } catch {
        return select(t);
      }
    }
    if (q === "地图" || q === "江湖地图") return quick("move");
    if (q === "修炼") return act("train");
    if (q === "打坐") return act("meditate");
    if (q === "行囊") return inspect("行囊");
    if (q === "功法") return inspect("功法");
    if (cfg.key) return act("", {}, q);
    append(
      "提示",
      "未识别的指令。点击「全部指令」查看可用操作，例如「练功」「移动 渡口」。",
    );
  }
  const input = (k: keyof Config, label: string, secret = false, hint = "") =>
    field(
      label,
      draft[k],
      (s) =>
        D({
          ...draft,
          [k]: s,
          ...(k === "url" && s !== draft.url ? { auth: "", token: "" } : {}),
          ...(k === "base" && s !== draft.base ? { key: "" } : {}),
        }),
      secret ? "password" : "text",
      hint,
    );
  const goLive = offline ? null : (
    <button className="primary" onClick={() => settings("角色接入")}>
      接入正式江湖 <ChevronRight />
    </button>
  );
  function content(): ReactNode {
    if (!live && (modal === "行囊" || modal === "商铺" || modal === "功法")) {
      const run = (name: string, args: Args = {}) => act(name, args, "", modal);
      return (
        <>
          {modal === "功法" ? (
            <Progress h={h} act={run} />
          ) : (
            <Market
              h={h}
              shop={modal === "商铺"}
              act={run}
              toggle={() => show(modal === "商铺" ? "行囊" : "商铺")}
            />
          )}
          {answer && (
            <pre role="status" className="answer">
              {answer}
            </pre>
          )}
        </>
      );
    }
    switch (modal) {
      case "历练记录":
        return <Journal h={h} logs={logs} />;
      case "存档管理":
        return (
          <>
            <p>
              试玩进度自动保存在当前浏览器。导出存档可在其他设备继续。导入会替换现有进度。
            </p>
            <button
              className="row"
              onClick={() =>
                download(
                  "江湖行-" + h.name + "-" + h.turn + ".json",
                  JSON.stringify(save),
                )
              }
            >
              <Download />
              导出试玩存档
            </button>
            <label className="load">
              导入试玩存档
              <input
                type="file"
                accept=".json"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  try {
                    if (file.size > 1048576) throw Error("存档不能超过 1 MB");
                    const next = validateSave(JSON.parse(await file.text()));
                    if (
                      confirm(
                        "导入「" +
                          next.h.name +
                          "」第 " +
                          next.h.turn +
                          " 回合的进度并覆盖当前试玩？",
                      )
                    ) {
                      stopAuto();
                      setFilter("全部");
                      S(next);
                      show();
                    }
                  } catch {
                    N("导入失败。请选择有效的试玩存档，原进度已保留。");
                  }
                }}
              />
            </label>
            <button
              className="plain"
              onClick={() => {
                if (confirm("重新开始将清空当前试玩进度。确定？")) {
                  stopAuto();
                  S(demo);
                  setFilter("全部");
                  show();
                }
              }}
            >
              重新开始试玩
            </button>
          </>
        );
      case "见闻簿":
        return (
          <>
            <p>
              最近 {logs.length}{" "}
              条见闻。导出内容可能包含角色资料，分享前请核对。
            </p>
            <button
              className="row"
              onClick={() =>
                download(
                  "江湖见闻.txt",
                  logs.map(([k, t]) => "【" + k + "】" + t).join("\n\n"),
                )
              }
            >
              <Download />
              导出见闻
            </button>
            <button className="row" onClick={() => show("清空见闻")}>
              <Trash2 />
              清空见闻
            </button>
          </>
        );
      case "设置":
        return (
          <>
            <p>
              {live
                ? "正式角色 · " + h.name
                : "当前为本地试玩，记录仅保存在此浏览器。"}
            </p>
            {(
              [
                ["角色接入", UserRound],
                ["MCP 设置", Plug],
                ["模型设置", Bot],
                ["存档管理", Archive],
                ["江湖指南", CircleHelp],
              ] as const
            )
              .filter(
                ([s]) =>
                  !(
                    offline && ["角色接入", "MCP 设置", "模型设置"].includes(s)
                  ) && !(live && s === "存档管理"),
              )
              .map(([s, I]) => (
                <button key={s} className="row" onClick={() => settings(s)}>
                  <I />
                  {s}
                  <ChevronRight />
                </button>
              ))}
            {live && (
              <button className="plain" onClick={leave}>
                返回本地试玩
              </button>
            )}
            {offline && (
              <p>离线体验版不访问正式服和大模型。使用完整版可接入 MCP。</p>
            )}
          </>
        );
      case "角色接入":
        return (
          <>
            <p>
              正式服 · {cfg.url}　
              <a
                href="https://wulin.xtools.fun/join"
                target="_blank"
                rel="noreferrer"
              >
                接入规则 ↗
              </a>
            </p>
            {input("token", "已有角色 Token", true, "粘贴身份令牌")}
            <button
              className="primary"
              disabled={!draft.token}
              onClick={() => bind("save")}
            >
              验证并进入江湖
            </button>
            <div className="split">
              <button onClick={() => show("创建角色")}>创建新角色</button>
              <button onClick={() => show("找回角色")}>用找回码登录</button>
            </div>
            <p>身份凭据仅保留在当前标签页会话中，请自行备份。</p>
            {live && tools.some((t) => t.name === "delete_character") && (
              <button
                className="plain"
                onClick={() => {
                  setDeletion("");
                  show("注销正式角色");
                }}
              >
                注销正式角色
              </button>
            )}
          </>
        );
      case "注销正式角色":
        return (
          <>
            <p>
              此操作将永久删除当前正式角色，无法撤销。仅退出登录请使用设置中的「返回本地试玩」。
            </p>
            {field("输入要永久删除的角色全名", deletion, setDeletion)}
            <button
              disabled={!deletion.trim() || deletion !== h.name}
              onClick={() =>
                guard(async () => {
                  if (!confirm(`确定在服务器永久删除「${deletion}」？`)) return;
                  const result = await client.current.call("delete_character", {
                    confirm: deletion,
                  });
                  N(result);
                  if (
                    !/未|失败|无法/.test(result) &&
                    /成功|已删除|已注销/.test(result)
                  ) {
                    leave();
                  }
                })
              }
            >
              确认永久删除
            </button>
          </>
        );
      case "创建角色":
      case "找回角色":
        return (
          <>
            {field("侠客姓名", user, U)}
            {modal === "创建角色" ? (
              <label>
                出生地
                <select value={spawn} onChange={(e) => P(e.target.value)}>
                  {Object.entries(locations).map(([k, s]) => (
                    <option key={k} value={k}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              field("找回码", code, K, "password")
            )}
            <p>
              此操作会访问正式服务器。务必备份返回的令牌与找回码，切勿分享。
            </p>
            <button
              className="primary"
              onClick={() => bind(modal === "创建角色" ? "join" : "recover")}
            >
              {modal}
            </button>
          </>
        );
      case "身份凭据":
        return (
          <>
            <p>请备份以下回执。如未自动绑定，请复制令牌到角色接入。</p>
            <pre>{receipt}</pre>
            <button
              onClick={() => {
                H("");
                show("角色接入");
              }}
            >
              已备份，查看角色接入
            </button>
          </>
        );
      case "MCP 设置":
        return (
          <>
            {input("url", "MCP 端点 · Streamable HTTP")}
            {input("auth", "Bearer Token（可选）", true)}
            <p>请使用可信的公网 HTTPS 服务。修改地址后需重新绑定角色。</p>
            <div className="split">
              <button onClick={() => bind("test")}>测试连接</button>
              <button className="primary" onClick={() => bind("save")}>
                连接并保存
              </button>
            </div>
          </>
        );
      case "模型设置":
        return (
          <>
            {input("base", "OpenAI 兼容 API 地址")}
            {input("model", "模型名称")}
            {input("key", "API Key", true, "仅保留在当前标签页会话中")}
            <p>
              需要支持工具调用的 Chat Completions 模型。启用 AI
              后会发送角色状态与近期记录至该服务，调用可能产生费用。
            </p>
            <div className="split">
              <button
                onClick={() =>
                  guard(async () => {
                    await decide(draft, localTools, "查看状态", "测试");
                    N("模型连接正常，支持工具调用。");
                  })
                }
              >
                测试模型
              </button>
              <button
                className="primary"
                disabled={!draft.model || !draft.base.startsWith("https://")}
                onClick={() => {
                  store(draft);
                  show();
                }}
              >
                保存配置
              </button>
            </div>
          </>
        );
      case "托管设置":
        return (
          <>
            <div className="choices">
              <button
                aria-pressed={mode === "练功"}
                onClick={() => setMode("练功")}
              >
                循环练功
              </button>
              {!offline && (
                <button
                  aria-pressed={mode === "AI"}
                  onClick={() => setMode("AI")}
                >
                  AI 决策
                </button>
              )}
            </div>
            {mode === "AI" ? (
              <>
                {field("行动目标", goal, G)}
                <p>
                  每回合请求一次模型，发送当前状态和近期见闻，可能产生费用。仅允许练功、打坐和查阅信息。本次会话已请求{" "}
                  {calls} 次。
                </p>
                <button className="row" onClick={() => settings("模型设置")}>
                  <Bot />
                  {cfg.key ? cfg.model : "配置大模型"}
                  <ChevronRight />
                </button>
              </>
            ) : (
              <p>只执行练功，不调用大模型。可随时停止后续操作。</p>
            )}
            <b>最多执行</b>
            <div className="choices">
              {[1, 4, 8, 12, 20].map((n) => (
                <button
                  key={n}
                  aria-pressed={count === n}
                  onClick={() => setCount(n)}
                >
                  {n} 回合
                </button>
              ))}
            </div>
            <p>
              {live ? "正式服将真实结算。" : "达到突破条件后自动暂停。"}
              气血不高于 30%、饱食低于
              15、出现错误或切换角色时停止。已发出的操作无法撤销。
            </p>
            {autoWarning && <p className="note">{autoWarning}</p>}
            {mode === "练功" && !canTrain && (
              <p>当前服务器未提供可直接托管的练功指令。</p>
            )}
            <button
              className="primary"
              disabled={
                !!autoWarning ||
                (mode === "练功" && !canTrain) ||
                (mode === "AI" &&
                  (!goal.trim() || !cfg.key || !availableAuto(list).length)) ||
                h.hp <= h.max * 0.3 ||
                h.food < 15 ||
                (!live && progress.ready)
              }
              onClick={() => {
                if (
                  live &&
                  !confirm(
                    "确认让「" + h.name + "」在正式服托管 " + count + " 回合？",
                  )
                )
                  return;
                stop.current = false;
                F(count);
                show();
              }}
            >
              开启托管
            </button>
            {!live && progress.ready && (
              <button onClick={() => act("breakthrough")}>先突破</button>
            )}
          </>
        );
      case "江湖地图":
        return (
          <>
            <Atlas h={h} live={live} act={act} />
            {live && (
              <>
                <button
                  onClick={() => act("move", { location: "list" }, "", modal)}
                >
                  查看完整动线图
                </button>
                {field("其他地点", String(params.location || ""), (v) =>
                  V({ location: v }),
                )}
                <button
                  disabled={!params.location}
                  onClick={() => act("move", { location: params.location })}
                >
                  前往
                </button>
                <pre>{answer}</pre>
              </>
            )}
          </>
        );
      case "调整快捷栏":
        return (
          <Shortcuts
            list={list}
            items={mapped}
            defaults={shortcutList(list, defaults)}
            save={(items) => {
              const next = { ...shortcuts, [keymap]: items };
              setShortcuts(next);
              try {
                localStorage.setItem("wulinButtons", JSON.stringify(next));
              } catch {
                setStorageWarn("当前浏览器禁用了存储，快捷栏仅本次有效。");
              }
              show();
            }}
          />
        );
      case "全部指令":
        return (
          <Commands
            list={list}
            customize={() => show("调整快捷栏")}
            choose={(t) => {
              if (!live && ["buy", "sell", "lock", "equip"].includes(t.name))
                return show(t.name === "buy" ? "商铺" : "行囊");
              if (!live || ["bag", "leaderboard", "loadout"].includes(t.name))
                return quick(t.name);
              if (fields(t).length) return select(t);
              void act(t.name);
            }}
          />
        );
      case "工具参数":
        return tool ? (
          <Parameters
            tool={tool}
            run={(args) => act(tool.name, args)}
            back={() => show("全部指令")}
          />
        ) : null;
      case "江湖指南":
        return (
          <>
            <p>
              打开「全部指令」可点选行动。点场景中的「江湖地图」切换地点。点侠客姓名查看详情。
            </p>
            {live ? (
              <p>
                正式服的指令与结算由 MCP
                服务提供。托管只执行有限的行动。交易、发言等操作须单独确认。
              </p>
            ) : (
              <>
                <h4>第一步 · 入品</h4>
                <p>
                  点「练功」或开启循环练功。初始练功 12
                  次后，点「突破」可成为一品武者。历练也能积累熟练度。
                </p>
                <div className="grid">
                  {grades.map((g, i) => (
                    <span key={g}>
                      {"一二三四五六七八九"[i]}品 ≥ {g}
                    </span>
                  ))}
                </div>
                <h4>第二步 · 游历</h4>
                <p>
                  各地初胜三场可得兵器。点「行囊」换装，出售特产后到商铺补给。气血不足时打坐，饿了就进食。
                </p>
                <button className="row" onClick={() => show("历练记录")}>
                  <ChartNoAxesColumn />
                  历练记录
                  <ChevronRight />
                </button>
              </>
            )}
            {!offline && (
              <p>本地试玩与正式服进度分开。接入正式服后以服务器回执为准。</p>
            )}
          </>
        );
      case "清空见闻":
        return (
          <>
            <p>清空当前角色的江湖见闻？不会影响角色进度。</p>
            <button
              className="primary"
              onClick={() => {
                S({ ...save, logs: [] });
                show();
              }}
            >
              确认清空
            </button>
          </>
        );
      default:
        return (
          <>
            {modal === "江湖榜" && !live ? (
              <>
                <p>
                  试玩角色不参与正式服排名。
                  {offline
                    ? "离线体验版可查看自己的战绩。"
                    : "接入正式角色后可查看总榜、三维榜和装备榜。"}
                </p>
                <button className="row" onClick={() => show("历练记录")}>
                  我的历练记录
                  <ChevronRight />
                </button>
                {goLive}
              </>
            ) : (
              <>
                <pre>{answer}</pre>
                {live && (
                  <div className="choices">
                    {list
                      .filter((t) =>
                        (
                          (
                            ({
                              行囊: ["equip", "eat", "sell", "lock"],
                              商铺: ["buy", "sell", "market"],
                              功法: ["learn", "breakthrough", "train"],
                            }) as Record<string, string[]>
                          )[modal] || []
                        ).includes(t.name),
                      )
                      .map((t) => (
                        <button
                          key={t.name}
                          onClick={() =>
                            fields(t).length ? select(t) : quick(t.name)
                          }
                        >
                          {labels[t.name] || t.name}
                        </button>
                      ))}
                  </div>
                )}
                {modal === "功法" && (
                  <button
                    onClick={() =>
                      live
                        ? act("status", { full: true }, "", modal)
                        : act("train")
                    }
                  >
                    {live ? "查看完整功法与状态" : "练功"}
                  </button>
                )}
                {modal === "江湖榜" && (
                  <div className="split">
                    {["total", "power", "equip"].map((t, i) => (
                      <button
                        key={t}
                        onClick={() =>
                          act("leaderboard", { type: t }, "", modal)
                        }
                      >
                        {["综合", "三维", "装备"][i]}
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </>
        );
    }
  }
  const entries = logs.filter(
    ([kind]) =>
      filter === "全部" ||
      (filter === "历练"
        ? kind === "历练"
        : filter === "修行"
          ? ["练功", "打坐", "突破"].includes(kind)
          : ["出售", "购买", "装备", "锁定", "进食"].includes(kind)),
  );
  const toggleAuto = () => (auto ? stopAuto() : show("托管设置"));
  return (
    <>
      <header>
        <div className="wrap bar">
          <button className="brand" onClick={() => show("江湖指南")}>
            死亡武林<span>江湖</span>
          </button>
          <nav>
            {nav.map(([s, I], i) => (
              <button
                key={s}
                className={i === 0 ? "active" : ""}
                disabled={busy}
                onClick={() => (i ? inspect(s) : show())}
              >
                <I />
                {s}
              </button>
            ))}
          </nav>
          <div className="utilities">
            <button
              disabled={busy}
              className="connection"
              onClick={() =>
                settings(offline ? "存档管理" : live ? "设置" : "角色接入")
              }
            >
              <i />
              {live ? "正式服 · " + online : "本地试玩"}
              <ChevronDown />
            </button>
            <button
              className="icon volume"
              title={audio ? "关闭音效" : "开启音效"}
              onClick={() => {
                if (!audio) sound("move");
                setAudio(!audio);
                try {
                  localStorage.wulinSound = audio ? "off" : "on";
                } catch {}
              }}
            >
              {audio ? <Volume2 /> : <VolumeX />}
            </button>
            <button
              disabled={busy}
              className="icon help"
              title="江湖指南"
              onClick={() => show("江湖指南")}
            >
              <CircleHelp />
            </button>
            <button
              disabled={busy}
              className="icon"
              title="设置"
              onClick={() => settings()}
            >
              <Settings />
            </button>
          </div>
        </div>
      </header>
      {storageWarn && <div className="wrap warning">{storageWarn}</div>}
      <main className="wrap">
        <aside>
          <section className="profile paper">
            <button
              className="portrait"
              disabled={busy}
              onClick={() => inspect("角色详情")}
              aria-label="角色详情"
            >
              <span className="face" />
              <span className="identity">
                <h2>{h.name}</h2>
                <span className="rank">{h.rank}</span>
              </span>
            </button>
            <div className="details">
              <div className="vitals">
                {(
                  [
                    ["气血", vitals.hp, vitals.max, HeartPulse],
                    ["饱食", vitals.food, 100, Wheat],
                  ] as const
                ).map(([name, n, max, I]) => (
                  <div key={name}>
                    <div className="line">
                      <I />
                      {name}
                      <strong>
                        {n ?? "—"} <em>/ {max ?? "—"}</em>
                      </strong>
                    </div>
                    <div className="track">
                      <i
                        style={{
                          width:
                            (max && n ? Math.min(100, (n / max) * 100) : 0) +
                            "%",
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
              <div className="stats">
                {(
                  [
                    [HandFist, "力量", h.power],
                    [Wind, "敏捷", h.speed],
                    [Shield, "体魄", h.body],
                  ] as const
                ).map(([I, name, n]) => (
                  <div key={name}>
                    <span>
                      <I />
                      {name}
                    </span>
                    <b>{n}</b>
                  </div>
                ))}
              </div>
              <div className="money">
                <span>
                  <svg viewBox="0 0 24 24">
                    <path
                      d="M3 8q9 4 18 0l-4 10H7ZM7 9q5-9 10 0"
                      stroke="currentColor"
                      fill="none"
                      strokeWidth="2"
                    />
                  </svg>
                  银两 <b>{h.silver}</b>
                </span>
                <span>
                  <Coins />
                  铜钱 <b>{h.coin}</b>
                </span>
              </div>
              <button
                className="growth"
                disabled={busy}
                onClick={() => inspect(live ? "角色详情" : "功法")}
              >
                {live ? (
                  <>
                    <UserRound />
                    角色详情
                    <ChevronRight />
                  </>
                ) : (
                  <>
                    <span>
                      <BookOpen />
                      修炼进度
                      <b>{progress.ready ? "可突破" : progress.level}</b>
                      <ChevronRight />
                    </span>
                    <span className="track">
                      <i style={{ width: progress.xp + "%" }} />
                    </span>
                    <small>
                      功法熟练度 <b>{progress.xp} / 100</b>
                    </small>
                  </>
                )}
              </button>
            </div>
          </section>
          <section className="agent paper">
            <div className="line">
              <Bot />
              <b>{offline ? "自动练功" : "AI 托管"}</b>
              <button
                aria-label={auto ? "停止托管" : "托管设置"}
                disabled={busy && !auto}
                role="switch"
                aria-checked={!!auto}
                className="switch"
                onClick={toggleAuto}
              >
                <i />
              </button>
            </div>
            <button
              className="model"
              disabled={busy && !auto}
              onClick={toggleAuto}
            >
              {auto
                ? "停下 · 剩余 " + auto + " 回合"
                : mode === "AI"
                  ? "AI 决策 · " + count + " 回合"
                  : "循环练功 · " + count + " 回合"}
              <ChevronRight />
            </button>
          </section>
        </aside>
        <article>
          <section
            key={h.place}
            className="scene"
            style={{ backgroundImage: art(h.place) }}
          >
            <div className="where">
              <MapPin /> 当前位置
            </div>
            <h1>{h.place}</h1>
            <button
              disabled={busy}
              className="map"
              onClick={() => quick("move")}
            >
              <MapIcon />
              江湖地图
              <ChevronRight />
            </button>
            {encounter && (
              <button
                className="danger"
                disabled={busy}
                onClick={() => show("历练记录")}
                title={
                  "预计消耗 " +
                  encounter.damage +
                  " 气血、" +
                  encounter.food +
                  " 饱食"
                }
              >
                <Swords />
                {encounter.enemy}
                <span>胜 {h.wins?.[h.place] || 0} 场</span>
              </button>
            )}
          </section>
          <section className="journal paper">
            <div className="title">
              <ScrollText />
              <h3>江湖见闻</h3>
              <span className="turn">第 {h.turn} 回合</span>
              <div className="end">
                <label className="filter">
                  <Filter />
                  <select
                    aria-label="筛选见闻"
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                  >
                    {["全部", "历练", "修行", "物品"].map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </label>
                <button
                  className="icon"
                  disabled={busy}
                  title="刷新状态"
                  onClick={() => act("status")}
                >
                  <RefreshCw />
                </button>
                <button
                  className="icon"
                  disabled={busy}
                  title="见闻簿"
                  onClick={() => show("见闻簿")}
                >
                  <NotebookText />
                </button>
              </div>
            </div>
            <div className="feed" role="log" aria-label="江湖见闻" ref={feed}>
              {!entries.length && (
                <p>暂无{filter === "全部" ? "" : filter}记录。</p>
              )}
              {entries.map(([kind, text], i) => (
                <div className="entry" data-kind={kind} key={i + "-" + kind}>
                  <b>{kind}</b>
                  <div>{text}</div>
                </div>
              ))}
              {busy && !modal && <small>静候回音…</small>}
            </div>
            <div className="controls">
              <div className="control-title">
                <b>
                  <Swords />
                  江湖行动
                </b>
                <button disabled={busy} onClick={() => setTyping(!typing)}>
                  <Feather />
                  {typing ? "收起输入" : "输入指令"}
                </button>
                <button
                  className="all"
                  disabled={busy}
                  onClick={() => show("全部指令")}
                >
                  全部指令
                  <ChevronRight />
                </button>
              </div>
              <div className="actions">
                {mapped.map((k) => {
                  const I = icons[k] || Sparkles;
                  return (
                    <button
                      key={k}
                      disabled={busy}
                      onClick={() => quick(k)}
                      data-action={k}
                      className={
                        k === "breakthrough" && progress.ready && !live
                          ? "ready"
                          : ""
                      }
                      title={
                        k === "fight" && encounter
                          ? "预计消耗 " +
                            encounter.damage +
                            " 气血、" +
                            encounter.food +
                            " 饱食"
                          : labels[k] || k
                      }
                    >
                      <I />
                      <span>{labels[k] || k}</span>
                    </button>
                  );
                })}
              </div>
              {typing && (
                <form
                  className="command"
                  onSubmit={(e) => {
                    e.preventDefault();
                    send();
                  }}
                >
                  <input
                    aria-label="指令"
                    value={msg}
                    onChange={(e) => Q(e.target.value)}
                    placeholder={
                      cfg.key
                        ? "请输入指令或向 AI 描述意图"
                        : "例：练功、移动 渡口"
                    }
                  />
                  <button disabled={busy} className="primary">
                    <SendHorizontal />
                    发送
                  </button>
                </form>
              )}
            </div>
          </section>
        </article>
      </main>
      {modal && (
        <Modal key={modal} title={modal} busy={busy} onClose={() => show()}>
          {content()}
          {busy && <small>正在连接…</small>}
          {note && (
            <p className="note" role="status">
              {note}
            </p>
          )}
        </Modal>
      )}
    </>
  );
}
