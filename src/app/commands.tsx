import { useState } from "react";
import {
  Plus,
  Minus,
  Search,
  ArrowLeft,
  ChevronRight,
  SlidersHorizontal,
} from "lucide-react";
import { type Args, type Tool, labels, locations } from "./game";
import { privateNames } from "./client";
const groups: Record<string, string[]> = {
  修行与历练: [
    "train",
    "meditate",
    "fight",
    "learn",
    "tournament",
    "bounty",
    "breakthrough",
    "sect",
  ],
  人物与行囊: ["status", "bag", "equip", "lock", "loadout", "eat", "quick"],
  江湖事务: [
    "move",
    "leaderboard",
    "gang",
    "house",
    "do",
    "board",
    "guestbook",
    "royal",
  ],
  商贸与制造: ["shop", "market", "buy", "sell", "craft", "mine", "trade"],
};
const argNames: Record<string, string> = {
  item: "物品",
  count: "数量",
  quantity: "数量",
  amount: "数额",
  location: "地点",
  destination: "目的地",
  full: "完整信息",
  page: "页码",
  type: "类型",
  skill: "功法",
  target: "目标",
  name: "名称",
  action: "行动",
  slot: "部位",
  mode: "方式",
  content: "内容",
  message: "留言",
  text: "文字",
  id: "编号",
  limit: "条数",
  level: "等级",
  price: "价格",
  confirm: "确认",
  weapon: "兵器",
  food: "食物",
  category: "类别",
  direction: "方向",
  command: "指令",
};
const translate: Record<string, string> = {
  ...labels,
  ...locations,
  total: "综合",
  power: "三维",
  list: "列表",
  info: "详情",
  use: "使用",
  add: "添加",
  read: "阅读",
  true: "是",
  false: "否",
  accept: "接受",
  cancel: "取消",
  view: "查看",
};
export const fields = (tool: Tool) =>
  Object.entries(tool.inputSchema.properties).filter(
    ([k]) => k !== "token" && k !== "req_id",
  );
