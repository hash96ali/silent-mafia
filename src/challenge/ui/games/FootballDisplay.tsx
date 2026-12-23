"use client";

import { Check, Gavel, Landmark, Lock, Mic, Pause } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { FootballPublic, FootballSubPublic } from "../../features/football/public";
import { SUB_NAMES } from "../../features/football/types";
import { LEVEL_NAMES, LEVELS, type Level, type PublicView, type TeamIndex, type Timer } from "../../shared/types";
import { useNow } from "../client";
import { fmtTime, secondsLeft } from "../kit";
import { BANK_QUESTIONS } from "../../features/football/logic";
import { subBrief } from "../../features/football/rules";
import { ROYAL, SUB_THEME } from "./footballTheme";
import { useAnswerSound, useCountdownBeeps } from "../sound";

const TEAMS: TeamIndex[] = [0, 1];

/** 90+ (football quiz) on the TV. Everything here comes from the public view, so it holds no secrets. */
export function FootballDisplay({ view, state: s, offset }: { view: PublicView; state: FootballPublic; offset: number }) {
  const now = useNow(true, offset, 250);
  const live = s.current;
  useCountdownBeeps(live && "timer" in live ? live.timer : null, now);
  // A round that gave points: the right-answer chime.
  useAnswerSound(s.lastAward?.at, s.lastAward && s.lastAward.award[0] + s.lastAward.award[1] > 0 ? true : null);
  // بنك: each question answered moves the balance (up when right, back to 0 when wrong).
  const bank = live?.id === "bank" ? live : null;
  useAnswerSound(bank ? `${bank.turn}-${bank.asked}` : null, bank && bank.asked > 0 ? bank.balance > 0 : null);
  // من اللاعب: a team that answers wrong gets locked out of the next clue.
  const who = live?.id === "who" ? live : null;
  useAnswerSound(who ? `${who.round}-${who.clues.length}-${who.wrong.join()}` : null, who && (who.wrong[0] || who.wrong[1]) ? false : null);
  const flash = s.lastAward && now - s.lastAward.at < 1800 ? s.lastAward : null;
  if (s.status === "finished") return <Victory view={view} s={s} />;
  const cur = s.current;

  return (
    <div className="fb-bg relative flex h-full flex-col">
      <ScoreBug view={view} s={s} cur={cur} />

      <section className="relative flex flex-1 flex-col items-center justify-center gap-[3vh] px-[5vw] text-center">
        {s.status === "setup" ? <Intro s={s} /> : cur && s.briefing ? <Rules cur={cur} /> : cur ? <SubStage view={view} cur={cur} now={now} offset={offset} /> : <Between s={s} />}
      </section>

      <footer className={`flex flex-wrap justify-center gap-[0.6vw] px-[3vw] pb-[3vh] ${s.status === "setup" || !cur || s.briefing ? "invisible" : ""}`}>
        {s.selected.map(({ id }) => {
          const done = s.completed.includes(id);
          const on = cur?.id === id;
          const Icon = SUB_THEME[id].icon;
          return (
            <span
              key={id}
              className="flex items-center gap-[0.5vw] rounded-[0.4vw] px-[1vw] py-[0.7vh] text-[1.05vw] font-bold transition"
              style={
                on
                  ? { background: ROYAL, color: "#fff", boxShadow: `0 0 30px ${ROYAL}99` }
                  : done
                    ? { background: "#0a1638", color: "#4b5b82", borderTop: "3px solid #1b2b5a" }
                    : { background: "#0d1d4a", color: "#b6c4e6", borderTop: `3px solid ${ROYAL}` }
              }
            >
              {done ? <Check className="size-[1.1vw]" /> : <Icon className="size-[1.1vw]" />} {SUB_NAMES[id]}
            </span>
          );
        })}
      </footer>

      {flash && <AwardFlash view={view} award={flash.award} key={flash.at} />}
      {s.status === "paused" && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-4 bg-black/80">
          <Pause className="size-[8vw]" />
          <p className="text-[4vw] font-black">متوقفة مؤقتًا</p>
        </div>
      )}
    </div>
  );
}

function activeTeam(cur: FootballSubPublic | null): TeamIndex | null {
  if (!cur) return null;
  if (cur.id === "acting" && (cur.stage === "acting" || cur.stage === "ready")) return cur.team;
  if (cur.id === "acting" && cur.stage === "steal") return cur.team === 0 ? 1 : 0;
  if (cur.id === "password" && cur.stage === "playing") return cur.turnTeam;
  if (cur.id === "bank" && cur.stage !== "over") return cur.team;
  if (cur.id === "auction" && cur.winner && cur.stage !== "over") return cur.winner.team;
  return null;
}

/** The broadcast score bar: team, score, the round in the middle, score, team. */
function ScoreBug({ view, s, cur }: { view: PublicView; s: FootballPublic; cur: FootballSubPublic | null }) {
  const active = activeTeam(cur);
  const Icon = cur ? SUB_THEME[cur.id].icon : null;
  return (
    <header className="flex items-stretch justify-center px-[3vw] pt-[3vh]">
      <TeamSide view={view} s={s} team={0} active={active === 0} />
      <div className="relative z-10 -mx-[1vw] flex min-w-[24vw] flex-col items-center justify-center px-[3vw] py-[1.2vh] text-center" style={{ background: `linear-gradient(180deg, ${ROYAL}, #1a44c4)`, clipPath: "polygon(6% 0, 94% 0, 100% 100%, 0 100%)" }}>
        <p className="text-[1vw] font-bold tracking-[0.2em] text-blue-100/90">
          <bdi dir="ltr">90+</bdi>
          {s.level && s.status !== "setup" && <span className="tracking-normal"> · <span style={{ color: LEVEL_COLORS[s.level] }}>{LEVEL_NAMES[s.level]}</span></span>}
        </p>
        <p className="flex items-center gap-[0.6vw] text-[2.2vw] leading-tight font-black">
          {Icon && <Icon className="size-[2vw]" />}
          {cur ? SUB_NAMES[cur.id] : s.status === "setup" ? "قبل البداية" : "استراحة"}
        </p>
        {cur && (
          <p className="text-[1.1vw] font-bold text-blue-100">
            {"turn" in cur ? "الدور" : "الجولة"} {"turn" in cur ? cur.turn : cur.round} من {cur.total}
          </p>
        )}
      </div>
      <TeamSide view={view} s={s} team={1} active={active === 1} />
    </header>
  );
}

function TeamSide({ view, s, team, active }: { view: PublicView; s: FootballPublic; team: TeamIndex; active: boolean }) {
  const color = view.teams[team].color;
  // In RTL the first team sits on the right, so its slant faces the middle (left).
  const clip = team === 0 ? "polygon(0 0, 100% 0, 100% 100%, 4% 100%)" : "polygon(0 0, 100% 0, 96% 100%, 0 100%)";
  return (
    <div
      className={`flex w-[32vw] items-center gap-[1.5vw] px-[2vw] py-[1.2vh] transition-all ${team === 1 ? "flex-row-reverse" : ""}`}
      style={{ background: active ? `linear-gradient(180deg, #13296b, #0c1d50)` : "#0a1840", clipPath: clip, boxShadow: active ? `inset 0 -4px 0 ${color}` : `inset 0 -4px 0 ${color}66` }}
    >
      <span className="h-[6vh] w-[0.5vw] shrink-0 rounded-full" style={{ background: color, boxShadow: active ? `0 0 20px ${color}` : "none" }} />
      <div className={`min-w-0 flex-1 ${team === 1 ? "text-end" : ""}`}>
        <p className="truncate text-[2vw] leading-tight font-black">{view.teams[team].name}</p>
        <p className="truncate text-[1vw] text-blue-200/70">{s.lineup[team].join(" · ")}</p>
      </div>
      <span key={s.scores[team]} className="tv-pop flex h-[8.5vh] min-w-[6vw] items-center justify-center rounded-[0.4vw] bg-white px-[1vw] text-[4.2vw] leading-none font-black text-[#0a1840] tabular-nums">
        {s.scores[team]}
      </span>
    </div>
  );
}

