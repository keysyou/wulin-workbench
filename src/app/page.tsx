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
  Ellipsis,
  Bot,
  X,
  Footprints,
  CircleHelp,
  UserRound,
  RefreshCw,
  Utensils,
  SlidersHorizontal,
  LoaderCircle,
  Feather,
  Plug,
} from "lucide-react";
import {
  config,
  Config,
  Wulin,
  Args,
  Tool,
  Hero,
  start,
  locations,
  scenes,
  grades,
  localTools,
  play,
  labels,
  parseHero,
  decide,
} from "./game";
const initial = [
  ["系统", "欢迎来到《死亡武林》，你的江湖之旅就此开始。"],
  ["见闻", "你站在黑石村的村口。远山如黛，村中隐约传来阵阵打铁声。"],
  ["见闻", "一位背着药篓的老者与你擦肩而过，朝村东的武馆走去。"],
  ["提示", "可尝试「练功」提升功法熟练度，或「历练」探索四方。"],
];
const nav = [
  ["江湖", Mountain],
  ["行囊", Backpack],
  ["功法", BookOpen],
  ["江湖榜", Trophy],
] as const;
const actions = [
  ["train", HandFist],
  ["fight", Swords],
  ["meditate", Flame],
  ["move", Footprints],
  ["eat", Utensils],
  ["more", Ellipsis],
] as const;
const privateNames = ["recover", "join", "delete_character"];
type Save = { h: Hero; logs: string[][] };
const demo = { h: start, logs: initial };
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
    [online, O] = useState("连接中"),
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
    [deletion, setDeletion] = useState("");
  const client = useRef(new Wulin(config)),
    feed = useRef<HTMLDivElement>(null),
    stop = useRef(false);
  const { h, logs } = save;
  const live = !!cfg.token;
  const list = live ? tools : localTools;
  const show = (s = "") => {
    if (s !== "身份凭据") H("");
    N("");
    A("");
    M(s);
  };
  function append(kind: string, text: string, hero = h) {
    S({ h: hero, logs: [...logs, [kind, text]].slice(-80) });
  }
  async function connect(w: Wulin) {
    O("连接中");
    try {
      const ts = await w.connect();
      if (client.current === w) {
        T(ts);
        O("已连接");
      }
      return ts;
    } catch (e) {
      if (client.current === w) O("未连接");
      throw e;
    }
  }
  useEffect(() => {
    const c = {
      ...config,
      ...JSON.parse(localStorage.wulinConfig || "{}"),
      ...JSON.parse(sessionStorage.wulinSession || "{}"),
    };
    C(c);
    D(c);
    G(localStorage.wulinGoal || "稳步练功，提升功法境界");
    const saved = localStorage.getItem(c.token ? "wulinLive" : "wulinDemo");
    if (saved) S(JSON.parse(saved));
    R(true);
    const w = (client.current = new Wulin(c));
    connect(w)
      .then(async () => {
        if (c.token) {
          const s = await w.call("status");
          if (client.current === w) {
            Z(s);
            S((old) => ({ ...old, h: parseHero(s, old.h) }));
          }
        }
      })
      .catch((e) => {
        if (c.token)
          S((old) => ({
            ...old,
            logs: [...old.logs, ["系统", error(e) + "，请在设置中重新连接。"]],
          }));
      });
  }, []);
  useEffect(() => {
    if (ready)
      localStorage.setItem(
        live ? "wulinLive" : "wulinDemo",
        JSON.stringify(save),
      );
  }, [ready, live, save]);
  useEffect(() => {
    if (feed.current) feed.current.scrollTop = feed.current.scrollHeight;
  }, [logs, busy]);
  function store(c: Config) {
    const { key, token, auth, ...rest } = c;
    localStorage.wulinConfig = JSON.stringify(rest);
    sessionStorage.wulinSession = JSON.stringify({ key, token, auth });
    C(c);
    D(c);
    client.current.cfg = c;
  }
  function settings(s = "设置") {
    D(cfg);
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
      let c = { ...draft, token: draft.token.trim() };
      const w = new Wulin(c);
      const ts = await w.connect();
      let raw = "";
      if (mode === "join" || mode === "recover") {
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
      } else if (live) S(JSON.parse(localStorage.wulinDemo || "null") || demo);
      if (!raw) show();
      else N("已绑定正式角色，请妥善备份以下内容。");
    });
  }
  function stopAuto() {
    stop.current = true;
    F(0);
  }
  async function act(name: string, args: Args = {}, intent = "", panel = "") {
    if (busy) return;
    B(true);
    N("");
    if (!panel) M("");
    let chosen = name;
    let hero = h;
    let raw = status;
    let text = "";
    let sent = false;
    try {
      if (live && !client.current.tools.length) await connect(client.current);
      if (intent) {
        if (live && !raw) raw = await client.current.call("status");
        const next = await decide(
          cfg,
          list,
          intent,
          (live ? raw : JSON.stringify(h)) +
            "\n" +
            logs
              .slice(-3)
              .filter((x) => x[0] !== "状态")
              .map((x) => x[1].slice(0, 500))
              .join("\n"),
        );
        if (auto && stop.current) return;
        chosen = next.name;
        args = next.args;
        if (
          [
            "board",
            "guestbook",
            "buy",
            "sell",
            "market",
            "gang",
            "trade",
            "royal",
            "breakthrough",
            "quick",
            "house",
          ].includes(chosen)
        ) {
          stopAuto();
          if (
            !confirm(
              "AI 请求执行 " + chosen + " " + JSON.stringify(args) + "，确认？",
            )
          )
            return;
        }
      }
      if (privateNames.includes(chosen))
        throw Error("请通过角色设置管理身份。");
      if (live) {
        if (chosen === "bag") {
          chosen = "status";
          args = { full: true };
        }
        sent = true;
        text = await client.current.call(chosen, args);
        hero = { ...h, turn: h.turn + 1 };
        if (chosen === "status") raw = text;
        else {
          try {
            raw = await client.current.call("status");
          } catch {
            raw = "";
            text += "\n状态同步失败，请手动查看状态。";
            stopAuto();
          }
        }
        Z(raw);
        hero = parseHero(raw, hero);
      } else {
        const r = play(h, chosen, args);
        hero = r.h;
        text = r.text;
      }
      if (panel) {
        A(text);
        S({ ...save, h: hero });
      } else
        append(
          intent ? "托管" : labels[chosen] || chosen,
          (intent ? `「${labels[chosen] || chosen}」` : "") + text,
          hero,
        );
      if (auto) F((x) => Math.max(0, x - 1));
    } catch (e) {
      stopAuto();
      const err =
        error(e) + (sent ? "\n请先查看状态核对结算，再决定是否重试。" : "");
      if (panel) A(err);
      else append("系统", err);
    } finally {
      B(false);
    }
  }
  useEffect(() => {
    if (!auto || busy || modal) return;
    const id = setTimeout(() => act("", {}, goal), 2200);
    return () => clearTimeout(id);
  });
  function inspect(s: string) {
    show(s);
    if (s === "江湖榜" && !live) return;
    const name =
      s === "行囊"
        ? "bag"
        : s === "功法"
          ? "loadout"
          : s === "江湖榜"
            ? "leaderboard"
            : "status";
    act(name, name === "leaderboard" ? { type: "total" } : {}, "", s);
  }
  function select(t: Tool) {
    L(t);
    V({});
    show("工具参数");
  }
  function quick(name: string) {
    if (name === "more") return show("全部指令");
    if (name === "move") return show("江湖地图");
    if (name === "eat" && live) {
      const eat = tools.find((x) => x.name === "eat");
      if (eat) return select(eat);
    }
    act(name);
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
    if (q.includes("练功") || q.includes("修炼")) return act("train");
    if (q.includes("打坐")) return act("meditate");
    if (q.includes("行囊")) return inspect("行囊");
    if (q.includes("功法")) return inspect("功法");
    if (cfg.key) return act("", {}, q);
    append(
      "提示",
      "未识别的指令。点击「更多」查看可用指令，或在「模型设置」配置 AI 后使用自然语言。",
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
  const goLive = (
    <button className="primary" onClick={() => settings("角色接入")}>
      接入正式江湖 <ChevronRight />
    </button>
  );
  function content(): ReactNode {
    switch (modal) {
      case "设置":
        return (
          <>
            <p>
              {live
                ? "正式角色 · " + h.name
                : "当前为本地试玩，记录仅保存在此浏览器。"}
            </p>
            {[
              ["角色接入", UserRound],
              ["MCP 设置", Plug],
              ["模型设置", Bot],
              ["江湖指南", CircleHelp],
            ].map(([s, I]) => (
              <button
                className="row"
                key={String(s)}
                onClick={() => settings(String(s))}
              >
                <I />
                {String(s)}
                <ChevronRight />
              </button>
            ))}
            {live && (
              <button
                className="plain"
                onClick={() => {
                  store({ ...cfg, token: "" });
                  Z("");
                  S(JSON.parse(localStorage.wulinDemo || "null") || demo);
                  show();
                }}
              >
                返回本地试玩
              </button>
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
              disabled={!deletion.trim()}
              onClick={() =>
                guard(async () => {
                  if (!confirm(`确定在服务器永久删除「${deletion}」？`)) return;
                  const result = await client.current.call("delete_character", {
                    confirm: deletion,
                  });
                  N(result);
                  if (/成功|已删除|已注销/.test(result)) {
                    stopAuto();
                    store({ ...cfg, token: "" });
                    Z("");
                    S(JSON.parse(localStorage.wulinDemo || "null") || demo);
                    M("设置");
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
      case "AI 托管":
        return (
          <>
            {field("行动目标", goal, G)}
            <p>
              AI 将根据当前状态连续执行至多 10
              回合，每回合调用一个工具。可随时停止后续行动。
              {live ? "正式服行动将真实结算。" : "当前仅影响本地试玩。"}
            </p>
            <button
              className="primary"
              disabled={!goal.trim()}
              onClick={() => {
                localStorage.wulinGoal = goal;
                stop.current = false;
                F(10);
                show();
              }}
            >
              开启托管
            </button>
          </>
        );
      case "江湖地图":
        return (
          <>
            {Object.entries(locations).map(([k, v]) => (
              <button
                className="row"
                key={k}
                disabled={v === h.place}
                onClick={() => act("move", { location: k })}
              >
                <MapPin />
                {v}
                {v === h.place ? " · 当前" : ""}
                <ChevronRight />
              </button>
            ))}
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
      case "全部指令":
        return (
          <>
            <p>
              {live
                ? "选择工具查看说明并填写参数。"
                : "本地试玩指令 · 绑定正式角色后可使用全部 MCP 工具。"}
            </p>
            <div className="grid">
              {list
                .filter((x) => !privateNames.includes(x.name))
                .map((t) => (
                  <button key={t.name} onClick={() => select(t)}>
                    {labels[t.name] || t.name}
                    <small>{t.name}</small>
                  </button>
                ))}
            </div>
            {!live && goLive}
          </>
        );
      case "工具参数":
        if (!tool) return null;
        return (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              act(
                tool.name,
                Object.fromEntries(
                  Object.entries(params).filter(([, v]) => v !== ""),
                ),
              );
            }}
          >
            <b>
              {labels[tool.name]} · {tool.name}
            </b>
            <p>{tool.description}</p>
            {Object.entries(tool.inputSchema.properties)
              .filter(([k]) => k !== "token")
              .map(([k, v]) => {
                const set = (x: string) =>
                  V({
                    ...params,
                    [k]:
                      x === ""
                        ? ""
                        : v.type === "boolean"
                          ? x === "true"
                          : v.type === "number" || v.type === "integer"
                            ? Number(x)
                            : x,
                  });
                const required = tool.inputSchema.required?.includes(k);
                return (
                  <label key={k}>
                    {k}
                    {required ? " *" : ""} {v.description}
                    {v.type === "boolean" ? (
                      <select
                        required={required}
                        onChange={(e) => set(e.target.value)}
                      >
                        <option value="">默认</option>
                        <option value="true">是</option>
                        <option value="false">否</option>
                      </select>
                    ) : (
                      <input
                        required={required}
                        type={
                          ["number", "integer"].includes(v.type)
                            ? "number"
                            : "text"
                        }
                        onChange={(e) => set(e.target.value)}
                      />
                    )}
                  </label>
                );
              })}
            <button className="primary">执行指令</button>
          </form>
        );
      case "江湖指南":
        return (
          <>
            <p>
              江湖无等级。练功、历练可增加搭配中功法的熟练度，只有功法境界突破才会增长力、敏、体。正式服达到条件后，通过「更多
              → 突破」进化阶位。
            </p>
            <p>三维总和决定品级，数字越大越强。五品解锁皇宫禁地。</p>
            <div className="grid">
              {grades.map((g, i) => (
                <span key={g}>
                  {"一二三四五六七八九"[i]}品 ≥ {g}
                </span>
              ))}
            </div>
            <p>
              本地试玩仅模拟基础循环。正式服需通过设置创建或导入角色，以服务器回执为准。指令栏支持工具名加
              JSON 参数。
            </p>
            <a href="https://wulin.xtools.fun" target="_blank" rel="noreferrer">
              死亡武林主页 ↗
            </a>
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
                <p>江湖榜为正式服排行，需要先创建或导入角色。</p>
                {goLive}
              </>
            ) : (
              <>
                <pre>{answer}</pre>
                {!live && modal === "行囊" && (
                  <button onClick={() => act("eat")}>食用肉包子</button>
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
  return (
    <>
      <header>
        <div className="wrap bar">
          <button className="logo" onClick={() => show("江湖指南")}>
            死亡武林<i>江湖</i>
          </button>
          <nav>
            {nav.map(([s, I], i) => (
              <button
                className={i === 0 ? "active" : ""}
                key={s}
                disabled={busy}
                onClick={() => (i ? inspect(s) : show())}
              >
                <I />
                {s}
              </button>
            ))}
          </nav>
          <div className="utilities">
            <button className="connection" onClick={() => settings("MCP 设置")}>
              <i className={online === "已连接" ? "green" : ""} /> MCP {online}
            </button>
            <button title="江湖指南" onClick={() => show("江湖指南")}>
              <CircleHelp />
            </button>
            <button title="设置" onClick={() => settings()}>
              <Settings />
            </button>
          </div>
        </div>
      </header>
      <main className="wrap">
        <aside>
          <section className="profile">
            <div className="portrait">
              <h2>{h.name}</h2>
              <span>{h.rank}</span>
              <button onClick={() => settings("角色接入")}>
                {live ? "正式角色" : "本地试玩"}
                <ChevronRight />
              </button>
            </div>
            <div className="details">
              <div className="vitals">
                {[
                  ["气血", h.hp, h.max, HeartPulse],
                  ["饱食", h.food, 100, Wheat],
                ].map(([s, x, y, I], i) => {
                  const Icon = I as typeof Wheat;
                  return (
                    <div key={i}>
                      <div className="line">
                        <Icon />
                        {String(s)}
                        <strong>
                          {String(x)} <em>/ {String(y)}</em>
                        </strong>
                      </div>
                      <div className="meter">
                        <i
                          style={{
                            width:
                              Math.min(100, (Number(x) / Number(y)) * 100) +
                              "%",
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="stats">
                {(
                  [
                    [HandFist, "力量", h.power],
                    [Wind, "敏捷", h.speed],
                    [Shield, "体魄", h.body],
                  ] as const
                ).map(([I, s, x]) => (
                  <div key={s}>
                    <span>
                      <I />
                      {s}
                    </span>
                    <b>{x}</b>
                  </div>
                ))}
              </div>
              <div className="money">
                <span>
                  <i />
                  银两 <b>{h.silver}</b>
                </span>
                <span>
                  <Coins />
                  铜钱 <b>{h.coin}</b>
                </span>
              </div>
              <button
                className="detail"
                disabled={busy}
                onClick={() => inspect("角色详情")}
              >
                角色详情 <ChevronRight />
              </button>
            </div>
          </section>
          <section className="agent">
            <div className="line">
              <Bot />
              <b>AI 托管</b>
              <button
                aria-label="AI 托管"
                role="switch"
                aria-checked={!!auto}
                className={"switch " + (auto ? "on" : "")}
                onClick={() =>
                  auto
                    ? stopAuto()
                    : cfg.key
                      ? show("AI 托管")
                      : settings("模型设置")
                }
              >
                <i />
              </button>
            </div>
            <button className="model" onClick={() => settings("模型设置")}>
              <SlidersHorizontal />
              {cfg.key ? cfg.model : "配置大模型"}
              <ChevronRight />
            </button>
            {!!auto && <small>托管中 · 剩余 {auto} 回合</small>}
          </section>
        </aside>
        <article>
          <section className="scene">
            <div className="where">
              <MapPin />
              当前位置
            </div>
            <h1>{h.place}</h1>
            <p>{scenes[h.place] || "山水迢迢，江湖路远。"}</p>
            <button
              onClick={() => {
                V({});
                show("江湖地图");
              }}
            >
              <MapIcon />
              江湖地图
            </button>
          </section>
          <section className="journal">
            <div className="title">
              <ScrollText />
              <h3>江湖见闻</h3>
              <span>第 {h.turn} 回合</span>
              <button
                disabled={busy}
                title="刷新状态"
                onClick={() => act("status")}
              >
                <RefreshCw />
              </button>
              <button title="清空见闻" onClick={() => show("清空见闻")}>
                <Trash2 />
              </button>
            </div>
            <div className="feed" ref={feed}>
              {!logs.length && <p>静候下一回合。</p>}
              {logs.map(([kind, text], i) => (
                <div
                  key={i}
                  className={
                    "entry " +
                    (kind === "系统"
                      ? "red"
                      : kind === "提示"
                        ? "gold"
                        : kind === "见闻"
                          ? ""
                          : "jade")
                  }
                >
                  <i />
                  <span>{kind}</span>
                  <div>{text}</div>
                </div>
              ))}
              {busy && !modal && <small>静候回音…</small>}
            </div>
            <div className="controls">
              <div className="actions">
                {actions.map(([k, I]) => (
                  <button key={k} disabled={busy} onClick={() => quick(k)}>
                    <I />
                    {labels[k] || "更多"}
                  </button>
                ))}
              </div>
              <form
                className="command"
                onSubmit={(e) => {
                  e.preventDefault();
                  send();
                }}
              >
                <Feather />
                <input
                  value={msg}
                  onChange={(e) => Q(e.target.value)}
                  placeholder="输入行动指令，或向 AI 描述你的意图…"
                />
                <button className="primary" disabled={busy}>
                  {busy ? <LoaderCircle /> : <SendHorizontal />}发送
                </button>
              </form>
            </div>
          </section>
        </article>
      </main>
      {modal && (
        <div
          className="shade"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !busy) show();
          }}
        >
          <section role="dialog" aria-modal="true">
            <div className="title">
              <h3>{modal}</h3>
              <button disabled={busy} aria-label="关闭" onClick={() => show()}>
                <X />
              </button>
            </div>
            <fieldset disabled={busy}>
              {content()}
              {busy && <small>正在连接…</small>}
              {note && <p className="note">{note}</p>}
            </fieldset>
          </section>
        </div>
      )}
    </>
  );
}