export function Commands({
  list,
  choose,
  customize,
}: {
  list: Tool[];
  choose: (t: Tool) => void;
  customize?: () => void;
}) {
  const [q, set] = useState("");
  const tools = list.filter(
    (t) =>
      !privateNames.includes(t.name) &&
      [t.name, labels[t.name], t.description]
        .join(" ")
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );
  return (
    <>
      <div className="search">
        <Search />
        <input
          aria-label="查找指令"
          value={q}
          onChange={(e) => set(e.target.value)}
          placeholder="查找指令或用途"
        />
      </div>
      {customize && (
        <button className="row" onClick={customize}>
          <SlidersHorizontal />
          调整快捷栏
          <ChevronRight />
        </button>
      )}
      {!tools.length && <p>未找到指令。请换个关键词。</p>}
      {Object.entries({
        ...groups,
        其他指令: tools
          .map((t) => t.name)
          .filter((n) => !Object.values(groups).flat().includes(n)),
      }).map(([title, names]) => {
        const matches = tools.filter((t) => names.includes(t.name));
        return matches.length ? (
          <section className="category" key={title}>
            <b>{title}</b>
            <div className="grid">
              {matches.map((t) => (
                <button
                  key={t.name}
                  title={t.description}
                  onClick={() => choose(t)}
                >
                  {labels[t.name] || t.name}
                  {fields(t).length > 0 && <ChevronRight />}
                </button>
              ))}
            </div>
          </section>
        ) : null;
      })}
    </>
  );
}
export function Shortcuts({
  items,
  list,
  save,
  defaults,
}: {
  items: string[];
  list: Tool[];
  save: (s: string[]) => void;
  defaults: string[];
}) {
  const [keys, set] = useState(items);
  const [slot, select] = useState(0);
  return (
    <>
      <p>先选一个位置，再点下方的指令替换。已在快捷栏的指令会互换位置。</p>
      <div className="grid">
        {keys.map((key, i) => (
          <button key={i} aria-pressed={slot === i} onClick={() => select(i)}>
            {i + 1} · {labels[key] || key}
          </button>
        ))}
      </div>
      <div className="grid">
        {list
          .filter((t) => !privateNames.includes(t.name))
          .map((t) => (
            <button
              key={t.name}
              aria-pressed={keys[slot] === t.name}
              onClick={() => {
                const next = keys.slice(),
                  old = next.indexOf(t.name);
                if (old !== -1) next[old] = keys[slot];
                next[slot] = t.name;
                set(next);
              }}
            >
              {labels[t.name] || t.name}
            </button>
          ))}
      </div>
      <div className="split">
        <button onClick={() => set(defaults)}>恢复默认</button>
        <button className="primary" onClick={() => save(keys)}>
          保存快捷栏
        </button>
      </div>
    </>
  );
}
export function Parameters({
  tool,
  run,
  back,
}: {
  tool: Tool;
  run: (args: Args) => void;
  back: () => void;
}) {
  const [values, setValues] = useState<Args>({});
  const specs = fields(tool);
  const required = (k: string) => tool.inputSchema.required?.includes(k);
  const ready = specs.every(
    ([k]) =>
      !required(k) ||
      (values[k] !== undefined && String(values[k]).trim() !== ""),
  );
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (ready)
          run(
            Object.fromEntries(
              Object.entries(values).filter(([, v]) => v !== ""),
            ) as Args,
          );
      }}
    >
      <button type="button" className="back" onClick={back}>
        <ArrowLeft />
        全部指令
      </button>
      <h3>{labels[tool.name] || tool.name}</h3>
      <p>{tool.description}</p>
      {specs.map(([k, p]) => {
        const set = (value: Args[string]) =>
          setValues((old) => ({ ...old, [k]: value }));
        const val = values[k] ?? "";
        const first = Array.isArray(p.enum)
          ? p.enum.map((value) => ({
              value,
              label: translate[String(value)] || String(value),
            }))
          : p.oneOf
              ?.filter((t) => t.const != null)
              .map((t) => ({
                value: t.const!,
                label: t.title || String(t.const),
              }));
        const options = first?.length
          ? first
          : p.type === "boolean"
            ? [
                { value: true, label: "是" },
                { value: false, label: "否" },
              ]
            : null;
        const numeric = ["integer", "number"].includes(p.type);
        const name = p.title || argNames[k] || k;
        const base = Number(val !== "" ? val : (p.default ?? p.minimum ?? 0));
        const adjust = (n: number) =>
          Math.min(p.maximum ?? 1e9, Math.max(p.minimum ?? -1e9, n));
        return (
          <div className="param" key={k}>
            <b>
              {name} {required(k) ? "*" : "（选填）"}
            </b>
            {p.description && <small>{p.description}</small>}
            {options ? (
              <div className="choices">
                {!required(k) && (
                  <button
                    type="button"
                    aria-pressed={val === ""}
                    onClick={() => set("")}
                  >
                    默认
                  </button>
                )}
                {options.map((o) => (
                  <button
                    type="button"
                    key={String(o.value)}
                    aria-pressed={val === o.value}
                    onClick={() => set(o.value)}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
            ) : (
              <>
                <div className="amount">
                  {numeric && (
                    <button
                      type="button"
                      aria-label={"减少" + name}
                      onClick={() => set(adjust(base - 1))}
                    >
                      <Minus />
                    </button>
                  )}
                  <input
                    aria-label={name}
                    type={numeric ? "number" : "text"}
                    required={required(k)}
                    value={String(val)}
                    min={p.minimum}
                    max={p.maximum}
                    step={p.type === "integer" ? 1 : "any"}
                    placeholder={
                      p.default !== undefined
                        ? String(p.default)
                        : "请输入" + name
                    }
                    onChange={(e) =>
                      set(
                        numeric && e.target.value !== ""
                          ? Number(e.target.value)
                          : e.target.value,
                      )
                    }
                  />
                  {numeric && (
                    <button
                      type="button"
                      aria-label={"增加" + name}
                      onClick={() => set(adjust(base + 1))}
                    >
                      <Plus />
                    </button>
                  )}
                </div>
                {numeric && (
                  <div className="choices">
                    {[1, 5, 10]
                      .filter((n) => adjust(n) === n)
                      .map((n) => (
                        <button
                          key={n}
                          type="button"
                          aria-pressed={val === n}
                          onClick={() => set(n)}
                        >
                          {n}
                        </button>
                      ))}
                  </div>
                )}
                {k === "location" && (
                  <div className="choices">
                    {Object.entries(locations).map(([v, l]) => (
                      <button
                        key={v}
                        type="button"
                        aria-pressed={val === v}
                        onClick={() => set(v)}
                      >
                        {l}
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        );
      })}
      <button disabled={!ready} className="primary">
        执行{labels[tool.name] || tool.name}
      </button>
    </form>
  );
}
