import { useEffect, useRef, type ReactNode } from "react";
import {
  LockKeyhole,
  LockKeyholeOpen,
  MapPin,
  ChevronRight,
  Shield,
  Sword,
  Wheat,
  PackageOpen,
  Check,
  X,
  Coins,
  BookOpen,
  ArrowUpFromLine,
} from "lucide-react";
import {
  type Hero,
  type Args,
  locations,
  demoBag,
  demoShop,
  demoEncounter,
  demoProgress,
  scenes,
} from "./game";
import { art } from "./client";
type Act = (name: string, args?: Args) => void;
export function Modal({
  title,
  busy,
  onClose,
  children,
}: {
  title: string;
  busy: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      className="paper"
      ref={dialog}
      aria-labelledby="modal-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
      onClick={(e) => {
        if (!busy && e.target === dialog.current) {
          const r = dialog.current.getBoundingClientRect();
          if (
            e.clientX < r.left ||
            e.clientX > r.right ||
            e.clientY < r.top ||
            e.clientY > r.bottom
          )
            onClose();
        }
      }}
    >
      <div className="title">
        <h3 id="modal-title">{title}</h3>
        <button
          className="icon"
          aria-label="关闭"
          disabled={busy}
          onClick={onClose}
        >
          <X />
        </button>
      </div>
      <fieldset disabled={busy}>{children}</fieldset>
    </dialog>
  );
}
export function Market({
  h,
  shop,
  act,
  toggle,
}: {
  h: Hero;
  shop: boolean;
  act: Act;
  toggle: () => void;
}) {
  const goods = shop ? demoShop(h) : demoBag(h);
  return (
    <>
      <div className="balance">
        <Coins />
        {h.silver} 银 {h.coin} 铜
        <button onClick={toggle}>
          {shop ? "查看行囊" : "前往商铺"} <ChevronRight />
        </button>
      </div>
      {goods.map((g) => {
        const Icon = {
          武器: Sword,
          衣甲: Shield,
          食物: Wheat,
          材料: PackageOpen,
        }[g.slot];
        const gear = g.slot === "武器" || g.slot === "衣甲";
        const use = (action: string) => act(action, { item: g.id });
        return (
          <div key={g.id} className="good">
            <span className="tile">
              <Icon />
            </span>
            <section>
              <b>{g.name}</b>
              {(g.count > 1 || g.slot === "食物") && !shop
                ? " × " + g.count
                : ""}
              {g.equipped && <em>已装备</em>}
              <small>{g.effect}</small>
            </section>
            <div>
              {shop ? (
                <button
                  disabled={gear && g.count > 0}
                  onClick={() => use("buy")}
                >
                  {gear && g.count ? "已拥有" : g.price + " 铜 · 买入"}
                </button>
              ) : (
                <>
                  {gear && !g.equipped && (
                    <button onClick={() => use("equip")}>装备</button>
                  )}
                  {g.slot === "食物" && (
                    <button disabled={h.food >= 100} onClick={() => act("eat")}>
                      食用
                    </button>
                  )}
                  {g.canSell && !g.locked && (
                    <button onClick={() => use("sell")}>
                      售 {g.sellPrice} 铜
                    </button>
                  )}
                  <button
                    className={g.locked ? "cinnabar" : "icon"}
                    aria-label={(g.locked ? "解锁" : "锁定") + g.name}
                    title={g.locked ? "解锁" : "锁定防误售"}
                    onClick={() => use("lock")}
                  >
                    {g.locked ? <LockKeyhole /> : <LockKeyholeOpen />}
                  </button>
                </>
              )}
            </div>
          </div>
        );
      })}
      <p>
        {shop
          ? h.place + "货栈 · 1 银折 100 铜，付款自动找零。各地货品不同。"
          : "锁定可防误售。正在穿戴的装备和唯一的武器无法出售。"}
      </p>
    </>
  );
}
export function Atlas({ h, live, act }: { h: Hero; live: boolean; act: Act }) {
  return (
    <>
      {Object.entries(locations).map(([key, place]) => {
        const e = live ? null : demoEncounter({ ...h, place });
        return (
          <button
            key={key}
            className="destination"
            style={{ backgroundImage: art(place) }}
            disabled={place === h.place}
            onClick={() => act("move", { location: key })}
          >
            <span>
              <b>
                {place === h.place && <MapPin />}
                {place}
                {place === h.place ? " · 当前" : ""}
              </b>
              <small>
                {e
                  ? e.enemy +
                    " · 预计损血 " +
                    e.damage +
                    " · " +
                    e.reward +
                    " 铜"
                  : scenes[place]}
              </small>
            </span>
            {place !== h.place && <ChevronRight />}
          </button>
        );
      })}
    </>
  );
}
export function Progress({ h, act }: { h: Hero; act: Act }) {
  const p = demoProgress(h);
  return (
    <>
      <div className="balance">
        <BookOpen />
        {p.level}
        <b>{p.xp} / 100</b>
      </div>
      <div className="track">
        <i style={{ width: p.xp + "%" }} />
      </div>
      <p>
        基础拳法、剑法、身法与心法同修。熟练度每满 100，力量、敏捷、体魄各提升 5
        点。
      </p>
      <p>{p.hint}</p>
      <div className="split">
        <button onClick={() => act("train")}>练功 +25</button>
        <button
          className="primary"
          disabled={!p.ready}
          onClick={() => act("breakthrough")}
        >
          <ArrowUpFromLine />
          {p.maxed ? "九品已成" : "突破"}
        </button>
      </div>
    </>
  );
}
export function Journal({ h, logs }: { h: Hero; logs: string[][] }) {
  return (
    <>
      <div className="balance">
        <Check />
        {h.name} · {h.rank}
      </div>
      {Object.values(locations).map((place) => {
        const e = demoEncounter({ ...h, place }),
          wins = h.wins?.[place] || 0;
        return (
          <div key={place} className="good">
            <MapPin />
            <section>
              <b>
                {place}　{e.enemy}
              </b>
              <small>特产 {e.drop}　胜三场可获当地兵器</small>
            </section>
            <b>{wins} 胜</b>
          </div>
        );
      })}
      <p>
        累计熟练度 {h.xp} · 共经历 {h.turn - 1} 回合
      </p>
      <p>见闻簿保留最近 100 条记录。当前收录 {logs.length} 条。</p>
    </>
  );
}
