"use client";

import {
  ArrowRight,
  Check,
  Goal,
  Minus,
  Plus,
  Eye,
  EyeOff,
  Flag,
  Landmark,
  Mic,
  MonitorPlay,
  Pause,
  Play,
  RotateCcw,
  Shuffle,
  SkipForward,
  Undo2,
  X,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import {
  BANK_QUESTIONS,
  actingTeam,
  bankTeam,
  careerPoints,
  bankTurns,
  subTotal,
  whoPoints,
} from "../../features/football/logic";
import type {
  FootballAction,
  FootballState,
  SubActions,
  SubId,
} from "../../features/football/types";
import { SUB_IDS, SUB_NAMES } from "../../features/football/types";
import { subBrief } from "../../features/football/rules";
import { isRunning } from "../../shared/timer";
import { footballPlayedIds, freshFirst } from "../../shared/played";
import { newestPlayed, RepeatNotice } from "../RepeatNotice";
import {
  fitsLevel,
  MIXED_LEVEL_SUBS,
  LEVEL_NAMES,
  LEVELS,
  type HostView,
  type Question,
  type SessionAction,
  type TeamIndex,
  type Timer,
} from "../../shared/types";
import { useNow } from "../client";
import {
  FOOTBALL_LOOK as L0,
  SUB_THEME,
  type FootballLook,
} from "./footballTheme";
import {
  Btn,
  Card,
  ConfirmBtn,
  TeamDot,
  field,
  fmtTime,
  secondsLeft,
} from "../kit";

type Run = (a: SessionAction) => Promise<void>;
type Go = (a: FootballAction) => void;
type Ctx = { view: HostView; s: FootballState; go: Go; offset: number };

const TEAMS: TeamIndex[] = [0, 1];
const sub = <K extends SubId>(id: K, action: SubActions[K]): FootballAction =>
  ({ type: "sub", sub: id, action }) as FootballAction;

export function FootballHost({
  view,
  run,
  offset,
  onBack,
}: {
  view: HostView;
  run: Run;
  offset: number;
  onBack: () => void;
}) {
  const L = L0;
  const s = view.games.football;
  const go: Go = (action) =>
    void run({ type: "game", game: "football", action });
  const onScreen = view.activeGame === "football";
  const live = s.status === "playing" || s.status === "paused";

  return (
    <div className="flex flex-col gap-5">
      <header
        className={`relative overflow-hidden ${L.radius} p-5`}
        style={L.hero}
      >
        <div className="relative flex flex-wrap items-center gap-4">
          <button
            type="button"
            onClick={onBack}
            className={`flex size-10 items-center justify-center rounded-xl border transition ${L.light ? "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100" : "border-white/10 bg-white/5 text-neutral-200 hover:bg-white/10"}`}
            title="الألعاب"
          >
            <ArrowRight className="size-5" />
          </button>
          <div
            className={`flex size-14 items-center justify-center ${L.radius}`}
            style={L.heroIcon}
          >
            <Goal className="size-8" />
          </div>
          <div>
            <h2
              className="text-3xl leading-tight font-black"
              style={{ color: L.title }}
            >
              <bdi dir="ltr">90+</bdi>
            </h2>
            <p className="text-sm" style={{ color: "#dbe6ff" }}>
              {
                {
                  setup: "إعداد المباراة",
                  playing: s.current
                    ? `الفقرة الحالية: ${SUB_NAMES[s.current]}`
                    : "اختر الفقرة الجاية",
                  paused: "متوقفة مؤقتًا",
                  finished: "انتهت المباراة",
                }[s.status]
              }
              {s.level && (
                <span className="ms-2 rounded-full bg-white/15 px-2 py-0.5 text-xs font-bold">
                  {LEVEL_NAMES[s.level]}
                </span>
              )}
            </p>
          </div>
          <div className="ms-auto flex flex-wrap gap-2">
            <Btn
              tone={onScreen ? "ghost" : "primary"}
              disabled={onScreen}
              onClick={() => run({ type: "display:show", game: "football" })}
            >
              <MonitorPlay className="size-4" />{" "}
              {onScreen ? "معروضة على الشاشة" : "اعرض على الشاشة"}
            </Btn>
            {s.status !== "setup" && (
              <Btn
                disabled={!view.undoCount.football}
                onClick={() => run({ type: "game:undo", game: "football" })}
              >
                <Undo2 className="size-4" /> تراجع
              </Btn>
            )}
            {s.status === "playing" && (
              <Btn onClick={() => go({ type: "pause" })}>
                <Pause className="size-4" /> إيقاف مؤقت
              </Btn>
            )}
            {s.status === "paused" && (
              <Btn tone="primary" onClick={() => go({ type: "resume" })}>
                <Play className="size-4" /> استئناف
              </Btn>
            )}
            {live && (
              <ConfirmBtn
                ask="إنهاء \u206690+\u2069 الآن وإعلان النتيجة؟"
                onConfirm={() => go({ type: "finish" })}
              >
                <Flag className="size-4" /> إنهاء
              </ConfirmBtn>
            )}
            {s.status !== "setup" && (
              <ConfirmBtn
                ask="إعادة ضبط \u206690+\u2069؟ تُمسح النقاط والجولات لهذه اللعبة فقط."
                onConfirm={() => run({ type: "game:reset", game: "football" })}
              >
                <RotateCcw className="size-4" /> إعادة ضبط
              </ConfirmBtn>
            )}
          </div>
        </div>
        {live && (
          <RepeatNotice content={view.content} ids={newestPlayed(view.content, footballPlayedIds(s, view.content))} />
        )}
      </header>

      {s.status === "setup" ? (
        <Setup view={view} s={s} go={go} L={L} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
          <div className="flex flex-col gap-4">
            <Scores view={view} s={s} />
            {s.status === "finished" ? (
              <Finished view={view} s={s} />
            ) : s.current ? (
              <fieldset
                disabled={s.status === "paused"}
                className="flex flex-col gap-4 disabled:opacity-60"
              >
                {s.briefing ? (
                  <Briefing s={s} go={go} />
                ) : (
                  <>
                    <SubPanel view={view} s={s} go={go} offset={offset} />
                    <Btn
                      className="self-start"
                      onClick={() => go({ type: "rules", show: true })}
                    >
                      <Eye className="size-4" /> اعرض القوانين على الشاشة
                    </Btn>
                  </>
                )}
              </fieldset>
            ) : (
              <SubPicker s={s} go={go} />
            )}
          </div>
          <div className="flex flex-col gap-4">
            <Progress s={s} />
            <Card title="السجل">
              <ol className="flex max-h-80 flex-col-reverse gap-1 overflow-y-auto text-sm">
                {s.history.map((h, i) => (
                  <li key={i} className="text-neutral-300">
                    {h.text}
                  </li>
                ))}
              </ol>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------- setup ----------------

function Setup({
  view,
  s,
  go,
  L,
}: {
  view: HostView;
  s: FootballState;
  go: Go;
  L: FootballLook;
}) {
  const toggleSub = (id: SubId) =>
    go({
      type: "configure",
      selected: s.selected.includes(id)
        ? s.selected.filter((x) => x !== id)
        : [...s.selected, id],
    });
  const togglePlayer = (team: TeamIndex, id: string) => {
    const lineup: [string[], string[]] = [[...s.lineup[0]], [...s.lineup[1]]];
    lineup[team] = lineup[team].includes(id)
      ? lineup[team].filter((x) => x !== id)
      : [...lineup[team], id];
    go({ type: "configure", lineup });
  };
  const allOn = s.selected.length === SUB_IDS.length;
  const lineupOk = s.lineup[0].length === 2 && s.lineup[1].length === 2;
  const ready = !!s.level && s.selected.length > 0 && lineupOk;
  const rounds = s.selected.reduce((n, id) => n + subTotal(s.subs, id), 0);

  return (
    <div className="flex flex-col gap-5">
    <section className={`${L.radius} p-4`} style={L.panel}>
      <h3 className="mb-1 text-xl font-black" style={{ color: L.title }}>
        المستوى
      </h3>
      <p className="mb-3 text-sm" style={{ color: L.muted }}>
        الأسئلة تنسحب من هذا المستوى بس.
      </p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {LEVELS.map((lv) => {
          const on = s.level === lv;
          return (
            <button
              key={lv}
              type="button"
              onClick={() => go({ type: "configure", level: lv })}
              className="flex items-center justify-center gap-1.5 rounded-xl border px-3 py-3 text-lg font-black transition"
              style={
                on
                  ? { borderColor: L.link, background: `${L.link}26`, color: L.title }
                  : L.chipOff
              }
            >
              {on && <Check className="size-4" style={{ color: L.link }} />}
              {LEVEL_NAMES[lv]}
            </button>
          );
        })}
      </div>
    </section>
    <div className="grid items-start gap-5 lg:grid-cols-[1fr_360px]">
      <section>
        <div className="mb-3 flex items-end justify-between">
          <div>
            <h3 className="text-xl font-black" style={{ color: L.title }}>
              الفقرات
            </h3>
            <p className="text-sm" style={{ color: L.muted }}>
              اختر الفقرات اللي بتنلعب الليلة وعدد جولات كل وحدة.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              go({ type: "configure", selected: allOn ? [] : [...SUB_IDS] })
            }
            className="text-sm font-bold hover:underline"
            style={{ color: L.link }}
          >
            {allOn ? "إلغاء الكل" : "اختيار الكل"}
          </button>
        </div>
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {SUB_IDS.map((id) => (
            <SubTile
              key={id}
              id={id}
              s={s}
              L={L}
              on={s.selected.includes(id)}
              onToggle={() => toggleSub(id)}
              onRounds={(n) => go({ type: "configure", totals: { [id]: n } })}
            />
          ))}
        </ul>
      </section>

      <aside className="flex flex-col gap-4 lg:sticky lg:top-20">
        <div className={`${L.radius} p-4`} style={L.panel}>
          <h3 className="mb-1 text-lg font-black" style={{ color: L.title }}>
            التشكيلة
          </h3>
          <p className="mb-4 text-xs" style={{ color: L.muted }}>
            لاعبين اثنين من كل فريق.
          </p>
          {TEAMS.map((t) => {
            const team = view.teams[t];
            const roster = view.players.filter((p) => p.team === t);
            return (
              <div key={t} className="mb-4 last:mb-0">
                <div className="mb-2 flex items-center gap-2">
                  <TeamDot team={team} />
                  <span className="font-bold" style={{ color: team.color }}>
                    {team.name}
                  </span>
                  <span className="ms-auto flex gap-1">
                    {[0, 1].map((i) => (
                      <span
                        key={i}
                        className="h-1.5 w-6 rounded-full"
                        style={{
                          background:
                            i < s.lineup[t].length
                              ? team.color
                              : L.light
                                ? "#dde4f0"
                                : "rgb(255 255 255 / 0.12)",
                        }}
                      />
                    ))}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {roster.map((p) => {
                    const on = s.lineup[t].includes(p.id);
                    const full = !on && s.lineup[t].length >= 2;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        disabled={full}
                        onClick={() => togglePlayer(t, p.id)}
                        className="flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-bold transition disabled:opacity-30"
                        style={
                          on
                            ? {
                                borderColor: team.color,
                                background: `${team.color}26`,
                                color: L.title,
                              }
                            : L.chipOff
                        }
                      >
                        {on && (
                          <Check
                            className="size-3.5"
                            style={{ color: team.color }}
                          />
                        )}
                        {p.name}
                      </button>
                    );
                  })}
                  {!roster.length && (
                    <p className="text-xs text-neutral-500">
                      أضف لاعبين من تبويب الفرق.
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className={`${L.radius} p-4`} style={L.panel}>
          <div className="mb-4 grid grid-cols-2 gap-3 text-center">
            <div className={`${L.radius} py-3`} style={L.stat}>
              <p
                className="text-3xl font-black tabular-nums"
                style={{ color: L.title }}
              >
                {s.selected.length}
              </p>
              <p className="text-xs" style={{ color: L.muted }}>
                فقرات
              </p>
            </div>
            <div className={`${L.radius} py-3`} style={L.stat}>
              <p
                className="text-3xl font-black tabular-nums"
                style={{ color: L.title }}
              >
                {rounds}
              </p>
              <p className="text-xs" style={{ color: L.muted }}>
                جولة وأدوار
              </p>
            </div>
          </div>
          <Btn
            tone="primary"
            className="w-full py-3.5 text-base"
            disabled={!ready}
            onClick={() => go({ type: "start" })}
          >
            <Play className="size-5" /> ابدأ المباراة
          </Btn>
          {!ready && (
            <p className="mt-2 text-center text-xs" style={{ color: L.muted }}>
              {!s.level
                ? "اختر المستوى."
                : !s.selected.length
                  ? "اختر فقرة وحدة على الأقل."
                  : "اختر لاعبين اثنين من كل فريق."}
            </p>
          )}
        </div>
      </aside>
    </div>
    </div>
  );
}

function SubTile({
  id,
  s,
  L,
  on,
  onToggle,
  onRounds,
}: {
  id: SubId;
  s: FootballState;
  L: FootballLook;
  on: boolean;
  onToggle: () => void;
  onRounds: (n: number) => void;
}) {
  const Icon = SUB_THEME[id].icon;
  const accent = L.accent(id);
  const total = subTotal(s.subs, id);
  const max = id === "acting" ? 20 : 15;
  const stepBtn = `flex size-7 items-center justify-center rounded-lg disabled:opacity-30 ${L.light ? "text-slate-600 hover:bg-slate-200" : "text-neutral-300 hover:bg-white/10"}`;
  return (
    <li
      className={`group relative flex flex-col ${L.radius} p-4 transition`}
      style={L.tile(on, accent)}
    >
      <button
        type="button"
        onClick={onToggle}
        className={`absolute inset-0 ${L.radius}`}
        aria-pressed={on}
        aria-label={SUB_NAMES[id]}
      />
      <div className="pointer-events-none flex items-start justify-between">
        <span
          className={`flex size-11 items-center justify-center ${L.radius} transition`}
          style={L.icon(on, accent)}
        >
          <Icon className="size-6" />
        </span>
        <span
          className="flex size-6 items-center justify-center rounded-full border-2 transition"
          style={L.check(on, accent)}
        >
          {on && (
            <Check
              className="size-4"
              style={{ color: L.checkInk }}
              strokeWidth={3}
            />
          )}
        </span>
      </div>
      <h4
        className="pointer-events-none mt-3 text-lg font-black"
        style={{ color: L.tileName(on) }}
      >
        {SUB_NAMES[id]}
      </h4>
      <p
        className="pointer-events-none mt-0.5 flex-1 text-xs leading-relaxed"
        style={{ color: L.tileBlurb(on) }}
      >
        {SUB_THEME[id].blurb}
      </p>
      <div
        className={`relative mt-3 flex items-center justify-between ${L.radius} px-2 py-1.5 ${on ? "" : "opacity-40"}`}
        style={L.stepper}
      >
        {id === "bank" ? (
          <span className="px-1 text-xs" style={{ color: L.muted }}>
            {s.subs.bank.mode === "A" ? "٣ أدوار لكل فريق" : "دوران لكل فريق"} ·
            تختار عند البداية
          </span>
        ) : (
          <>
            <button
              type="button"
              disabled={!on || total >= max}
              onClick={() => onRounds(total + 1)}
              className={stepBtn}
            >
              <Plus className="size-4" />
            </button>
            <span className="text-sm" style={{ color: L.muted }}>
              <b className="text-base tabular-nums" style={{ color: L.title }}>
                {total}
              </b>{" "}
              {id === "acting" ? "أدوار" : "جولات"}
            </span>
            <button
              type="button"
              disabled={!on || total <= 1}
              onClick={() => onRounds(total - 1)}
              className={stepBtn}
            >
              <Minus className="size-4" />
            </button>
          </>
        )}
      </div>
    </li>
  );
}

// ---------------- shared pieces ----------------

function Scores({ view, s }: { view: HostView; s: FootballState }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      {TEAMS.map((t) => {
        const team = view.teams[t];
        return (
          <div
            key={t}
            className="flex items-center gap-4 rounded-lg px-4 py-3"
            style={{
              background: "#0b1a44",
              boxShadow: `inset 0 -4px 0 ${team.color}`,
            }}
          >
            <span
              className="h-10 w-1.5 rounded-full"
              style={{ background: team.color }}
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-lg font-black text-white">
                {team.name}
              </p>
              <p className="truncate text-xs text-blue-200/60">
                {s.lineup[t]
                  .map((id) => view.players.find((p) => p.id === id)?.name)
                  .join(" · ")}
              </p>
            </div>
            <span className="flex h-14 min-w-16 items-center justify-center rounded-md bg-white px-3 text-4xl font-black text-[#0a1840] tabular-nums">
              {s.scores[t]}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function Progress({ s }: { s: FootballState }) {
  return (
    <Card title="الفئات">
      <ul className="flex flex-col gap-1.5 text-sm">
        {s.selected.map((id) => {
          const done = s.completed.includes(id);
          const now = s.current === id;
          return (
            <li
              key={id}
              className={`flex items-center justify-between rounded-lg px-3 py-1.5 ${now ? "bg-[#2f6bff]/20 text-blue-100" : done ? "text-neutral-500 line-through" : "text-neutral-200"}`}
            >
              <span className="font-bold">{SUB_NAMES[id]}</span>
              <span className="text-xs">
                {now
                  ? "الحين"
                  : done
                    ? "خلصت"
                    : `${subTotal(s.subs, id)} ${id === "acting" || id === "bank" ? "أدوار" : "جولات"}`}
              </span>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function SubPicker({ s, go }: { s: FootballState; go: Go }) {
  const left = s.selected.filter((id) => !s.completed.includes(id));
  return (
    <Card title={left.length ? "اختر الفئة الجاية" : "خلصت كل الفئات"}>
      {left.length ? (
        <div className="grid gap-2 sm:grid-cols-2">
          {left.map((id) => (
            <Btn
              key={id}
              className="justify-between py-4 text-base"
              disabled={s.status !== "playing"}
              onClick={() => go({ type: "open", sub: id })}
            >
              <span className="font-black">{SUB_NAMES[id]}</span>
              <span className="text-xs text-neutral-400">
                {subTotal(s.subs, id)}{" "}
                {id === "acting" || id === "bank" ? "أدوار" : "جولات"}
              </span>
            </Btn>
          ))}
        </div>
      ) : (
        <Btn
          tone="primary"
          className="w-full py-3"
          onClick={() => go({ type: "finish" })}
        >
          <Flag className="size-4" /> اعرض النتيجة النهائية
        </Btn>
      )}
    </Card>
  );
}

function Finished({ view, s }: { view: HostView; s: FootballState }) {
  const w =
    s.scores[0] === s.scores[1] ? null : s.scores[0] > s.scores[1] ? 0 : 1;
  const by = s.bySub ?? {};
  const played = s.selected.filter((id) => s.completed.includes(id) || by[id]);
  return (
    <Card title="انتهت \u206690+\u2069">
      <div className="flex items-center justify-center gap-3">
        {TEAMS.map((t, i) => (
          <span key={t} className="contents">
            {i === 1 && <span className="text-2xl text-white/40">–</span>}
            <span className="flex flex-col items-center gap-1">
              <span
                className="text-sm font-black"
                style={{ color: view.teams[t].color }}
              >
                {view.teams[t].name}
              </span>
              <span
                className="flex h-14 min-w-16 items-center justify-center rounded-lg bg-white px-3 text-4xl font-black text-[#0a1840] tabular-nums"
                style={{
                  boxShadow:
                    w === t ? `0 0 24px ${view.teams[t].color}` : "none",
                }}
              >
                {s.scores[t]}
              </span>
            </span>
          </span>
        ))}
      </div>
      <p
        className="mt-3 text-center text-2xl font-black"
        style={{ color: w === null ? "#fbbf24" : view.teams[w].color }}
      >
        {w === null ? "تعادل!" : `الفائز: ${view.teams[w].name}`}
      </p>
      {played.length > 0 && (
        <table className="mt-4 w-full text-sm">
          <thead>
            <tr className="text-xs text-blue-200/60">
              <th className="py-1 text-start font-bold">الفقرة</th>
              {TEAMS.map((t) => (
                <th key={t} className="py-1 font-bold">
                  {view.teams[t].name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {played.map((id) => {
              const p = by[id] ?? [0, 0];
              const lead = p[0] === p[1] ? null : p[0] > p[1] ? 0 : 1;
              return (
                <tr key={id} className="border-t border-white/5">
                  <td className="py-1.5 font-bold text-white">
                    {SUB_NAMES[id]}
                  </td>
                  {TEAMS.map((t) => (
                    <td
                      key={t}
                      className="py-1.5 text-center font-black tabular-nums"
                      style={{
                        color:
                          lead === t ? view.teams[t].color : "rgb(255 255 255 / 0.5)",
                      }}
                    >
                      {p[t]}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      <p className="mt-3 text-center text-xs text-neutral-400">
        النتيجة ظاهرة على الشاشة. «إعادة ضبط» تبدأ مباراة جديدة.
      </p>
    </Card>
  );
}

function RoundHead({
  title,
  round,
  total,
  unit = "الجولة",
  aside,
}: {
  title: string;
  round: number;
  total: number;
  unit?: string;
  aside?: ReactNode;
}) {
  const id = SUB_IDS.find((x) => SUB_NAMES[x] === title);
  const Icon = id ? SUB_THEME[id].icon : null;
  return (
    <div
      className="flex flex-wrap items-stretch overflow-hidden rounded-lg"
      style={{ background: "#0b1a44" }}
    >
      <div
        className="flex items-center gap-2 py-2.5 ps-4 pe-7 text-white"
        style={{
          background: "linear-gradient(180deg, #2f6bff, #1a44c4)",
          clipPath: "polygon(0 0, 100% 0, calc(100% - 14px) 100%, 0 100%)",
        }}
      >
        {Icon && <Icon className="size-5" />}
        <h3 className="text-lg font-black">{title}</h3>
      </div>
      <span className="flex items-center px-4 text-sm font-bold text-blue-100">
        {unit} {round} من {total}
      </span>
      <div className="ms-auto flex items-center px-4 text-sm">{aside}</div>
    </div>
  );
}

function Secret({
  title = "خاص بالمقدّم",
  shown,
  children,
}: {
  title?: string;
  shown?: boolean;
  children: ReactNode;
}) {
  return (
    <Card
      title={title}
      aside={
        shown !== undefined && (
          <span className="text-xs text-neutral-400">
            {shown ? "ظاهر على الشاشة" : "مخفي عن الشاشة"}
          </span>
        )
      }
    >
      {children}
    </Card>
  );
}

function Countdown({
  timer,
  offset,
  onOp,
  label,
}: {
  timer: Timer;
  offset: number;
  onOp?: (op: "start" | "pause" | "reset") => void;
  label?: string;
}) {
  const now = useNow(timer.startedAt !== null, offset);
  const left = secondsLeft(timer, now);
  const running = isRunning(timer, now);
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-black/30 px-4 py-3">
      {label && <span className="text-sm text-neutral-400">{label}</span>}
      <span
        className={`text-4xl font-black tabular-nums ${left <= 5 && running ? "text-rose-400" : left === 0 ? "text-neutral-500" : "text-white"}`}
      >
        {fmtTime(left)}
      </span>
      {left === 0 && (
        <span className="text-sm font-bold text-rose-400">انتهى الوقت</span>
      )}
      {onOp && (
        <div className="ms-auto flex gap-2">
          {running ? (
            <Btn onClick={() => onOp("pause")}>
              <Pause className="size-4" />
            </Btn>
          ) : (
            <Btn onClick={() => onOp("start")} disabled={left === 0}>
              <Play className="size-4" />
            </Btn>
          )}
          <Btn onClick={() => onOp("reset")}>
            <RotateCcw className="size-4" />
          </Btn>
        </div>
      )}
    </div>
  );
}

/** Draws a random item from a category's bank, one not played yet this match when there is one. */
function BankDraw({
  view,
  subId,
  used,
  what,
  has,
  onPick,
  valid,
}: {
  view: HostView;
  subId: SubId;
  used: string[];
  what: string;
  has: boolean;
  onPick: (q: Question) => void;
  valid?: (q: Question) => boolean;
}) {
  const level = view.games.football.level;
  const pool = view.content.filter(
    (q) =>
      q.game === "football" &&
      q.sub === subId &&
      fitsLevel(q, level) &&
      (!valid || valid(q)),
  );
  const fresh = pool.filter((q) => !used.includes(q.id));
  if (!pool.length)
    return (
      <p className="rounded-xl border border-dashed border-white/15 p-4 text-center text-sm text-neutral-400">
        {level && !MIXED_LEVEL_SUBS.includes(subId)
          ? `ما فيه أسئلة «${LEVEL_NAMES[level]}» في بنك ${SUB_NAMES[subId]}.`
          : `بنك ${SUB_NAMES[subId]} فاضي.`}{" "}
        جهّز الأسئلة من تبويب «بنك الأسئلة».
      </p>
    );
  const draw = () => {
    // Not drawn this match, and of those the ones no match has played (or played longest ago).
    onPick(freshFirst(fresh.length ? fresh : pool)[0]);
  };
  return (
    <div className="flex flex-col gap-2">
      <Btn tone={has ? "ghost" : "primary"} className="w-full py-3 text-base" onClick={draw}>
        <Shuffle className="size-4" /> {has ? `${what} ثاني عشوائي` : `اسحب ${what} عشوائي`}
      </Btn>
      <p className="text-center text-xs text-neutral-500">
        {fresh.length ? (
          <>
            باقي <bdi>{fresh.length}</bdi> ما انلعبت من <bdi>{pool.length}</bdi>
          </>
        ) : (
          "انلعبت كلها، السحب يعيد منها"
        )}
      </p>
    </div>
  );
}

function ResultLine({
  view,
  team,
  text,
  points = 1,
}: {
  view: HostView;
  team: TeamIndex | null;
  text?: string;
  points?: number;
}) {
  return (
    <p
      className="text-xl font-bold"
      style={{ color: team === null ? "#a3a3a3" : view.teams[team].color }}
    >
      {text ??
        (team === null
          ? "ما أحد أخذ نقطة."
          : `+${points} لـ ${view.teams[team].name}`)}
    </p>
  );
}

function NextBtn({
  last,
  onClick,
  unit = "الجولة الجاية",
}: {
  last: boolean;
  onClick: () => void;
  unit?: string;
}) {
  return (
    <Btn
      tone="primary"
      className="mt-4 w-full py-3 text-base"
      onClick={onClick}
    >
      <SkipForward className="size-4" /> {last ? "إنهاء الفئة" : unit}
    </Btn>
  );
}

function TeamButtons({
  view,
  onPick,
  disabled,
  label,
}: {
  view: HostView;
  onPick: (t: TeamIndex) => void;
  disabled?: (t: TeamIndex) => boolean;
  label: (name: string) => string;
}) {
  return (
    <div className="flex gap-2">
      {TEAMS.map((t) => (
        <Btn
          key={t}
          tone={t === 0 ? "team0" : "team1"}
          className="flex-1 py-3"
          disabled={disabled?.(t)}
          onClick={() => onPick(t)}
        >
          {label(view.teams[t].name)}
        </Btn>
      ))}
    </div>
  );
}

function Briefing({ s, go }: { s: FootballState; go: Go }) {
  const id = s.current!;
  const b = s.subs.bank;
  const [sec, setSec] = useState(String(b.turnSec));
  const brief = subBrief(id, {
    total: subTotal(s.subs, id),
    bankMode: b.mode,
    bankSec: b.turnSec,
  });
  const Icon = SUB_THEME[id].icon;
  return (
    <div className="flex flex-col gap-4">
      <div
        className="flex flex-wrap items-stretch overflow-hidden rounded-lg"
        style={{ background: "#0b1a44" }}
      >
        <div
          className="flex items-center gap-2 py-2.5 ps-4 pe-7 text-white"
          style={{
            background: "linear-gradient(180deg, #2f6bff, #1a44c4)",
            clipPath: "polygon(0 0, 100% 0, calc(100% - 14px) 100%, 0 100%)",
          }}
        >
          <Icon className="size-5" />
          <h3 className="text-lg font-black">قوانين {SUB_NAMES[id]}</h3>
        </div>
        <span className="flex items-center gap-2 px-4 text-sm font-bold text-blue-100">
          <span className="relative flex size-2.5">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-red-500 opacity-75" />
            <span className="relative inline-flex size-2.5 rounded-full bg-red-500" />
          </span>
          معروضة على الشاشة الحين
        </span>
        <div className="ms-auto flex flex-wrap items-center gap-1.5 px-4 py-2">
          {brief.facts.map((f) => (
            <span
              key={f}
              className="rounded-md border border-[#2a4590] bg-[#071233] px-2 py-0.5 text-xs font-bold text-blue-100"
            >
              {f}
            </span>
          ))}
        </div>
      </div>

      {id === "bank" && (
        <Card title="إعداد البنك قبل البداية">
          <div className="flex flex-wrap items-center gap-2">
            <Btn
              tone={b.mode === "A" ? "primary" : "ghost"}
              onClick={() => go(sub("bank", { type: "configure", mode: "A" }))}
            >
              3 أدوار لكل فريق
            </Btn>
            <Btn
              tone={b.mode === "B" ? "primary" : "ghost"}
              onClick={() => go(sub("bank", { type: "configure", mode: "B" }))}
            >
              دورين لكل فريق
            </Btn>
            <span className="ms-auto flex items-center gap-2 text-sm text-blue-200/70">
              مدة الدور
              <input
                className={`${field} w-20 py-1.5`}
                type="number"
                min={10}
                max={600}
                value={sec}
                onChange={(e) => setSec(e.target.value)}
                onBlur={() =>
                  Number(sec) !== b.turnSec &&
                  go(sub("bank", { type: "configure", turnSec: Number(sec) }))
                }
              />
              ثانية
            </span>
          </div>
          <p className="mt-2 text-xs text-blue-200/60">
            أي تغيير هنا يتحدث في القوانين على الشاشة على طول.
          </p>
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-[1.4fr_1fr]">
        <ol className="flex flex-col gap-2">
          {brief.rules.map((r, i) => (
            <li
              key={i}
              className="flex items-center gap-3 rounded-lg bg-[#0d1f52] px-3 py-2.5 text-sm font-bold text-white"
              style={{ borderInlineStart: "4px solid #2f6bff" }}
            >
              <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-[#2f6bff] text-xs font-black">
                {i + 1}
              </span>
              {r}
            </li>
          ))}
        </ol>
        <div className="self-start overflow-hidden rounded-lg bg-[#0b1a44] ring-1 ring-[#1c2f66]">
          <p className="bg-gradient-to-b from-[#2f6bff] to-[#1a44c4] px-3 py-2 text-sm font-black text-white">
            النقاط
          </p>
          <ul>
            {brief.points.map((p, i) => {
              const [num, ...rest] = p.points.split(" ");
              return (
                <li
                  key={i}
                  className={`flex items-center justify-between gap-2 px-3 py-2 text-sm ${i ? "border-t border-[#1c2f66]" : ""}`}
                >
                  <span className="font-bold text-blue-50">{p.when}</span>
                  <span className="flex items-center gap-1.5">
                    {rest.length > 0 && (
                      <span className="text-xs text-blue-200">
                        {rest.join(" ")}
                      </span>
                    )}
                    <span
                      dir="ltr"
                      className="min-w-9 rounded bg-white px-1.5 text-center font-black text-[#0a1840]"
                    >
                      {num}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      <p className="flex items-center gap-2 rounded-lg border border-dashed border-[#2a4590] px-3 py-2 text-sm text-blue-200/80">
        <Mic className="size-4 shrink-0" /> اقرأ القوانين بصوت عالي، وجاوب على
        أي سؤال قبل البداية.
      </p>

      <Btn
        tone="primary"
        className="w-full py-4 text-lg"
        onClick={() => go({ type: "rules", show: false })}
      >
        <Play className="size-5" /> الكل فاهم، ابدأ الفقرة
      </Btn>
    </div>
  );
}

// ---------------- subcategories ----------------

function SubPanel(c: Ctx) {
  switch (c.s.current) {
    case "habd":
      return <Habd {...c} />;
    case "acting":
      return <Acting {...c} />;
    case "password":
      return <Password {...c} />;
    case "auction":
      return <Auction {...c} />;
    case "commentator":
      return <Commentator {...c} />;
    case "bank":
      return <Bank {...c} />;
    case "who":
      return <Who {...c} />;
    case "career":
      return <Career {...c} />;
    default:
      return null;
  }
}

function Habd({ view, s, go }: Ctx) {
  const h = s.subs.habd;
  const [est, setEst] = useState<[string, string]>(["", ""]);
  const fmt = (n: number) => n.toLocaleString("en-US");
  const ready = !h.estimates.includes(null);
  const step = !h.questionShown ? 1 : !ready ? 2 : !h.estimatesShown ? 3 : 4;
  // A random bank question each round, one not played yet this match.
  const fresh = view.content.filter(
    (q) =>
      q.game === "football" &&
      q.sub === "habd" &&
      fitsLevel(q, s.level) &&
      Number.isFinite(Number(q.answer)) &&
      q.answer.trim() !== "" &&
      !(h.used ?? []).includes(q.id),
  );
  const nextQ = fresh.length ? fresh[0] : null;
  const pull = () => {
    if (!fresh.length) return;
    const nextQ = freshFirst(fresh)[0];
    go(sub("habd", { type: "load", question: { id: nextQ.id, text: nextQ.text, answer: Number(nextQ.answer), notes: nextQ.notes } }));
    go(sub("habd", { type: "show-question" }));
  };
  const send = (t: TeamIndex) => {
    const v = Number(est[t].replace(/,/g, ""));
    if (est[t].trim() === "" || !Number.isFinite(v)) return;
    go(sub("habd", { type: "estimate", team: t, value: v }));
    setEst(t === 0 ? ["", est[1]] : [est[0], ""]);
  };
  return (
    <>
      <RoundHead title="الهبد" round={h.round} total={h.total} />
      {h.stage === "pick" && (
        <Card title="السؤال">
          {nextQ ? (
            <Btn tone="primary" className="w-full py-4 text-lg" onClick={pull}>
              <Eye className="size-5" /> اعرض سؤال الجولة {h.round}
            </Btn>
          ) : (
            <p className="rounded-xl border border-dashed border-white/15 p-4 text-center text-sm text-neutral-400">
              خلصت أسئلة الهبد في البنك. ضيف أسئلة من تبويب «بنك الأسئلة».
            </p>
          )}
        </Card>
      )}
      {h.question && (
        <Secret shown={h.questionShown}>
          <p className="text-xl leading-relaxed font-bold text-white">
            {h.question.text}
          </p>
          <div className="mt-3 flex items-stretch overflow-hidden rounded-lg">
            <span className="flex items-center bg-[#0a1840] px-3 text-sm font-bold text-blue-200">
              الجواب
            </span>
            <span
              className="flex-1 bg-[#2f6bff] px-4 py-2 text-2xl font-black text-white tabular-nums"
              dir="ltr"
            >
              {fmt(h.question.answer)}
            </span>
          </div>
          {h.question.notes && (
            <p className="mt-2 text-xs text-blue-200/60">{h.question.notes}</p>
          )}
        </Secret>
      )}
      {h.stage === "question" && (
        <Card title="خطوات الجولة">
          <ol className="mb-4 grid grid-cols-4 gap-1.5 text-center text-[11px] font-bold">
            {["اعرض السؤال", "سجّل التقديرات", "اعرض التقديرات", "اكشف الجواب"].map(
              (x, i) => (
                <li
                  key={x}
                  className={`rounded-md px-1 py-1.5 ${i + 1 < step ? "bg-[#2f6bff]/20 text-blue-100" : i + 1 === step ? "bg-[#2f6bff] text-white" : "bg-black/25 text-neutral-500"}`}
                >
                  {i + 1 < step ? <Check className="mx-auto size-3.5" /> : x}
                </li>
              ),
            )}
          </ol>
          {!h.questionShown && (
            <Btn
              tone="primary"
              className="mb-4 w-full py-3"
              onClick={() => go(sub("habd", { type: "show-question" }))}
            >
              <Eye className="size-4" /> اعرض السؤال على الشاشة
            </Btn>
          )}
          <div className="grid grid-cols-2 gap-3">
            {TEAMS.map((t) => {
              const color = view.teams[t].color;
              const v = h.estimates[t];
              return (
                <form
                  key={t}
                  className="flex flex-col gap-2 overflow-hidden rounded-xl bg-black/25 pb-3"
                  style={{ borderTop: `4px solid ${color}` }}
                  onSubmit={(e) => (e.preventDefault(), send(t))}
                >
                  <span className="flex items-center gap-2 px-3 pt-2 text-sm font-black">
                    <TeamDot team={view.teams[t]} /> {view.teams[t].name}
                  </span>
                  <div className="mx-3 flex h-12 items-center justify-center rounded-lg bg-black/30">
                    {v === null ? (
                      <span className="text-sm text-neutral-500">ما سجّل</span>
                    ) : (
                      <span
                        className="text-2xl font-black text-white tabular-nums"
                        dir="ltr"
                      >
                        {fmt(v)}
                      </span>
                    )}
                  </div>
                  <div className="flex gap-2 px-3">
                    <input
                      className={`${field} min-w-0 flex-1 text-center`}
                      inputMode="decimal"
                      dir="ltr"
                      placeholder={v === null ? "التقدير" : "تعديل"}
                      value={est[t]}
                      onChange={(e) =>
                        setEst(
                          t === 0
                            ? [e.target.value, est[1]]
                            : [est[0], e.target.value],
                        )
                      }
                    />
                    <Btn type="submit" disabled={est[t].trim() === ""}>
                      سجّل
                    </Btn>
                  </div>
                </form>
              );
            })}
          </div>
          <div className="mt-4 flex gap-2">
            <Btn
              className="flex-1"
              disabled={!ready || h.estimatesShown}
              onClick={() => go(sub("habd", { type: "show-estimates" }))}
            >
              <Eye className="size-4" />{" "}
              {h.estimatesShown ? "التقديرات ظاهرة" : "اعرض التقديرات"}
            </Btn>
            <Btn
              tone="primary"
              className="flex-1"
              disabled={!ready}
              onClick={() => go(sub("habd", { type: "reveal-answer" }))}
            >
              اكشف الجواب واحسب
            </Btn>
          </div>
        </Card>
      )}
      {h.stage === "revealed" && h.result && h.question && (
        <Card title="النتيجة">
          <div className="grid grid-cols-2 gap-3">
            {TEAMS.map((t) => {
              const v = h.estimates[t]!;
              const pts = h.result![t];
              const color = view.teams[t].color;
              return (
                <div
                  key={t}
                  className={`flex flex-col items-center gap-1 rounded-xl bg-black/25 px-3 py-3 ${pts ? "" : "opacity-50"}`}
                  style={{ borderTop: `4px solid ${color}` }}
                >
                  <span className="text-sm font-black" style={{ color }}>
                    {view.teams[t].name}
                  </span>
                  <span
                    className="text-2xl font-black text-white tabular-nums"
                    dir="ltr"
                  >
                    {fmt(v)}
                  </span>
                  <span className="text-xs text-blue-200/70">
                    الفرق{" "}
                    <span dir="ltr" className="tabular-nums">
                      {fmt(Math.abs(v - h.question!.answer))}
                    </span>
                  </span>
                  <span
                    className={`mt-1 rounded-md px-2 py-0.5 text-sm font-black ${pts === 2 ? "bg-amber-400 text-black" : pts === 1 ? "bg-white text-[#0a1840]" : "bg-black/30 text-neutral-400"}`}
                  >
                    {pts ? (<>{pts === 2 ? "بالضبط!" : "الأقرب"} <bdi dir="ltr">+{pts}</bdi></>) : "0"}
                  </span>
                </div>
              );
            })}
          </div>
          <NextBtn
            last={h.round >= h.total}
            onClick={() => {
              go(sub("habd", { type: "next-round" }));
              // The next round's question goes straight to the TV.
              if (h.round < h.total) pull();
            }}
          />
        </Card>
      )}
    </>
  );
}

function Acting({ view, s, go, offset }: Ctx) {
  const a = s.subs.acting;
  const team = actingTeam(a.turn);
  const bank = view.content.filter(
    (q) => q.game === "football" && q.sub === "acting" && fitsLevel(q, s.level),
  );
  const fill = () => {
    // Ten names no match has played yet (or played longest ago), in a random order, so the numbers don't give anything away.
    const pick = freshFirst(bank)
      .slice(0, 10)
      .map((q) => q.answer || q.text)
      .sort(() => Math.random() - 0.5);
    go(
      sub("acting", {
        type: "set-list",
        names: Array.from({ length: 10 }, (_, i) => pick[i] ?? ""),
      }),
    );
  };
  return (
    <>
      <RoundHead
        title={SUB_NAMES.acting}
        round={a.turn}
        total={a.total}
        unit="الدور"
        aside={
          <span className="font-bold" style={{ color: view.teams[team].color }}>
            يمثّل: {view.teams[team].name}
          </span>
        }
      />
      <Card title="قائمة اللاعبين (1 إلى 10)">
        {a.list.length ? (
          <p className="text-sm text-neutral-400">
            {a.list.length} أسماء من البنك · انلعب {a.used.length}. الأسماء
            مخفية هنا عشان ما يشوفها أحد.
          </p>
        ) : bank.length ? (
          <Btn tone="primary" className="w-full py-3" onClick={fill}>
            خذ {Math.min(10, bank.length)} أسماء من البنك (عشوائي)
          </Btn>
        ) : (
          <p className="rounded-xl border border-dashed border-white/15 p-4 text-center text-sm text-neutral-400">
            بنك {SUB_NAMES.acting} فاضي. أضف أسماء اللاعبين من تبويب «بنك
            الأسئلة».
          </p>
        )}
      </Card>
      {(a.stage === "pick" || a.stage === "ready") && a.list.length > 0 && (
        <Card
          title={
            a.current ? "تبي تغيّر الرقم؟" : `${view.teams[team].name} يختار رقم`
          }
        >
          <p className="mb-3 text-xs text-blue-200/60">
            الأرقام ظاهرة على الشاشة. لما يختارون رقم، اضغط عليه هنا.
          </p>
          <div className="grid grid-cols-5 gap-2">
            {a.list.map(({ num }) => {
              const used = a.used.includes(num);
              const on = a.current?.num === num;
              return (
                <button
                  key={num}
                  type="button"
                  disabled={used}
                  onClick={() => go(sub("acting", { type: "pick", num }))}
                  className={`flex h-14 items-center justify-center rounded-lg text-2xl font-black transition ${on ? "bg-[#2f6bff] text-white shadow-[0_0_24px_rgb(47_107_255/0.6)]" : used ? "bg-black/30 text-neutral-600 line-through" : "border border-[#2a4590] bg-[#0d1f52] text-white hover:bg-[#13296b]"}`}
                >
                  {used ? <Check className="size-5" /> : num}
                </button>
              );
            })}
          </div>
        </Card>
      )}
      {a.current && (
        <Secret
          title={`رقم ${a.current.num} (يشوفه الممثل بس)`}
          shown={a.revealed}
        >
          <RevealOnHold text={a.current.name} />
          {a.stage === "ready" && (
            <Btn
              tone="primary"
              className="mt-3 w-full py-3"
              onClick={() => go(sub("acting", { type: "start" }))}
            >
              <Play className="size-4" /> ابدأ الوقت (60 ثانية)
            </Btn>
          )}
        </Secret>
      )}
      {(a.stage === "acting" || a.stage === "steal") && (
        <Card
          title={
            a.stage === "acting"
              ? `${view.teams[team].name} يحاول`
              : `فرصة ${view.teams[team === 0 ? 1 : 0].name} (10 ثواني)`
          }
        >
          <Countdown
            timer={a.timer}
            offset={offset}
            onOp={(op) => go(sub("acting", { type: "timer", op }))}
          />
          <div className="mt-3 flex gap-2">
            {a.stage === "acting" ? (
              <>
                <Btn
                  tone="good"
                  className="flex-1 py-4 text-lg"
                  onClick={() => go(sub("acting", { type: "correct" }))}
                >
                  <Check className="size-5" /> عرفوه
                </Btn>
                <Btn
                  tone="bad"
                  className="flex-1 py-4 text-lg"
                  onClick={() => go(sub("acting", { type: "fail" }))}
                >
                  <X className="size-5" /> ما عرفوه
                </Btn>
              </>
            ) : (
              <>
                <Btn
                  tone="good"
                  className="flex-1 py-4 text-lg"
                  onClick={() =>
                    go(sub("acting", { type: "steal", correct: true }))
                  }
                >
                  <Check className="size-5" /> الخصم عرفه
                </Btn>
                <Btn
                  tone="bad"
                  className="flex-1 py-4 text-lg"
                  onClick={() =>
                    go(sub("acting", { type: "steal", correct: false }))
                  }
                >
                  <X className="size-5" /> ولا أحد
                </Btn>
              </>
            )}
          </div>
        </Card>
      )}
      {a.stage === "over" && (
        <Card title="نهاية الدور">
          <ResultLine view={view} team={a.result} />
          <NextBtn
            last={a.turn >= a.total}
            unit="الدور الجاي"
            onClick={() => go(sub("acting", { type: "next-turn" }))}
          />
        </Card>
      )}
    </>
  );
}

/** The secret stays blurred until pressed, so people behind the host can't read it. */
function RevealOnHold({ text }: { text: string }) {
  const [show, setShow] = useState(false);
  return (
    <button
      type="button"
      onPointerDown={() => setShow(true)}
      onPointerUp={() => setShow(false)}
      onPointerLeave={() => setShow(false)}
      className="w-full rounded-xl bg-black/40 px-4 py-4 text-center select-none"
    >
      <span
        className={`text-3xl font-black text-white transition ${show ? "" : "blur-md"}`}
      >
        {text}
      </span>
      <span className="mt-1 block text-xs text-neutral-500">
        اضغط مطولًا عشان تشوف
      </span>
    </button>
  );
}

function Password({ view, s, go, offset }: Ctx) {
  const p = s.subs.password;
  return (
    <>
      <RoundHead
        title="كلمة السر"
        round={p.round}
        total={p.total}
        aside={
          p.stage === "playing" && (
            <span
              className="font-bold"
              style={{ color: view.teams[p.turnTeam].color }}
            >
              الدور: {view.teams[p.turnTeam].name} (المحاولة {p.turns})
            </span>
          )
        }
      />
      {(p.stage === "pick" || p.stage === "ready") && (
        <Card title="اللاعب">
          <BankDraw
            view={view}
            subId="password"
            used={s.drawn ?? []}
            what="لاعب"
            has={!!p.secret}
            onPick={(q) =>
              go(
                sub("password", {
                  type: "load",
                  secret: {
                    id: q.id,
                    name: q.answer || q.text,
                    image: q.media ?? null,
                  },
                }),
              )
            }
          />
        </Card>
      )}
      {p.secret && (
        <Secret shown={p.shown}>
          <div className="flex items-center gap-4">
            {p.secret.image && (
              <img
                src={`/challenge-media/${p.secret.image}`}
                alt=""
                className="size-24 rounded-xl object-cover"
              />
            )}
            <p className="text-2xl font-black text-white">{p.secret.name}</p>
          </div>
          <Btn
            className="mt-3"
            onClick={() =>
              go(sub("password", { type: "show", shown: !p.shown }))
            }
          >
            {p.shown ? (
              <EyeOff className="size-4" />
            ) : (
              <Eye className="size-4" />
            )}{" "}
            {p.shown ? "أخفِ عن الشاشة" : "اعرض على الشاشة"}
          </Btn>
        </Secret>
      )}
      {p.stage === "ready" && (
        <Card title="مين يبدأ؟">
          <TeamButtons
            view={view}
            label={(n) => `يبدأ ${n}`}
            onPick={(t) => go(sub("password", { type: "start", team: t }))}
          />
        </Card>
      )}
      {p.stage === "playing" && (
        <Card title="كلمة واحدة لكل دور">
          <Countdown
            timer={p.timer}
            offset={offset}
            onOp={(op) => go(sub("password", { type: "timer", op }))}
          />
          <div className="mt-3 flex gap-2">
            <Btn
              tone="good"
              className="flex-1 py-4 text-lg"
              onClick={() => go(sub("password", { type: "correct" }))}
            >
              <Check className="size-5" /> عرفوه
            </Btn>
            <Btn
              className="flex-1 py-4 text-lg"
              onClick={() => go(sub("password", { type: "next-turn" }))}
            >
              الدور للفريق الثاني
            </Btn>
          </div>
          <ConfirmBtn
            className="mt-2 w-full"
            ask="إنهاء الجولة بدون نقاط؟"
            onConfirm={() => go(sub("password", { type: "end" }))}
          >
            إنهاء بدون نقاط
          </ConfirmBtn>
        </Card>
      )}
      {p.stage === "over" && (
        <Card title="نهاية الجولة">
          <ResultLine view={view} team={p.result} />
          <NextBtn
            last={p.round >= p.total}
            onClick={() => go(sub("password", { type: "next-round" }))}
          />
        </Card>
      )}
    </>
  );
}

function Auction({ view, s, go, offset }: Ctx) {
  const a = s.subs.auction;
  // The picker resets each round; until touched it follows the saved winner.
  const [pick, setPick] = useState<{
    round: number;
    team: TeamIndex | null;
    bid: string | null;
  }>({ round: a.round, team: null, bid: null });
  const mine =
    pick.round === a.round ? pick : { round: a.round, team: null, bid: null };
  const team = mine.team;
  const bidText = mine.bid ?? (a.winner ? String(a.winner.bid) : "");
  const bid = Number(bidText);
  const bidOk = Number.isInteger(bid) && bid >= 1 && bid <= 99;
  const setTeam = (t: TeamIndex) => setPick({ ...mine, team: t });
  const typeBid = (v: string) =>
    setPick({
      ...mine,
      bid: v
        .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
        .replace(/\D/g, "")
        .slice(0, 2),
    });
  const stepBid = (by: number) =>
    setPick({
      ...mine,
      bid: String(Math.min(99, Math.max(1, (bidOk ? bid : 0) + by))),
    });
  const picking = a.stage === "bidding" || a.stage === "won";
  const chosen = team ?? a.winner?.team ?? null;
  const changed = !a.winner || a.winner.team !== chosen || a.winner.bid !== bid;
  const confirm = () =>
    chosen !== null &&
    bidOk &&
    changed &&
    go(sub("auction", { type: "set-winner", team: chosen, bid }));
  return (
    <>
      <RoundHead title="المزاد" round={a.round} total={a.total} />
      {(a.stage === "pick" || a.stage === "bidding") && (
        <Card title="السؤال">
          <BankDraw
            view={view}
            subId="auction"
            used={s.drawn ?? []}
            what="سؤال"
            has={!!a.question}
            onPick={(q) =>
              go(
                sub("auction", {
                  type: "load",
                  question: { id: q.id, text: q.text, notes: q.notes },
                }),
              )
            }
          />
        </Card>
      )}
      {a.question && (
        <Secret shown={a.questionShown}>
          <p className="text-2xl leading-relaxed font-bold text-white">
            {a.question.text}
          </p>
          {a.stage === "bidding" && (
            <p className="mt-2 text-sm text-blue-200/70">
              خلّ لاعب من كل فريق يجي يشوف السؤال هنا ويتزايدون.
            </p>
          )}
        </Secret>
      )}
      {picking && (
        <Card title="مين فاز بالمزاد؟">
          <div className="flex gap-2">
            {TEAMS.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTeam(t)}
                className={`flex-1 rounded-xl border-2 py-3 text-lg font-black transition ${chosen === t ? "text-[#0a1840]" : "border-white/10 bg-white/5 text-white/70 hover:bg-white/10"}`}
                style={
                  chosen === t
                    ? {
                        background: view.teams[t].color,
                        borderColor: view.teams[t].color,
                      }
                    : undefined
                }
              >
                {view.teams[t].name}
              </button>
            ))}
          </div>
          <div className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-white/5 p-2">
            <span className="ps-2 text-sm text-blue-100/80">العدد</span>
            <div className="flex items-center gap-2">
              <Btn onClick={() => stepBid(-1)} aria-label="أقل">
                <Minus className="size-4" />
              </Btn>
              <input
                dir="ltr"
                inputMode="numeric"
                placeholder="؟"
                aria-label="العدد"
                value={bidText}
                onChange={(e) => typeBid(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && confirm()}
                className="w-20 rounded-lg border border-white/15 bg-[#0a1840] py-1 text-center text-3xl font-black text-white tabular-nums outline-none focus:border-[#2f6bff]"
              />
              <Btn onClick={() => stepBid(1)} aria-label="أكثر">
                <Plus className="size-4" />
              </Btn>
            </div>
          </div>
          <Btn
            tone="primary"
            className="mt-3 w-full py-3"
            disabled={chosen === null || !bidOk || !changed}
            onClick={confirm}
          >
            <Check className="size-4" /> {a.winner ? "عدّل" : "ثبّت"}
            {chosen !== null && bidOk
              ? `: ${view.teams[chosen].name} لازم يجيب ${bid}`
              : ""}
          </Btn>
        </Card>
      )}
      {a.winner && (a.stage === "won" || a.stage === "answering") && (
        <Card
          title={`${view.teams[a.winner.team].name} لازم يجيب ${a.winner.bid}`}
        >
          <div className="grid grid-cols-2 gap-2">
            <Btn
              className="py-3"
              disabled={a.questionShown}
              onClick={() => go(sub("auction", { type: "show-question" }))}
            >
              {a.questionShown ? (
                <>
                  <Check className="size-4" /> السؤال على الشاشة
                </>
              ) : (
                <>
                  <Eye className="size-4" /> اظهر السؤال
                </>
              )}
            </Btn>
            {a.stage === "won" ? (
              <Btn
                tone="primary"
                className="py-3"
                onClick={() => go(sub("auction", { type: "start-answering" }))}
              >
                <Play className="size-4" /> ابدأ العداد (30 ثانية)
              </Btn>
            ) : (
              <Countdown
                timer={a.timer}
                offset={offset}
                onOp={(op) => go(sub("auction", { type: "timer", op }))}
              />
            )}
          </div>
          <p className="mt-4 mb-2 text-sm text-blue-100/80">حققوا العدد؟</p>
          <div className="grid grid-cols-2 gap-2">
            <Btn
              tone="good"
              className="py-3"
              onClick={() => go(sub("auction", { type: "judge", made: true }))}
            >
              <Check className="size-4" /> حققوا
            </Btn>
            <Btn
              tone="bad"
              className="py-3"
              onClick={() => go(sub("auction", { type: "judge", made: false }))}
            >
              <X className="size-4" /> ما حققوا
            </Btn>
          </div>
        </Card>
      )}
      {a.stage === "over" && (
        <Card title="نهاية الجولة">
          <ResultLine view={view} team={a.result} />
          <NextBtn
            last={a.round >= a.total}
            onClick={() => go(sub("auction", { type: "next-round" }))}
          />
        </Card>
      )}
    </>
  );
}

function Commentator({ view, s, go }: Ctx) {
  const c = s.subs.commentator;
  return (
    <>
      <RoundHead title="صوت معلق" round={c.round} total={c.total} />
      {c.stage !== "over" && !c.playback.playing && (
        <Card title="المقطع">
          <BankDraw
            view={view}
            subId="commentator"
            used={s.drawn ?? []}
            what="مقطع"
            has={!!c.clip}
            valid={(q) => !!q.media}
            onPick={(q) =>
              q.media &&
              go(
                sub("commentator", {
                  type: "load",
                  clip: {
                    id: q.id,
                    media: q.media,
                    answer: q.answer || q.text,
                    notes: q.notes,
                  },
                }),
              )
            }
          />
        </Card>
      )}
      {c.clip && (
        <Secret shown={c.answerShown}>
          <p className="text-lg text-emerald-300">الجواب: {c.clip.answer}</p>
          <p className="mt-1 text-xs text-neutral-500">
            الصوت يشتغل من شاشة العرض.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {c.playback.playing ? (
              <Btn onClick={() => go(sub("commentator", { type: "pause" }))}>
                <Pause className="size-4" /> إيقاف
              </Btn>
            ) : (
              <Btn
                tone="primary"
                onClick={() => go(sub("commentator", { type: "play" }))}
              >
                <Play className="size-4" /> تشغيل
              </Btn>
            )}
            <Btn onClick={() => go(sub("commentator", { type: "replay" }))}>
              <RotateCcw className="size-4" /> من البداية
            </Btn>
            {!c.answerShown && (
              <Btn
                onClick={() =>
                  go(sub("commentator", { type: "reveal-answer" }))
                }
              >
                <Eye className="size-4" /> اكشف الجواب
              </Btn>
            )}
          </div>
        </Secret>
      )}
      {c.stage === "ready" && (
        <Card title="مين عرف؟">
          <TeamButtons
            view={view}
            label={(n) => `${n} عرف`}
            onPick={(t) => go(sub("commentator", { type: "award", team: t }))}
          />
          <Btn
            className="mt-2 w-full"
            onClick={() =>
              go(sub("commentator", { type: "award", team: null }))
            }
          >
            ولا أحد
          </Btn>
        </Card>
      )}
      {c.stage === "over" && (
        <Card title="نهاية الجولة">
          <ResultLine view={view} team={c.result} />
          {!c.answerShown && (
            <Btn
              className="mt-3"
              onClick={() => go(sub("commentator", { type: "reveal-answer" }))}
            >
              <Eye className="size-4" /> اكشف الجواب
            </Btn>
          )}
          <NextBtn
            last={c.round >= c.total}
            onClick={() => go(sub("commentator", { type: "next-round" }))}
          />
        </Card>
      )}
    </>
  );
}

/** A fixed pseudo-random number for an id, to shuffle a list the same way every render. */
function mix(id: string) {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return h >>> 0;
}

function Bank({ view, s, go, offset }: Ctx) {
  const b = s.subs.bank;
  const team = bankTeam(b.turnIndex);
  const total = bankTurns(b.mode);
  const player = view.players.find(
    (p) => p.id === s.lineup[team][b.playerIdx],
  )?.name;
  const [sec, setSec] = useState(String(b.turnSec));
  const untouched =
    b.turnIndex === 0 && b.stage === "ready" && !b.banks[0] && !b.banks[1];
  const now = useNow(b.timer.startedAt !== null, offset);
  const timeUp = b.stage === "running" && secondsLeft(b.timer, now) === 0;
  const outOfQs = b.stage === "running" && (b.asked ?? 0) >= BANK_QUESTIONS;
  const unused = view.content.filter(
    (q) =>
      q.game === "football" && q.sub === "bank" && !b.usedIds.includes(q.id),
  );
  // A shuffled order that stays put between screens, so "the next question" doesn't change under the host.
  // Ones no match has played come first, then the ones played longest ago.
  unused.sort((x, y) => (x.playedAt ?? 0) - (y.playedAt ?? 0) || mix(x.id) - mix(y.id));
  const nextQ = unused[0]
    ? { id: unused[0].id, text: unused[0].text, answer: unused[0].answer }
    : undefined;
  const afterQ = unused[1];

  return (
    <>
      <RoundHead
        title="بنك"
        round={b.turnIndex + 1}
        total={total}
        unit="الدور"
        aside={
          <span className="font-bold" style={{ color: view.teams[team].color }}>
            {view.teams[team].name}
          </span>
        }
      />
      <div className="grid grid-cols-2 gap-3">
        {TEAMS.map((t) => (
          <div
            key={t}
            className="rounded-xl border border-white/10 bg-black/30 p-3 text-center"
          >
            <p className="text-sm" style={{ color: view.teams[t].color }}>
              بنك {view.teams[t].name}
            </p>
            <p className="text-3xl font-black text-white tabular-nums">
              {b.banks[t]}
            </p>
          </div>
        ))}
      </div>
      <p className="text-xs text-neutral-500">
        رصيد البنك يحدد الفائز بالبنك فقط. الفائز ياخذ 3 نقاط في <bdi dir="ltr">90+</bdi>،
        والتعادل 3 لكل فريق.
      </p>
      {untouched && (
        <Card title="إعداد البنك">
          <div className="flex flex-wrap items-center gap-2">
            <Btn
              tone={b.mode === "A" ? "primary" : "ghost"}
              onClick={() => go(sub("bank", { type: "configure", mode: "A" }))}
            >
              A: ٣ أدوار لكل فريق
            </Btn>
            <Btn
              tone={b.mode === "B" ? "primary" : "ghost"}
              onClick={() => go(sub("bank", { type: "configure", mode: "B" }))}
            >
              B: دوران لكل فريق
            </Btn>
            <span className="ms-auto flex items-center gap-2 text-sm text-neutral-400">
              مدة الدور
              <input
                className={`${field} w-20 py-1.5`}
                type="number"
                min={10}
                max={600}
                value={sec}
                onChange={(e) => setSec(e.target.value)}
                onBlur={() =>
                  Number(sec) !== b.turnSec &&
                  go(sub("bank", { type: "configure", turnSec: Number(sec) }))
                }
              />
              ث
            </span>
          </div>
        </Card>
      )}
      {b.stage === "ready" && (
        <Btn
          tone="primary"
          className="py-4 text-lg"
          onClick={() => go(sub("bank", { type: "start-turn", next: nextQ }))}
        >
          <Play className="size-5" /> ابدأ دور {view.teams[team].name} (
          {BANK_QUESTIONS} سؤال أو {b.turnSec} ثانية)
        </Btn>
      )}
      {b.stage === "running" && (
        <Card title={`يجاوب: ${player ?? "—"}`}>
          <Countdown timer={b.timer} offset={offset} />
          <p
            className={`mt-2 text-center text-sm font-bold ${outOfQs ? "text-amber-300" : "text-blue-200"}`}
          >
            {outOfQs
              ? `خلصت الأسئلة الـ${BANK_QUESTIONS}: يقدرون يحفظون، بعدها أنهِ الدور`
              : `السؤال ${(b.asked ?? 0) + 1} من ${BANK_QUESTIONS}`}
          </p>
          <div className="my-4 rounded-2xl bg-[#2f6bff]/10 p-4 text-center">
            <p className="text-sm text-blue-200">رصيد الجولة</p>
            <p className="text-6xl font-black text-white tabular-nums">
              {b.balance}
            </p>
            <p className="text-xs text-neutral-400">
              الصح الجاي يخليه {b.balance === 0 ? 1 : b.balance * 2}
            </p>
          </div>
          <div className="mb-3 rounded-2xl border border-[#2f6bff]/40 bg-[#0a1840] p-5">
            <div className="mb-1 flex items-center justify-between text-xs font-bold text-blue-300">
              <span>السؤال {Math.min((b.asked ?? 0) + 1, BANK_QUESTIONS)}</span>
              <span className="text-neutral-400">
                {unused.length} باقي في البنك
              </span>
            </div>
            {b.question ? (
              <>
                <p className="text-2xl leading-relaxed font-black text-white">
                  {b.question.text}
                </p>
                <p className="mt-3 rounded-xl bg-emerald-400/10 px-4 py-2 text-xl font-black text-emerald-300">
                  الجواب: {b.question.answer || "—"}
                </p>
                {afterQ && !outOfQs && (
                  <p className="mt-3 truncate text-xs text-neutral-400">
                    الجاي: {afterQ.text}
                  </p>
                )}
              </>
            ) : outOfQs ? (
              <p className="py-4 text-center text-lg font-bold text-amber-300">
                خلصت أسئلة الدور
              </p>
            ) : nextQ ? (
              <Btn
                className="my-2 w-full py-3"
                disabled={timeUp}
                onClick={() =>
                  go(sub("bank", { type: "ask", question: nextQ }))
                }
              >
                اعرض السؤال الجاي
              </Btn>
            ) : (
              <>
                <p className="text-2xl leading-relaxed font-black text-white/25">
                  —
                </p>
                <p className="mt-3 rounded-xl bg-white/5 px-4 py-2 text-sm text-neutral-400">
                  ما فيه أسئلة بنك. جهّزها من «بنك الأسئلة» وتطلع هنا مع أجوبتها.
                </p>
              </>
            )}
          </div>
          <div className="grid grid-cols-3 gap-2">
            <Btn
              tone="good"
              className="py-4 text-lg"
              disabled={timeUp || outOfQs}
              onClick={() => go(sub("bank", { type: "correct", next: nextQ }))}
            >
              <Check className="size-5" /> صح
            </Btn>
            <Btn
              tone="bad"
              className="py-4 text-lg"
              disabled={timeUp || outOfQs}
              onClick={() => go(sub("bank", { type: "wrong", next: nextQ }))}
            >
              <X className="size-5" /> خطأ
            </Btn>
            <Btn
              tone="primary"
              className="py-4 text-lg"
              disabled={timeUp || b.balance === 0}
              onClick={() => go(sub("bank", { type: "bank" }))}
            >
              <Landmark className="size-5" /> بنك
            </Btn>
          </div>
          <Btn
            className="mt-3 w-full"
            tone={timeUp || outOfQs ? "primary" : "ghost"}
            onClick={() => go(sub("bank", { type: "end-turn" }))}
          >
            {timeUp ? "انتهى الوقت: أنهِ الدور" : "إنهاء الدور"}
          </Btn>
        </Card>
      )}
      {b.stage === "over" && (
        <Card title="نهاية الدور">
          <p className="text-lg text-white">
            بنك {view.teams[team].name}: <b>{b.banks[team]}</b>
          </p>
          <NextBtn
            last={b.turnIndex + 1 >= total}
            unit="الدور الجاي"
            onClick={() => go(sub("bank", { type: "next-turn" }))}
          />
        </Card>
      )}
    </>
  );
}

function Who({ view, s, go, offset }: Ctx) {
  const w = s.subs.who;
  const now = useNow(
    w.lockUntil.some((u) => u !== null && u > Date.now() + offset),
    offset,
    500,
  );
  const locked = (t: TeamIndex) =>
    w.pendingLock[t] || (w.lockUntil[t] !== null && w.lockUntil[t]! > now);
  return (
    <>
      <RoundHead
        title="من اللاعب؟"
        round={w.round}
        total={w.total}
        aside={
          w.stage === "playing" && (
            <span className="font-bold text-blue-200">
              التلميح {w.revealed} = {whoPoints(w.revealed)} نقاط
            </span>
          )
        }
      />
      {(w.stage === "pick" || w.stage === "ready") && (
        <Card title="اللاعب">
          <BankDraw
            view={view}
            subId="who"
            used={s.drawn ?? []}
            what="لاعب"
            has={!!w.item}
            valid={(q) => (q.items?.length ?? 0) >= 5}
            onPick={(q) =>
              go(
                sub("who", {
                  type: "load",
                  item: {
                    id: q.id,
                    clues: q.items ?? [],
                    answer: q.answer || q.text,
                    notes: q.notes,
                  },
                }),
              )
            }
          />
        </Card>
      )}
      {w.item && (
        <Secret shown={w.answerShown}>
          <p className="text-2xl font-black text-white">{w.item.answer}</p>
          <ol className="mt-2 flex flex-col gap-1 text-sm">
            {w.item.clues.map((c, i) => (
              <li
                key={i}
                className={i < w.revealed ? "text-white" : "text-neutral-500"}
              >
                {i + 1}. {c}{" "}
                {i < w.revealed && (
                  <span className="text-emerald-400">(ظاهر)</span>
                )}
              </li>
            ))}
          </ol>
          {w.stage === "ready" && (
            <Btn
              tone="primary"
              className="mt-3 w-full py-3"
              onClick={() => go(sub("who", { type: "start" }))}
            >
              <Eye className="size-4" /> اكشف التلميح الأول
            </Btn>
          )}
        </Secret>
      )}
      {w.stage === "playing" && (
        <Card title="التخمين">
          <div className="grid grid-cols-2 gap-3">
            {TEAMS.map((t) => (
              <div key={t} className="flex flex-col gap-2">
                <span className="flex items-center gap-2 text-sm font-bold">
                  <TeamDot team={view.teams[t]} /> {view.teams[t].name}
                </span>
                {locked(t) ? (
                  <p className="rounded-xl bg-rose-500/15 px-3 py-3 text-center text-sm font-bold text-rose-300">
                    {w.pendingLock[t]
                      ? "جاوب غلط: ممنوع بعد التلميح الجاي"
                      : `ممنوع ${Math.ceil((w.lockUntil[t]! - now) / 1000)} ث`}
                  </p>
                ) : (
                  <div className="flex gap-2">
                    <Btn
                      tone="good"
                      className="flex-1"
                      onClick={() =>
                        go(
                          sub("who", { type: "guess", team: t, correct: true }),
                        )
                      }
                    >
                      <Check className="size-4" /> صح
                    </Btn>
                    <Btn
                      tone="bad"
                      className="flex-1"
                      onClick={() =>
                        go(
                          sub("who", {
                            type: "guess",
                            team: t,
                            correct: false,
                          }),
                        )
                      }
                    >
                      <X className="size-4" /> غلط
                    </Btn>
                  </div>
                )}
              </div>
            ))}
          </div>
          <div className="mt-4 flex gap-2">
            <Btn
              tone="primary"
              className="flex-1"
              disabled={w.revealed >= 5}
              onClick={() => go(sub("who", { type: "next-clue" }))}
            >
              التلميح الجاي ({whoPoints(w.revealed + 1)} نقاط)
            </Btn>
            <ConfirmBtn
              ask="إنهاء الجولة بدون نقاط؟"
              onConfirm={() => go(sub("who", { type: "end" }))}
            >
              بدون نقاط
            </ConfirmBtn>
          </div>
        </Card>
      )}
      {w.stage === "over" && (
        <Card title="نهاية الجولة">
          <ResultLine
            view={view}
            team={w.result?.team ?? null}
            text={
              w.result
                ? `+${w.result.points} لـ ${view.teams[w.result.team].name}`
                : undefined
            }
          />
          {!w.answerShown && (
            <Btn
              className="mt-3"
              onClick={() => go(sub("who", { type: "reveal-answer" }))}
            >
              <Eye className="size-4" /> اكشف اللاعب
            </Btn>
          )}
          <NextBtn
            last={w.round >= w.total}
            onClick={() => go(sub("who", { type: "next-round" }))}
          />
        </Card>
      )}
    </>
  );
}

function Career({ view, s, go }: Ctx) {
  const c = s.subs.career;
  return (
    <>
      <RoundHead title="مسيرة لاعب" round={c.round} total={c.total} />
      {(c.stage === "pick" || c.stage === "ready") && (
        <Card title="اللاعب">
          <BankDraw
            view={view}
            subId="career"
            used={s.drawn ?? []}
            what="لاعب"
            has={!!c.item}
            valid={(q) => (q.items?.filter((x) => x.trim()).length ?? 0) >= 2}
            onPick={(q) =>
              go(
                sub("career", {
                  type: "load",
                  item: {
                    id: q.id,
                    stages: q.items ?? [],
                    logos: q.itemMedia ?? [],
                    answer: q.answer || q.text,
                    notes: q.notes,
                  },
                }),
              )
            }
          />
        </Card>
      )}
      {c.item && (
        <Secret shown={c.answerShown}>
          <p className="text-2xl font-black text-white">{c.item.answer}</p>
          <p className="mt-1 text-xs text-blue-200/60">
            قل المسيرة نادي نادي، واضغط على النادي اللي قلته عشان يطلع شعاره على
            الشاشة.
          </p>
          <ol className="mt-3 flex flex-col gap-1.5">
            {c.item.stages.map((x, i) => {
              const shown = c.stage !== "ready" && i < c.revealed;
              const next = c.stage === "playing" && i === c.revealed;
              const logo = c.item!.logos?.[i];
              return (
                <li key={i}>
                  <button
                    type="button"
                    disabled={!next && !(c.stage === "ready" && i === 0)}
                    onClick={() =>
                      go(
                        sub(
                          "career",
                          c.stage === "ready"
                            ? { type: "start" }
                            : { type: "next-stage" },
                        ),
                      )
                    }
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-start text-sm font-bold transition ${shown ? "bg-[#2f6bff]/20 text-white" : next || (c.stage === "ready" && i === 0) ? "bg-[#2f6bff] text-white shadow-[0_0_20px_rgb(47_107_255/0.5)] hover:brightness-110" : "bg-black/20 text-neutral-500"}`}
                  >
                    <span className="w-5 text-center text-xs opacity-70">
                      {i + 1}
                    </span>
                    <span className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-md bg-white/90">
                      {logo ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={`/challenge-media/${logo}`}
                          alt=""
                          className="size-full object-contain p-0.5"
                        />
                      ) : (
                        <span className="text-xs text-neutral-400">—</span>
                      )}
                    </span>
                    <span className="flex-1">{x}</span>
                    {shown ? (
                      <Check className="size-4 text-blue-200" />
                    ) : next || (c.stage === "ready" && i === 0) ? (
                      <span className="flex items-center gap-1 text-xs">
                        <Eye className="size-4" /> اعرض
                      </span>
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ol>
        </Secret>
      )}
      {c.stage === "playing" && c.item && (
        <Card title={`ظاهر ${c.revealed} من ${c.item.stages.length}`}>
          <p
            className={`mb-3 rounded-lg px-3 py-2 text-center text-sm font-black ${c.revealed < c.item.stages.length ? "bg-[#2f6bff]/15 text-blue-100" : "bg-black/30 text-neutral-300"}`}
          >
            لو عرفوه الحين:{" "}
            {careerPoints(c.revealed, c.item.stages.length) === 2
              ? "نقطتين"
              : "نقطة وحدة"}
          </p>
          <Btn
            className="w-full"
            disabled={c.revealed >= c.item.stages.length}
            onClick={() => go(sub("career", { type: "reveal-all" }))}
          >
            اكشف كل المحطات
          </Btn>
          <div className="mt-3">
            <TeamButtons
              view={view}
              label={(n) => `${n} عرف`}
              onPick={(t) => go(sub("career", { type: "award", team: t }))}
            />
          </div>
          <ConfirmBtn
            className="mt-2 w-full"
            ask="إنهاء الجولة بدون نقاط؟"
            onConfirm={() => go(sub("career", { type: "award", team: null }))}
          >
            ولا أحد
          </ConfirmBtn>
        </Card>
      )}
      {c.stage === "over" && (
        <Card title="نهاية الجولة">
          <ResultLine view={view} team={c.result} points={c.points ?? 1} />
          {!c.answerShown && (
            <Btn
              className="mt-3"
              onClick={() => go(sub("career", { type: "reveal-answer" }))}
            >
              <Eye className="size-4" /> اكشف اللاعب
            </Btn>
          )}
          <NextBtn
            last={c.round >= c.total}
            onClick={() => go(sub("career", { type: "next-round" }))}
          />
        </Card>
      )}
    </>
  );
}