function Intro({ s }: { s: FootballPublic }) {
  return (
    <>
      <div className="tv-rise relative px-[5vw] py-[2vh]">
        <div className="absolute inset-0 -skew-x-12" style={{ background: `linear-gradient(90deg, transparent, ${ROYAL} 15%, #1a44c4 85%, transparent)` }} />
        <h1 className="relative text-[6vw] leading-tight font-black"><bdi dir="ltr">90+</bdi></h1>
      </div>
      <Levels picked={s.level} />
      <p className="text-[1.6vw] font-bold text-blue-200">{s.selected.length} فقرات الليلة</p>
      <SubGrid ids={s.selected.map((x) => x.id)} done={[]} />
      <p className="tv-pulse text-[1.5vw] text-blue-200/70">بانتظار المقدّم…</p>
    </>
  );
}

const LEVEL_COLORS: Record<Level, string> = { easy: "#22c55e", medium: "#facc15", hard: "#f97316", insane: "#ef4444" };

/** The four levels before kick-off: the players choose, the host taps it in, and the choice lights up. */
function Levels({ picked }: { picked: Level | null }) {
  return (
    <div className="flex flex-col items-center gap-[1.6vh]">
      <p className="text-[2vw] font-black">{picked ? "المستوى" : "اختاروا المستوى"}</p>
      <div className="grid grid-cols-4 gap-[1.4vw]">
        {LEVELS.map((lv, i) => {
          const on = picked === lv;
          const dim = picked !== null && !on;
          const c = LEVEL_COLORS[lv];
          return (
            <div key={lv} className="tv-rise" style={{ animationDelay: `${i * 0.08}s` }}>
            <div
              className={`flex min-w-[16vw] flex-col items-center gap-[1vh] rounded-[0.6vw] px-[2vw] py-[2vh] transition-all duration-500 ${on ? "scale-110" : ""}`}
              style={{
                background: on ? `${c}33` : "#0d1f52",
                borderTop: `0.5vh solid ${c}`,
                boxShadow: on ? `0 0 0 3px ${c}, 0 0 50px ${c}88` : "none",
                opacity: dim ? 0.35 : 1,
              }}
            >
              <span className="flex items-end gap-[0.3vw]">
                {LEVELS.map((_, b) => (
                  <span key={b} className="w-[0.7vw] rounded-sm" style={{ height: `${1.2 + b * 0.8}vh`, background: b <= i ? c : "#ffffff22" }} />
                ))}
              </span>
              <span className="text-[2.8vw] leading-tight font-black" style={{ color: on ? "#fff" : c }}>
                {LEVEL_NAMES[lv]}
              </span>
            </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Between({ s }: { s: FootballPublic }) {
  const left = s.selected.filter(({ id }) => !s.completed.includes(id));
  return (
    <>
      <p className="text-[1.4vw] font-bold tracking-[0.3em] text-blue-300">{left.length ? "الفقرة الجاية" : "خلصت الفقرات"}</p>
      <SubGrid ids={s.selected.map((x) => x.id)} done={s.completed} />
    </>
  );
}

/** A round type's rules, shown before it starts so everyone knows them. */
function Rules({ cur }: { cur: FootballSubPublic }) {
  const Icon = SUB_THEME[cur.id].icon;
  const brief = subBrief(cur.id, { total: cur.total, bankMode: cur.id === "bank" ? cur.mode : undefined, bankSec: cur.id === "bank" ? Math.round(cur.timer.durationMs / 1000) : undefined });
  // Longer rule lists get a little smaller so they still fit on the TV.
  const dense = brief.rules.length > 3 || brief.points.length > 3;
  return (
    <div className={`flex w-full max-w-[86vw] flex-col items-center ${dense ? "gap-[2.4vh]" : "gap-[3.4vh]"}`}>
      <div className="flex flex-col items-center gap-[1.4vh]">
        <div className="tv-rise relative flex items-center gap-[1.2vw] px-[4vw] py-[1.2vh]">
          <div className="absolute inset-0 -skew-x-12" style={{ background: `linear-gradient(90deg, transparent, ${ROYAL} 12%, #1a44c4 88%, transparent)` }} />
          <Icon className="relative size-[3.8vw]" />
          <h1 className="relative text-[4.2vw] leading-tight font-black">قوانين {SUB_NAMES[cur.id]}</h1>
        </div>
        <div className="flex flex-wrap justify-center gap-[0.8vw]">
          {brief.facts.map((f, i) => (
            <span key={f} className="tv-rise rounded-[0.4vw] border px-[1.2vw] py-[0.5vh] text-[1.5vw] font-bold text-blue-100" style={{ animationDelay: `${0.1 + i * 0.06}s`, borderColor: "#2a4590", background: "#0b1a44" }}>
              {f}
            </span>
          ))}
        </div>
      </div>

      <div className="grid w-full grid-cols-[1.25fr_1fr] items-start gap-[2vw]">
        <ol className={`flex flex-col ${dense ? "gap-[1vh]" : "gap-[1.4vh]"}`}>
          {brief.rules.map((r, i) => (
            <li key={i} className={`tv-rise flex items-center gap-[1.3vw] rounded-[0.5vw] px-[1.8vw] ${dense ? "py-[1.3vh]" : "py-[2vh]"} text-start`} style={{ animationDelay: `${0.2 + i * 0.1}s`, background: "#0d1f52", borderInlineStart: `0.35vw solid ${ROYAL}` }}>
              <span className="flex size-[3vw] shrink-0 items-center justify-center rounded-[0.35vw] text-[1.6vw] font-black" style={{ background: ROYAL }}>
                {i + 1}
              </span>
              <span className={`${dense ? "text-[1.8vw]" : "text-[2.1vw]"} leading-snug font-bold`}>{r}</span>
            </li>
          ))}
        </ol>

        <div className="tv-rise overflow-hidden rounded-[0.6vw]" style={{ animationDelay: "0.35s", background: "#0b1a44", boxShadow: `0 0 0 1px #1c2f66, 0 30px 60px -30px ${ROYAL}88` }}>
          <p className="px-[1.6vw] py-[1.4vh] text-[1.8vw] font-black" style={{ background: `linear-gradient(180deg, ${ROYAL}, #1a44c4)` }}>
            النقاط
          </p>
          <ul className="flex flex-col">
            {brief.points.map((p, i) => {
              const [num, ...rest] = p.points.split(" ");
              return (
                <li key={i} className={`flex items-center justify-between gap-[1vw] px-[1.8vw] ${brief.points.length > 3 ? "py-[1vh]" : "py-[2.1vh]"}`} style={{ borderTop: i ? "1px solid #1c2f66" : "none" }}>
                  <span className="text-[1.9vw] font-bold text-blue-50">{p.when}</span>
                  <span className="flex shrink-0 items-baseline gap-[0.5vw]">
                    {rest.length > 0 && <span className="text-[1.3vw] font-bold text-blue-200">{rest.join(" ")}</span>}
                    <span dir="ltr" className="flex min-w-[5vw] items-center justify-center rounded-[0.35vw] bg-white px-[0.8vw] text-[2.6vw] leading-[1.3] font-black text-[#0a1840] tabular-nums">
                      {num}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      <p className="tv-pulse text-[1.5vw] text-blue-200/70">نبدأ بعد شوي…</p>
    </div>
  );
}

function SubGrid({ ids, done }: { ids: FootballPublic["selected"][number]["id"][]; done: string[] }) {
  return (
    <div className="grid max-w-[86vw] grid-cols-4 gap-[1.2vw]">
      {ids.map((id, i) => {
        const Icon = SUB_THEME[id].icon;
        const over = done.includes(id);
        return (
          <div
            key={id}
            className="tv-rise flex items-center gap-[1vw] rounded-[0.5vw] px-[1.4vw] py-[1.6vh] text-start"
            style={{ animationDelay: `${i * 0.06}s`, background: over ? "#0a1638" : "#0d1f52", borderTop: `4px solid ${over ? "#1b2b5a" : ROYAL}`, opacity: over ? 0.5 : 1 }}
          >
            <span className="flex size-[3.6vw] shrink-0 items-center justify-center rounded-[0.4vw]" style={{ background: over ? "#132554" : ROYAL }}>
              {over ? <Check className="size-[2vw]" /> : <Icon className="size-[2vw]" />}
            </span>
            <span className="text-[1.7vw] font-black">{SUB_NAMES[id]}</span>
          </div>
        );
      })}
    </div>
  );
}

// ---------------- per subcategory ----------------

function SubStage({ view, cur, now, offset }: { view: PublicView; cur: FootballSubPublic; now: number; offset: number }) {
  switch (cur.id) {
    case "habd": {
      const fmt = (n: number) => n.toLocaleString("en-US");
      const revealed = cur.answer !== null;
      const card = (t: TeamIndex) => {
        const color = view.teams[t].color;
        const est = cur.estimates?.[t] ?? null;
        const pts = cur.result?.[t] ?? 0;
        const won = revealed && pts > 0;
        return (
          <div
            key={t}
            className={`flex w-[24vw] flex-col overflow-hidden rounded-[0.6vw] transition-opacity duration-500 ${revealed && !won ? "opacity-45" : ""}`}
            style={{ background: "#0b1a44", boxShadow: won ? `0 0 60px ${color}88, inset 0 0 0 0.35vh ${color}` : "0 30px 60px -30px rgb(0 0 0 / 0.8)" }}
          >
            <p className="py-[1vh] text-[1.7vw] font-black text-[#0a1840]" style={{ background: color }}>
              {view.teams[t].name}
            </p>
            <div className="flex h-[17vh] items-center justify-center px-[1vw]">
              {est !== null ? (
                <span key={est} className="tv-pop text-[5.4vw] leading-none font-black tabular-nums" dir="ltr">
                  {fmt(est)}
                </span>
              ) : cur.entered[t] ? (
                <span className="tv-pop flex flex-col items-center gap-[0.8vh] text-blue-100">
                  <Lock className="size-[5vh]" />
                  <span className="text-[1.4vw] font-bold">تقديره جاهز</span>
                </span>
              ) : (
                <span className="tv-pulse text-[1.6vw] font-bold text-blue-200/50">{cur.question ? "يفكّر…" : "—"}</span>
              )}
            </div>
            {revealed && est !== null && (
              <div className="tv-rise flex items-stretch text-[1.3vw] font-black" style={{ animationDelay: "0.3s" }}>
                <span className="flex flex-1 items-center justify-center gap-[0.5vw] bg-[#081433] py-[0.9vh] text-blue-200/80">
                  الفرق <span className="tabular-nums text-white" dir="ltr">{fmt(Math.abs(est - cur.answer!))}</span>
                </span>
                {won && (
                  <span className="flex items-center px-[1.2vw] text-[#0a1840]" style={{ background: pts === 2 ? "#fbbf24" : "#fff" }}>
                    {pts === 2 ? "بالضبط!" : "الأقرب"}&nbsp;<bdi dir="ltr">+{pts}</bdi>
                  </span>
                )}
              </div>
            )}
          </div>
        );
      };
      return (
        <>
          <Big text={cur.question} wait="استعدوا للسؤال…" small={!!cur.estimates || !!cur.question && cur.question.length > 90} />
          {cur.question && (
            <div className="flex items-center gap-[2.5vw]">
              {card(0)}
              <div className="flex flex-col items-center gap-[1vh]">
                <span className="text-[1.3vw] font-bold tracking-wide text-blue-200/70">الجواب</span>
                {revealed ? (
                  <div key="ans" className="fb-zoom relative flex items-center justify-center">
                    <div className="fb-zoom-ring absolute inset-[-2vh] rounded-[1vw]" style={{ border: `0.4vh solid ${ROYAL}` }} />
                    <span className="rounded-[0.6vw] px-[2.4vw] py-[2vh] text-[5vw] leading-none font-black tabular-nums" dir="ltr" style={{ background: `linear-gradient(180deg, ${ROYAL}, #1a44c4)`, boxShadow: `0 0 70px ${ROYAL}aa` }}>
                      {fmt(cur.answer!)}
                    </span>
                  </div>
                ) : (
                  <span className="flex size-[14vh] items-center justify-center rounded-[0.6vw] text-[8vh] font-black text-white/25" style={{ background: "#081433", borderTop: "0.5vh solid #14254f" }}>
                    ؟
                  </span>
                )}
              </div>
              {card(1)}
            </div>
          )}
          {revealed && cur.result && cur.result[0] + cur.result[1] === 0 && <Result view={view} award={cur.result} />}
          {!revealed && cur.question && (
            <p className="text-[1.3vw] text-blue-200/70">بالضبط = نقطتين · الأقرب = نقطة</p>
          )}
        </>
      );
    }
    case "acting": {
      const actor = cur.stage === "steal" ? (cur.team === 0 ? 1 : 0) : cur.team;
      // Choosing: every number is on screen. Once one is chosen, the screen zooms into it.
      if (cur.stage === "pick" || cur.number === null) {
        return (
          <>
            <TeamBanner view={view} team={cur.team} text="اختاروا رقم" />
            <div className="grid grid-cols-5 gap-[1.4vw]">
              {cur.numbers.map(({ num, used }, i) => (
                <div
                  key={num}
                  className="tv-rise flex size-[11vw] items-center justify-center rounded-[0.8vw] text-[5.5vw] font-black"
                  style={{
                    animationDelay: `${i * 0.05}s`,
                    background: used ? "#081433" : "linear-gradient(180deg, #13296b, #0b1a44)",
                    borderTop: `0.6vh solid ${used ? "#14254f" : ROYAL}`,
                    color: used ? "rgb(255 255 255 / 0.12)" : "#fff",
                    boxShadow: used ? "none" : `0 20px 40px -24px ${ROYAL}`,
                  }}
                >
                  {used ? <Check className="size-[4vw]" /> : num}
                </div>
              ))}
            </div>
            {!cur.numbers.length && <p className="tv-pulse text-[2.2vw] text-blue-200/70">المقدّم يجهّز القائمة…</p>}
          </>
        );
      }
      return (
        <>
          <TeamBanner view={view} team={actor} text={cur.stage === "steal" ? "فرصة الخصم!" : "يمثّل"} />
          <div className="flex items-center gap-[4vw]">
            <div key={cur.number} className="fb-zoom relative flex items-center justify-center">
              <div className="fb-zoom-ring absolute size-[24vh] rounded-full" style={{ border: `0.4vh solid ${ROYAL}` }} />
              <div className="flex size-[18vh] flex-col items-center justify-center rounded-full" style={{ background: "radial-gradient(circle at 50% 35%, #2f6bff, #12308f 70%)", boxShadow: `0 0 70px ${ROYAL}aa, inset 0 0 0 0.5vh rgb(255 255 255 / 0.25)` }}>
                <span className="text-[1.5vh] font-bold tracking-[0.3em] text-blue-100/80">رقم</span>
                <span className="text-[10vh] leading-none font-black">{cur.number}</span>
              </div>
            </div>
            {cur.stage !== "over" && (
              <div className="fb-zoom" style={{ animationDelay: "0.25s" }}>
                <Clock timer={cur.timer} now={now} big />
              </div>
            )}
          </div>
          <p className="text-[1.3vw] text-blue-200/70">بدون كلام، بدون تحريك شفايف، بدون أرقام بالأصابع</p>
          {cur.name && <Answer label="اللاعب" text={cur.name} />}
          {cur.stage === "over" && <Result view={view} team={cur.result} />}
        </>
      );
    }
    case "password":
      return (
        <>
          {cur.stage === "playing" && <TeamBanner view={view} team={cur.turnTeam} text={`كلمة وحدة · المحاولة ${cur.turns}`} />}
          {cur.stage === "ready" && <p className="tv-pulse text-[2.6vw] text-neutral-300">اللاعب جاهز…</p>}
          {cur.stage === "pick" && <p className="tv-pulse text-[2.6vw] text-neutral-300">استعدوا…</p>}
          {cur.stage === "playing" && (
            <div key={`${cur.turnTeam}-${cur.turns}`} className="fb-zoom">
              <Clock timer={cur.timer} now={now} big />
            </div>
          )}
          {cur.stage === "playing" && <p className="text-[1.3vw] text-blue-200/70">تلميح بكلمة وحدة، والجواب داخل نفس الوقت</p>}
          {cur.image && <img src={`/challenge-media/${cur.image}`} alt="" className="tv-pop max-h-[34vh] rounded-[2vw] border-4 border-sky-300 object-contain shadow-[0_0_60px_rgb(96_165_250/0.4)]" />}
          {cur.name && <Answer label="اللاعب" text={cur.name} />}
          {cur.stage === "over" && <Result view={view} team={cur.result} />}
        </>
      );
    case "auction": {
      return (
        <>
          {!cur.winner ? (
            <div className="flex flex-col items-center gap-[3vh]">
              <div className="fb-zoom flex size-[22vh] items-center justify-center rounded-full" style={{ background: "radial-gradient(circle at 50% 35%, #2f6bff, #12308f 70%)", boxShadow: `0 0 80px ${ROYAL}88` }}>
                <Gavel className="size-[10vh] text-white" strokeWidth={1.6} />
              </div>
              <p className="text-[4vw] font-black">{cur.stage === "pick" ? "استعدوا للمزاد…" : "المزاد شغّال"}</p>
              {cur.stage !== "pick" && <p className="text-[1.6vw] text-blue-200/70">لاعب من كل فريق عند المقدّم… كم إجابة تقدرون تقولون؟</p>}
            </div>
          ) : (
            <>
              <TeamBanner view={view} team={cur.winner.team} text={`لازم يجيب ${cur.winner.bid}`} />
              {cur.question ? <Big text={cur.question} wait="" small /> : <p className="text-[1.6vw] text-blue-200/60">السؤال بيطلع بعد شوي…</p>}
              {cur.stage !== "over" && (
                <div className="flex items-center gap-[4vw]">
                  <Clock timer={cur.timer} now={now} mid />
                  <div className="fb-zoom flex flex-col items-center gap-[1vh] rounded-[0.6vw] px-[2.5vw] py-[2vh]" style={{ background: "#0a1840", borderTop: `0.6vh solid ${view.teams[cur.winner.team].color}` }}>
                    <span className="text-[1.3vw] text-blue-200/70">المطلوب</span>
                    <span className="text-[11vh] leading-none font-black tabular-nums">{cur.winner.bid}</span>
                    <span className="text-[1.3vw] text-blue-200/70">إجابات</span>
                  </div>
                </div>
              )}
            </>
          )}
          {cur.stage === "over" && <Result view={view} team={cur.result} />}
        </>
      );
    }
    case "commentator":
      return (
        <>
          <AudioPlayer media={cur.media} playback={cur.playback} offset={offset} />
          {cur.answer && <Answer label="الجواب" text={cur.answer} />}
          {cur.stage === "over" && <Result view={view} team={cur.result} />}
        </>
      );
    case "bank": {
      const color = view.teams[cur.team].color;
      const step = cur.balance > 0 ? Math.round(Math.log2(cur.balance)) : -1; // 1, 2, 4… → 0, 1, 2…
      const ladder = Array.from({ length: BANK_QUESTIONS }, (_, i) => 2 ** i).reverse();
      return (
        <div className="grid w-full max-w-[92vw] grid-cols-[13vw_1fr_17vw] items-center gap-[3vw]">
          <div className="flex flex-col gap-[0.5vh]">
            {ladder.map((v) => {
              const i = Math.log2(v);
              const here = i === step;
              const passed = i < step;
              return (
                <div key={v} className={`flex items-center justify-between rounded-[0.3vw] px-[1vw] text-[1.6vw] font-black tabular-nums transition-all ${here ? "tv-pop py-[0.8vh] text-[#0a1840]" : "py-[0.35vh]"}`} style={{ background: here ? color : passed ? "rgb(47 107 255 / 0.25)" : "rgb(255 255 255 / 0.04)", color: here ? undefined : passed ? "#dbe6ff" : "rgb(219 230 255 / 0.35)", boxShadow: here ? `0 0 30px ${color}88` : "none" }}>
                  <span className="text-[1vw] opacity-60">{i + 1}</span>
                  <span>{v}</span>
                </div>
              );
            })}
          </div>
          <div className="flex flex-col items-center gap-[3vh]">
            <TeamBanner view={view} team={cur.team} text={cur.stage === "running" && cur.player ? `يجاوب: ${cur.player}` : "البنك"} />
            {cur.stage === "running" && (
              <div className="flex items-center gap-[2.5vw]">
                <Clock timer={cur.timer} now={now} mid />
                <div className="flex flex-col items-center gap-[1vh] rounded-[0.6vw] bg-[#0a1840] px-[2.2vw] py-[2vh]" style={{ borderTop: `0.6vh solid ${color}` }}>
                  <span className="text-[1.2vw] text-blue-200/70">رصيد الجولة</span>
                  <span key={cur.balance} className="tv-pop text-[11vh] leading-none font-black tabular-nums">{cur.balance}</span>
                  <span className="text-[1.1vw] text-blue-200/60">{cur.asked >= BANK_QUESTIONS ? "خلصت الأسئلة، احفظوا!" : `السؤال ${cur.asked + 1} من ${BANK_QUESTIONS}`}</span>
                </div>
              </div>
            )}
            {cur.stage === "ready" && <p className="text-[1.6vw] text-blue-200/70">استعدوا… وقولوا «بنك» عشان تحفظون الرصيد</p>}
            {cur.stage === "over" && (
              <p className="tv-pop rounded-[0.5vw] bg-[#0a1840] px-[2vw] py-[1.4vh] text-[2.4vw] font-black">
                خلص الدور · بنك {view.teams[cur.team].name}: <span style={{ color }}>{cur.banks[cur.team]}</span>
              </p>
            )}
          </div>
          <div className="flex flex-col gap-[2vh]">
            {TEAMS.map((t) => (
              <div key={t} className="flex flex-col items-center gap-[1vh] rounded-[0.6vw] bg-[#0a1840] px-[1.5vw] py-[2vh]" style={{ borderTop: `0.6vh solid ${view.teams[t].color}`, opacity: t === cur.team ? 1 : 0.7 }}>
                <span className="flex items-center gap-[0.5vw] text-[1.5vw] font-black" style={{ color: view.teams[t].color }}>
                  <Landmark className="size-[1.4vw]" /> بنك {view.teams[t].name}
                </span>
                <span key={cur.banks[t]} className="tv-pop rounded-[0.4vw] bg-white px-[1.6vw] text-[6vh] leading-tight font-black text-[#0a1840] tabular-nums">{cur.banks[t]}</span>
              </div>
            ))}
            <p className="text-center text-[1vw] text-blue-200/50">
              الدور {cur.turn} من {cur.total} · الفائز ياخذ 3 نقاط
            </p>
          </div>
        </div>
      );
    }
    case "who": {
      const shown = cur.clues.length;
      return (
        <>
          {cur.stage === "playing" && shown > 0 && (
            <p className="rounded-[0.4vw] bg-[#0a1840] px-[1.6vw] py-[0.8vh] text-[1.6vw] font-bold text-blue-100">
              التلميح {shown} من 5 · اللي يعرفه الحين ياخذ <span className="font-black text-white">{6 - shown}</span> {6 - shown === 1 ? "نقطة" : "نقاط"}
            </p>
          )}
          <div className="flex w-full max-w-[78vw] flex-col gap-[1.2vh]">
            {[0, 1, 2, 3, 4].map((i) => {
              const clue = cur.clues[i];
              const latest = clue && i === shown - 1 && cur.stage === "playing";
              return (
                <div key={i} className={`flex items-stretch overflow-hidden rounded-[0.5vw] ${clue ? "tv-rise" : ""}`} style={{ background: clue ? (latest ? "linear-gradient(90deg, #13296b, #0d1f52)" : "#0b1a44") : "rgb(255 255 255 / 0.03)", boxShadow: latest ? `0 0 40px ${ROYAL}66, inset 0 0 0 0.3vh ${ROYAL}` : "none" }}>
                  <span className={`flex w-[6vw] shrink-0 flex-col items-center justify-center py-[0.8vh] font-black ${clue ? "bg-white text-[#0a1840]" : "bg-white/5 text-white/25"}`}>
                    <span className="text-[2.4vw] leading-none">{5 - i}</span>
                    <span className="text-[0.8vw]">{5 - i === 1 ? "نقطة" : "نقاط"}</span>
                  </span>
                  <span className={`flex items-center px-[2vw] py-[1.4vh] text-start text-[2vw] font-bold ${clue ? "text-white" : "text-white/20"}`}>{clue ?? `التلميح ${i + 1}`}</span>
                </div>
              );
            })}
          </div>
          {cur.stage === "playing" && (
            <div className="flex gap-[2vw]">
              {TEAMS.map((t) => {
                const until = cur.lockUntil[t];
                const left = until ? Math.ceil((until - now) / 1000) : 0;
                const color = view.teams[t].color;
                if (cur.wrong[t])
                  return (
                    <span key={t} className="tv-pop flex items-center gap-[0.8vw] rounded-[0.4vw] bg-rose-600/90 px-[1.6vw] py-[0.8vh] text-[1.5vw] font-black">
                      ✗ {view.teams[t].name} جاوب غلط · ممنوع 50 ثانية بعد التلميح الجاي
                    </span>
                  );
                if (left > 0)
                  return (
                    <span key={t} className="relative flex items-center gap-[0.8vw] overflow-hidden rounded-[0.4vw] bg-[#0a1840] px-[1.6vw] py-[0.8vh] text-[1.5vw] font-black" style={{ borderInlineStart: `0.4vw solid ${color}` }}>
                      <span className="absolute inset-y-0 start-0 bg-rose-500/25" style={{ width: `${Math.min(100, (left / 50) * 100)}%` }} />
                      <Lock className="relative size-[1.5vw] text-rose-300" />
                      <span className="relative">{view.teams[t].name} ممنوع</span>
                      <span className="relative tabular-nums text-rose-300">{left}</span>
                    </span>
                  );
                return null;
              })}
            </div>
          )}
          {cur.answer && <Answer label="اللاعب" text={cur.answer} />}
          {cur.result && <Result view={view} team={cur.result.team} points={cur.result.points} />}
        </>
      );
    }
    case "career": {
      const n = Math.max(cur.stageCount, 1);
      const big = n <= 6;
      return (
        <>
          <div className="flex max-w-[92vw] flex-wrap items-stretch justify-center gap-[0.8vw]">
            {Array.from({ length: n }, (_, i) => {
              const st = cur.stages[i];
              const logo = cur.logos[i];
              return (
                <div key={i} className="flex items-center gap-[0.8vw]">
                  {i > 0 && <span className={`text-[2vw] font-black ${st ? "text-[#5b8cff]" : "text-white/15"}`}>←</span>}
                  <div
                    key={st ? "on" : "off"}
                    className={`flex flex-col items-center justify-center gap-[1vh] rounded-[0.6vw] px-[1vw] py-[1.6vh] ${st ? (i === cur.stages.length - 1 && cur.stage !== "over" ? "fb-zoom" : "tv-pop") : ""}`}
                    style={{ width: big ? "12vw" : "9vw", background: st ? "linear-gradient(180deg, #13296b, #0b1a44)" : "#081433", borderTop: `0.5vh solid ${st ? ROYAL : "#14254f"}`, boxShadow: st ? (i === cur.stages.length - 1 && cur.stage !== "over" ? `0 0 50px ${ROYAL}aa, inset 0 0 0 0.3vh ${ROYAL}` : `0 20px 40px -20px ${ROYAL}`) : "none" }}
                  >
                    <div className={`flex items-center justify-center rounded-[0.5vw] ${big ? "size-[8vw]" : "size-[6vw]"} ${st ? "bg-white" : "bg-white/5"}`}>
                      {st && logo ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={`/challenge-media/${logo}`} alt="" className="size-full object-contain p-[0.6vw]" />
                      ) : (
                        <span className={`font-black ${big ? "text-[4vw]" : "text-[3vw]"} ${st ? "text-[#0a1840]" : "text-white/20"}`}>{st ? i + 1 : "؟"}</span>
                      )}
                    </div>
                    <span className={`text-center leading-tight font-black ${big ? "text-[1.4vw]" : "text-[1.1vw]"} ${st ? "text-white" : "text-white/20"}`}>{st ?? `المحطة ${i + 1}`}</span>
                  </div>
                </div>
              );
            })}
          </div>
          {cur.stage === "pick" && <p className="tv-pulse text-[2.6vw] text-neutral-300">استعدوا…</p>}
          {cur.stage === "playing" && (
            <p className="rounded-[0.5vw] bg-[#0b1a44] px-[2vw] py-[1vh] text-[1.7vw] font-black text-blue-100">
              {cur.stages.length < cur.stageCount ? "عرفتوه قبل آخر محطة؟ نقطتين" : "كل المحطات ظاهرة: نقطة وحدة"}
            </p>
          )}
          {cur.answer && <Answer label="اللاعب" text={cur.answer} />}
          {cur.stage === "over" && <Result view={view} team={cur.result} points={cur.points ?? 1} />}
        </>
      );
    }
  }
}

// ---------------- pieces ----------------

function Big({ text, wait, small }: { text: string | null; wait: string; small?: boolean }) {
  return text ? (
    <div key={text} className={`tv-rise max-w-[85vw] rounded-[0.6vw] ${small ? "px-[2vw] py-[1.4vh]" : "px-[3vw] py-[3vh]"}`} style={{ background: "linear-gradient(180deg, #102560, #0b1a44)", borderTop: `0.5vh solid ${ROYAL}`, boxShadow: "0 30px 60px -30px rgb(0 0 0 / 0.8)" }}>
      <p className={`${small ? "text-[2.2vw]" : "text-[3.4vw]"} leading-snug font-black`}>{text}</p>
    </div>
  ) : (
    <p className="tv-pulse text-[2.6vw] font-bold text-blue-200/70">{wait}</p>
  );
}

function Answer({ label, text }: { label: string; text: string }) {
  return (
    <div key={text} className="tv-pop flex items-stretch overflow-hidden rounded-[0.5vw]" style={{ boxShadow: `0 0 50px ${ROYAL}66` }}>
      <span className="flex items-center px-[2vw] text-[1.5vw] font-bold" style={{ background: "#0a1840", color: "#9fb6ff" }}>
        {label}
      </span>
      <span className="px-[3vw] py-[1.4vh] text-[3.4vw] leading-tight font-black" style={{ background: `linear-gradient(180deg, ${ROYAL}, #1a44c4)` }}>
        {text}
      </span>
    </div>
  );
}

function TeamBanner({ view, team, text }: { view: PublicView; team: TeamIndex; text: string }) {
  const color = view.teams[team].color;
  return (
    <div key={`${team}-${text}`} className="tv-pop px-[3.5vw] py-[1.2vh] text-[2.2vw] font-black text-[#0a1840]" style={{ background: color, clipPath: "polygon(3% 0, 100% 0, 97% 100%, 0 100%)", boxShadow: `0 0 50px ${color}` }}>
      {view.teams[team].name} · {text}
    </div>
  );
}

function Result({ view, team, award, points = 1 }: { view: PublicView; team?: TeamIndex | null; award?: [number, number]; points?: number }) {
  const a: [number, number] = award ?? (team === 0 ? [points, 0] : team === 1 ? [0, points] : [0, 0]);
  if (!a[0] && !a[1]) return <p className="tv-rise rounded-[0.5vw] bg-[#0b1a44] px-[2.5vw] py-[1vh] text-[2vw] font-bold text-blue-200/70">ما أحد أخذ نقطة</p>;
  return (
    <div className="tv-rise flex gap-[1.5vw]">
      {TEAMS.filter((t) => a[t] > 0).map((t) => (
        <span key={t} className="flex items-stretch overflow-hidden rounded-[0.5vw] text-[2.2vw] font-black">
          <span dir="ltr" className="flex items-center bg-white px-[1.4vw] text-[#0a1840]">+{a[t]}</span>
          <span className="px-[1.8vw] py-[0.8vh] text-[#0a1840]" style={{ background: view.teams[t].color }}>
            {view.teams[t].name}
          </span>
        </span>
      ))}
    </div>
  );
}

function Clock({ timer, now, big, mid }: { timer: Timer; now: number; big?: boolean; mid?: boolean }) {
  const sec = secondsLeft(timer, now);
  const total = timer.durationMs / 1000;
  const r = 46;
  const c = 2 * Math.PI * r;
  const frac = total > 0 ? Math.max(0, Math.min(1, sec / total)) : 0;
  const danger = sec <= 5;
  return (
    <div className={`relative ${big ? "size-[40vh]" : mid ? "size-[26vh]" : "size-[15vh]"}`}>
      <svg viewBox="0 0 100 100" className="size-full -rotate-90">
        <circle cx="50" cy="50" r={r} fill="none" stroke="rgb(255 255 255 / 0.1)" strokeWidth="7" />
        <circle cx="50" cy="50" r={r} fill="none" stroke={danger ? "#f43f5e" : ROYAL} strokeWidth="7" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - frac)} style={{ transition: "stroke-dashoffset 0.25s linear" }} />
      </svg>
      <span className={`absolute inset-0 flex items-center justify-center ${big ? "text-[13vh]" : mid ? "text-[8.5vh]" : "text-[5vh]"} font-black tabular-nums ${danger ? "text-rose-400" : ""}`}>{fmtTime(sec)}</span>
    </div>
  );
}

/** Equalizer bars beside the mic; still and low when the clip is paused. */
function Bars({ playing, side }: { playing: boolean; side: "start" | "end" }) {
  const n = 14;
  return (
    <div className="flex h-[14vh] items-center gap-[0.45vw]">
      {Array.from({ length: n }, (_, i) => {
        const k = side === "start" ? i : n - 1 - i; // taller near the mic
        return <span key={i} className={`w-[0.5vw] rounded-full ${playing ? "fb-eq" : ""}`} style={{ background: ROYAL, opacity: 0.35 + (k / n) * 0.65, height: playing ? undefined : "12%", animationDelay: `${(i * 0.17) % 1}s`, animationDuration: `${0.6 + ((i * 7) % 5) / 10}s` }} />;
      })}
    </div>
  );
}

/** Plays the clip in step with the host's play, pause and replay. */
function AudioPlayer({ media, playback, offset }: { media: string | null; playback: { playing: boolean; startedAt: number | null; offset: number; seq: number }; offset: number }) {
  const ref = useRef<HTMLAudioElement>(null);
  const [blocked, setBlocked] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el || !media) return;
    const pos = playback.playing && playback.startedAt !== null ? playback.offset + (Date.now() + offset - playback.startedAt) : playback.offset;
    if (Math.abs(el.currentTime * 1000 - pos) > 400) el.currentTime = pos / 1000;
    if (playback.playing) el.play().then(() => setBlocked(false), () => setBlocked(true));
    else el.pause();
  }, [media, playback.playing, playback.startedAt, playback.offset, playback.seq, offset, tick]);

  return (
    <div className="flex flex-col items-center gap-[3vh]">
      <div className="flex items-center gap-[3vw]">
        <Bars playing={playback.playing} side="start" />
        <div className="relative flex items-center justify-center">
          {playback.playing && (
            <>
              <span className="fb-wave absolute size-[30vh] rounded-full" style={{ border: `0.4vh solid ${ROYAL}` }} />
              <span className="fb-wave absolute size-[30vh] rounded-full" style={{ border: `0.4vh solid ${ROYAL}`, animationDelay: "0.8s" }} />
            </>
          )}
          <div className="relative flex size-[30vh] items-center justify-center rounded-full transition-all duration-500" style={{ background: playback.playing ? "radial-gradient(circle at 50% 35%, #2f6bff, #12308f 70%)" : "radial-gradient(circle at 50% 35%, #1a2f6e, #0b1a44 70%)", boxShadow: playback.playing ? `0 0 90px ${ROYAL}aa, inset 0 0 0 0.5vh rgb(255 255 255 / 0.25)` : "inset 0 0 0 0.4vh rgb(255 255 255 / 0.1)" }}>
            <Mic className={`size-[13vh] ${playback.playing ? "text-white" : "text-blue-200/40"}`} strokeWidth={1.6} />
          </div>
        </div>
        <Bars playing={playback.playing} side="end" />
      </div>
      {playback.playing ? (
        <p className="flex items-center gap-[0.8vw] rounded-[0.4vw] bg-rose-600 px-[1.4vw] py-[0.6vh] text-[1.8vw] font-black">
          <span className="tv-pulse size-[1vw] rounded-full bg-white" /> اسمعوا المعلق
        </p>
      ) : (
        <p className="text-[2vw] font-bold text-blue-200/70">{!media ? "استعدوا…" : playback.offset > 0 ? "توقف المقطع" : "صوت معلق"}</p>
      )}
      {media && <audio key={`${media}-${playback.seq}`} ref={ref} src={`/challenge-media/${media}`} preload="auto" onLoadedMetadata={() => setTick((n) => n + 1)} />}
      {blocked && (
        <button type="button" onClick={() => setTick((n) => n + 1)} className="rounded-full bg-amber-400 px-[2vw] py-[1vh] text-[1.6vw] font-black text-black">
          اضغط هنا لتشغيل الصوت على الشاشة
        </button>
      )}
    </div>
  );
}

function AwardFlash({ view, award }: { view: PublicView; award: [number, number] }) {
  const t: TeamIndex = award[0] >= award[1] ? 0 : 1;
  const color = award[0] && award[1] ? "#fbbf24" : view.teams[t].color;
  return (
    <div className="tv-flash pointer-events-none absolute inset-0 z-10 flex items-center justify-center" style={{ background: `radial-gradient(circle, ${color}66, transparent 70%)` }}>
      <div className="tv-pop rounded-full border-4 px-[4vw] py-[3vh] text-[6vw] font-black text-black" style={{ borderColor: "#fff", background: color }}>
        {award[0] && award[1] ? `+${award[0]} / +${award[1]}` : `+${award[t]}`}
      </div>
    </div>
  );
}

/** Milliseconds since the screen mounted; stops ticking after `until`. */
function useElapsed(until: number) {
  const [t, setT] = useState(0);
  useEffect(() => {
    const t0 = Date.now();
    const id = setInterval(() => {
      const e = Date.now() - t0;
      setT(e);
      if (e > until) clearInterval(id);
    }, 60);
    return () => clearInterval(id);
  }, [until]);
  return t;
}

const GOLD = "#fbbf24";

/** A sign framed by chasing light bulbs. */
function Marquee({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`relative rounded-[1.4vw] p-[1.1vw] ${className}`} style={{ background: "linear-gradient(180deg, #2a1a00, #120a00)", boxShadow: `0 0 50px ${GOLD}55` }}>
      <div className="gs-bulbs pointer-events-none absolute inset-0 rounded-[1.4vw]" />
      <div className="gs-bulbs gs-bulbs-b pointer-events-none absolute inset-0 rounded-[1.4vw]" />
      <div className="relative rounded-[0.7vw]" style={{ background: "linear-gradient(180deg, #13296b, #071233)", boxShadow: `inset 0 0 0 0.3vh ${GOLD}` }}>
        {children}
      </div>
    </div>
  );
}

/**
 * Final results, directed like a show's closing segment: the 90+ sign lights up, the scoreboard
 * wall fills one round type at a time while both totals tick up, then the loser's column dims
 * and the winner's total lights up in its color. Then the board steps back and the winner's
 * name travels from its column to the centre of the screen.
 */
function Victory({ view, s }: { view: PublicView; s: FootballPublic }) {
  const played = s.selected.map((x) => x.id).filter((id) => s.completed.includes(id) || s.bySub[id]);
  const START = 1100;
  const STEP = 520;
  const finaleAt = START + played.length * STEP + 500;
  const centerAt = finaleAt + 1500;
  const t = useElapsed(centerAt + 200);
  const shown = played.filter((_, i) => t >= START + i * STEP).length;
  const finale = t >= finaleAt;
  const running: [number, number] = [0, 0];
  played.slice(0, shown).forEach((id) => {
    const p = s.bySub[id] ?? [0, 0];
    running[0] += p[0];
    running[1] += p[1];
  });
  // The final total is the real scoreboard (older saved games have no per-round points).
  const totals = finale ? s.scores : running;
  const w = s.scores[0] === s.scores[1] ? null : s.scores[0] > s.scores[1] ? 0 : 1;
  const lit = (team: TeamIndex) => finale && (w === null || w === team);
  const dim = (team: TeamIndex) => finale && w !== null && w !== team;
  const cols = "grid grid-cols-[24vw_18vw_24vw] items-center gap-x-[1vw]";
  // A full game has 8 rows; keep them shorter so the wall fits a 16:9 screen.
  const tight = played.length > 5;

  // The closing shot: the winner's name moves from its column to the centre (not on a draw).
  const rootRef = useRef<HTMLDivElement>(null);
  const nameRefs = [useRef<HTMLParagraphElement>(null), useRef<HTMLParagraphElement>(null)];
  const centered = w !== null && t >= centerAt;
  const [fly, setFly] = useState<{ x: number; y: number; w: number; h: number; dx: number; dy: number } | null>(null);
  const [landed, setLanded] = useState(false);
  useLayoutEffect(() => {
    if (!centered || fly || w === null) return;
    const root = rootRef.current?.getBoundingClientRect();
    const name = nameRefs[w].current?.getBoundingClientRect();
    if (!root || !name) return;
    const x = name.left - root.left;
    const y = name.top - root.top;
    setFly({ x, y, w: name.width, h: name.height, dx: root.width / 2 - (x + name.width / 2), dy: root.height * 0.46 - (y + name.height / 2) });
  }, [centered, fly, w, nameRefs]);
  useEffect(() => {
    if (!fly) return;
    const id = setTimeout(() => setLanded(true), 40);
    return () => clearTimeout(id);
  }, [fly]);

  const head = (team: TeamIndex) => {
    const c = view.teams[team].color;
    return (
      <div className="relative transition-all duration-700" style={{ opacity: dim(team) ? 0.4 : 1, filter: dim(team) ? "grayscale(0.8)" : "none" }}>
        <p
          ref={nameRefs[team]}
          className={`relative flex ${tight ? "h-[8vh] text-[3vw]" : "h-[10vh] text-[3.4vw]"} items-center justify-center leading-none font-black transition-all duration-700`}
          style={{ color: c, textShadow: "0 0.4vh 1.5vh rgb(0 0 0 / 0.5)", visibility: fly && w === team ? "hidden" : "visible" }}
        >
          {view.teams[team].name}
        </p>
      </div>
    );
  };

  const cell = (v: number | null, team: TeamIndex, leads: boolean) => {
    const c = view.teams[team].color;
    return (
      <div className="flex justify-center transition-opacity duration-700" style={{ opacity: dim(team) ? 0.45 : 1 }}>
        <span
          className={`flex ${tight ? "h-[4.4vh] text-[2.1vw]" : "h-[5.4vh] text-[2.6vw]"} w-[7vw] items-center justify-center rounded-[0.4vw] leading-none font-black tabular-nums`}
          style={
            v === null
              ? { background: "rgb(255 255 255 / 0.03)", color: "rgb(255 255 255 / 0.12)" }
              : leads
                ? { background: c, color: "#0a1840", boxShadow: `0 0 2.4vh ${c}99` }
                : { background: "#020817", color: v ? "#fff" : "rgb(255 255 255 / 0.3)", boxShadow: `inset 0 0 0 0.2vh ${c}55` }
          }
        >
          {v === null ? "–" : v}
        </span>
      </div>
    );
  };

  return (
    <div ref={rootRef} className="relative flex h-full flex-col items-center overflow-hidden pt-[4vh] pb-[4vh] text-center" style={{ background: "radial-gradient(70% 55% at 50% 0%, #1b2f7a, transparent 70%), linear-gradient(180deg, #081236, #030716)" }}>
      <div className="sb-beam" style={{ right: "6vw", ["--from" as string]: "20deg", ["--to" as string]: "6deg" }} />
      <div className="sb-beam" style={{ left: "6vw", ["--from" as string]: "-20deg", ["--to" as string]: "-6deg", animationDelay: "-3s" }} />

      <Marquee className="gs-in z-10">
        <p className="px-[3vw] py-[1.4vh] text-[2.2vw] leading-none font-black text-white">
          <span style={{ color: GOLD }}>
            <bdi dir="ltr">90+</bdi>
          </span>{" "}
          · النتيجة النهائية
        </p>
      </Marquee>

      {/* the scoreboard wall */}
      <div
        className="flex w-full flex-1 items-center justify-center"
        style={{ transition: "opacity 0.9s ease, filter 0.9s ease, transform 1.1s cubic-bezier(0.7, 0, 0.2, 1)", opacity: landed ? 0.12 : 1, filter: landed ? "blur(0.4vw)" : "none", transform: landed ? "scale(0.92) translateY(4vh)" : "none" }}
      >
      <div className={`gs-in relative z-10 ${tight ? "mt-[2vh]" : "mt-[3vh]"} flex flex-col gap-[0.9vh] rounded-[1vw] px-[1.6vw] pt-[2.4vh] pb-[1.8vh]`} style={{ animationDelay: "0.5s", background: "linear-gradient(180deg, rgb(13 31 82 / 0.85), rgb(4 10 31 / 0.92))", boxShadow: `inset 0 0 0 0.25vh ${GOLD}66, 0 3vh 8vh -2vh rgb(0 0 0 / 0.9)` }}>
        <div className={cols}>
          {head(0)}
          <p className="text-[1.2vw] font-black tracking-wide" style={{ color: GOLD }}>
            الفقرات
          </p>
          {head(1)}
        </div>
        <div className={`mt-[0.8vh] flex flex-col ${tight ? "gap-[0.4vh]" : "gap-[0.7vh]"}`}>
          {played.map((id, i) => {
            const on = i < shown;
            const p = s.bySub[id] ?? [0, 0];
            const lead = p[0] === p[1] ? null : p[0] > p[1] ? 0 : 1;
            const Icon = SUB_THEME[id].icon;
            return (
              <div key={`${id}-${on}`} className={`${cols} rounded-[0.5vw] py-[0.4vh] ${on ? "sb-row" : ""}`} style={{ background: on ? "#0c1c4c" : "#071233" }}>
                {cell(on ? p[0] : null, 0, on && lead === 0)}
                <span className={`flex items-center justify-center gap-[0.6vw] text-[1.25vw] font-black whitespace-nowrap ${on ? "text-white" : "text-white/20"}`}>
                  <span className="flex size-[3.6vh] items-center justify-center rounded-full" style={on ? { background: `linear-gradient(180deg, #ffe08a, ${GOLD})`, color: "#2a1a00" } : { background: "rgb(255 255 255 / 0.05)" }}>
                    <Icon className="size-[2vh]" strokeWidth={2.2} />
                  </span>
                  {SUB_NAMES[id]}
                </span>
                {cell(on ? p[1] : null, 1, on && lead === 1)}
              </div>
            );
          })}
        </div>
        {/* totals */}
        <div className={`${cols} mt-[1.2vh] border-t-[0.3vh] pt-[1.6vh]`} style={{ borderColor: `${GOLD}66` }}>
          {TEAMS.map((team) => {
            const c = view.teams[team].color;
            const el = (
              <div key={team} className="flex justify-center transition-opacity duration-700" style={{ opacity: dim(team) ? 0.45 : 1 }}>
                <span
                  key={totals[team]}
                  className={`sb-tick flex ${tight ? "h-[9.5vh] text-[8vh]" : "h-[12vh] text-[10vh]"} min-w-[11vw] items-center justify-center rounded-[0.7vw] px-[1.5vw] leading-none font-black tabular-nums ${lit(team) ? "sb-glow" : ""}`}
                  style={lit(team) ? { background: c, color: "#0a1840", boxShadow: `0 0 6vh ${c}` } : { background: "#020817", color: "#fff", boxShadow: `inset 0 0 0 0.35vh ${c}`, textShadow: `0 0 2vh ${c}` }}
                >
                  {totals[team]}
                </span>
              </div>
            );
            return team === 0 ? (
              <span key="row" className="contents">
                {el}
                <p className="text-[2vw] font-black" style={{ color: GOLD }}>
                  المجموع
                </p>
              </span>
            ) : (
              el
            );
          })}
        </div>
      </div>
      </div>

      {/* the winner, centre stage */}
      {fly && w !== null && (
        <>
          <p
            className={`pointer-events-none absolute z-30 flex items-center justify-center leading-none font-black whitespace-nowrap ${tight ? "text-[3vw]" : "text-[3.4vw]"}`}
            style={{
              left: fly.x,
              top: fly.y,
              width: fly.w,
              height: fly.h,
              color: view.teams[w].color,
              textShadow: "0 0.6vh 2vh rgb(0 0 0 / 0.6)",
              transition: "transform 1.1s cubic-bezier(0.7, 0, 0.2, 1)",
              transform: landed ? `translate(${fly.dx}px, ${fly.dy}px) scale(${tight ? 3 : 2.7})` : "none",
            }}
          >
            {view.teams[w].name}
          </p>
          {landed && (
            <div className="pointer-events-none absolute inset-x-0 z-30 flex flex-col items-center" style={{ top: "46%" }}>
              <div dir="ltr" className="flex w-full items-center justify-center" style={{ height: 0 }}>
                {[0, 1].map((k) => (
                  <span key={k} className="cs-line h-[0.5vh] w-[24vw] rounded-full" style={{ background: `linear-gradient(${k === 0 ? 90 : 270}deg, transparent, ${view.teams[w].color})`, transformOrigin: k === 0 ? "right" : "left", margin: k === 0 ? "0 22vw 0 0" : "0 0 0 22vw" }} />
                ))}
              </div>
              <p className="cs-up mt-[12vh] rounded-[0.6vw] px-[2vw] py-[0.8vh] text-[2.6vw] leading-none font-black text-[#0a1840] tabular-nums" style={{ background: view.teams[w].color }}>
                {s.scores[w]} {s.scores[w] === 1 ? "نقطة" : s.scores[w] === 2 ? "نقطتين" : s.scores[w] <= 10 ? "نقاط" : "نقطة"}
              </p>
            </div>
          )}
        </>
      )}
    </div>
  );
}
