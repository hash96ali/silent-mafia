"use client";

import { Pause, Trophy, X } from "lucide-react";
import { top10Rules } from "../../features/top10/logic";
import type { Top10Public } from "../../features/top10/types";
import type { PublicView, TeamIndex } from "../../shared/types";
import { useNow } from "../client";
import { fmtTime, secondsLeft } from "../kit";
import { useAnswerSound, useCountdownBeeps } from "../sound";

const GREEN = "#34d399";
/** The title: a emerald-to-lime neon sweep. */
const NEON_TEXT = { backgroundImage: "linear-gradient(90deg, #6ee7b7, #a3e635, #34d399, #a3e635, #6ee7b7)", filter: "drop-shadow(0 0 1.6vh rgb(16 185 129 / 0.6))" };
/** Dark glass panel with a neon rim. */
const glass = (rim: string) => ({ background: "rgb(3 16 10 / 0.85)", border: `0.2vw solid ${rim}`, boxShadow: `0 0 4vh ${rim}88, inset 0 0 3vh ${rim}22` });

/** توب 10 on the TV: a lit answer board in the middle, two columns of 3D bars (1–5 and 6–10). */
export function Top10Display({ view, state: s, offset }: { view: PublicView; state: Top10Public; offset: number }) {
  const now = useNow(s.timer.startedAt !== null || s.lastJudgement !== null, offset);
  useCountdownBeeps(s.timer, now);
  useAnswerSound(s.lastJudgement?.at, s.lastJudgement?.timeout ? null : s.lastJudgement?.correct);
  const miss = s.lastJudgement && !s.lastJudgement.correct && now - s.lastJudgement.at < 1400 ? s.lastJudgement : null;
  /** The bar just found gets the reveal animation. */
  const fresh = s.lastJudgement?.correct && now - s.lastJudgement.at < 1500 ? s.lastJudgement.rank : null;

  return (
    <div className="tp-bg absolute inset-0 overflow-hidden">
      {s.status === "finished" ? (
        <Final view={view} s={s} />
      ) : s.briefing ? (
        <Rules s={s} />
      ) : (
        <div className="relative flex h-full flex-col">
          <header className="grid grid-cols-[1fr_auto_1fr] items-center gap-[2vw] px-[3vw] pt-[3.4vh]">
            <TeamScore view={view} s={s} team={0} />
            <div className="text-center">
              <p className="tp-shimmer bg-clip-text text-[3.4vw] leading-none font-black text-transparent" style={NEON_TEXT}>
                توب 10
              </p>
              <p className="mt-[0.8vh] text-[1.5vw] font-bold text-white/65">
                السؤال <bdi>{s.round}</bdi> <span className="text-white/45">من <bdi>{s.totalQuestions}</bdi></span>
              </p>
            </div>
            <TeamScore view={view} s={s} team={1} />
          </header>

          <div className="flex h-[13vh] items-center justify-center px-[6vw]">
            {s.question && (
              <p key={s.question} className="tv-rise text-center text-[2.6vw] leading-snug font-black" style={{ textShadow: "0 0 3vh rgb(16 185 129 / 0.5)" }}>
                {s.question}
              </p>
            )}
          </div>

          <Board view={view} s={s} fresh={fresh} />

          <div className="flex h-[12vh] items-center justify-center">{s.stage === "playing" && <TurnPill view={view} s={s} now={now} />}</div>
        </div>
      )}

      {miss && <MissFlash key={miss.at} color={view.teams[miss.team].color} />}

      {s.status === "paused" && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-4 bg-[#020b07]/85">
          <Pause className="size-[8vw]" />
          <p className="text-[4vw] font-black">متوقفة مؤقتًا</p>
        </div>
      )}
    </div>
  );
}

function TeamScore({ view, s, team }: { view: PublicView; s: Top10Public; team: TeamIndex }) {
  const color = view.teams[team].color;
  const turn = s.stage === "playing" && s.turn === team;
  return (
    <div
      className={`flex items-center justify-between gap-[1.4vw] rounded-[1.6vw] border-[0.25vw] px-[2vw] py-[1.4vh] transition-all duration-500 ${team === 1 ? "flex-row-reverse" : ""}`}
      style={{
        background: turn ? `${color}26` : "rgb(3 16 10 / 0.75)",
        borderColor: color,
        boxShadow: turn ? `0 0 0 0.3vw ${color}55, 0 0 7vh ${color}` : `0 0 3vh ${color}77, inset 0 0 3vh ${color}22`,
        transform: turn ? "scale(1.03)" : undefined,
      }}
    >
      <p className={`min-w-0 truncate text-[2.8vw] leading-tight font-black ${team === 1 ? "text-end" : ""}`} style={{ color, textShadow: `0 0 2vh ${color}88` }}>
        {view.teams[team].name}
      </p>
      <span
        key={s.scores[team]}
        className="tv-pop flex h-[11vh] min-w-[6.4vw] shrink-0 items-center justify-center rounded-[1.2vw] px-[0.6vw] text-[4.4vw] leading-none font-black text-[#050814] tabular-nums"
        style={{ background: color, boxShadow: `0 0 3vh ${color}` }}
      >
        {s.scores[team]}
      </span>
    </div>
  );
}

function Board({ view, s, fresh }: { view: PublicView; s: Top10Public; fresh: number | null }) {
  return (
    <div className="relative flex flex-1 items-start justify-center">
      {/* Light pooling on the floor under the board. */}
      <div className="pointer-events-none absolute bottom-[1vh] left-1/2 h-[14vh] w-[70vw] -translate-x-1/2 rounded-[50%] bg-emerald-500/25 blur-[5vh]" aria-hidden />
      <div
        className="tp-board relative grid w-[76vw] grid-flow-col grid-cols-2 grid-rows-5 gap-x-[2.1vw] gap-y-[1.7vh] rounded-[2vw] p-[1.6vw]"
        style={{ height: "52vh", transform: "perspective(2000px) rotateX(10deg)", transformOrigin: "50% 80%" }}
      >
        {s.answers.map((a) => (
          <Bar key={a.rank} a={a} color={a.team !== null ? view.teams[a.team].color : null} fresh={fresh === a.rank} />
        ))}
      </div>
    </div>
  );
}

function Bar({ a, color, fresh }: { a: Top10Public["answers"][number]; color: string | null; fresh: boolean }) {
  const shown = a.text !== null;
  return (
    <div
      className={`tp-bar relative flex items-center gap-[1.2vw] rounded-[1vw] ps-[1vw] pe-[1.2vw] ${color ? "tp-bar-on" : ""} ${fresh ? "tp-flip" : ""}`}
      style={color ? ({ "--c": color } as React.CSSProperties) : undefined}
    >
      <span className="tp-orb flex size-[8vh] shrink-0 items-center justify-center rounded-full text-[4.6vh] font-black text-[#03140c] tabular-nums">{a.rank}</span>
      <span className={`min-w-0 flex-1 truncate text-[2.4vw] font-black ${shown && !color ? "text-white/50" : "text-white"}`} style={color ? { textShadow: "0 0.3vh 0.8vh rgb(0 0 0 / 0.5)" } : undefined}>
        {a.text ?? ""}
      </span>
      {color && (
        <bdi dir="ltr" className="shrink-0 rounded-[0.7vw] bg-[#050814] px-[0.9vw] py-[0.3vh] text-[1.8vw] font-black tabular-nums" style={{ color }}>
          +{a.rank}
        </bdi>
      )}
    </div>
  );
}

function TurnPill({ view, s, now }: { view: PublicView; s: Top10Public; now: number }) {
  const color = view.teams[s.turn].color;
  const sec = secondsLeft(s.timer, now);
  const total = s.timer.durationMs / 1000;
  return (
    <div key={`${s.turn}-${s.round}`} className="tv-rise flex items-center gap-[1vw] rounded-full py-[0.8vh] ps-[2vw] pe-[0.8vh] text-[2vw] font-black" style={glass(color)}>
      <span className="text-white/60">الدور:</span>
      <span style={{ color, textShadow: `0 0 2vh ${color}` }}>{view.teams[s.turn].name}</span>
      <Ring sec={sec} total={total} color={color} />
    </div>
  );
}

function Ring({ sec, total, color }: { sec: number; total: number; color: string }) {
  const r = 42;
  const c = 2 * Math.PI * r;
  const frac = total > 0 ? Math.max(0, Math.min(1, sec / total)) : 0;
  const danger = sec <= 5;
  const tone = danger ? "#fb7185" : color;
  return (
    <div className="relative size-[8.6vh]">
      <svg viewBox="0 0 100 100" className="size-full -rotate-90" style={{ filter: `drop-shadow(0 0 1vh ${tone})` }}>
        <circle cx="50" cy="50" r={r} fill="#050814" stroke={`${tone}40`} strokeWidth="10" />
        <circle cx="50" cy="50" r={r} fill="none" stroke={tone} strokeWidth="10" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - frac)} style={{ transition: "stroke-dashoffset 0.25s linear" }} />
      </svg>
      <span className={`absolute inset-0 flex items-center justify-center text-[3.6vh] font-black tabular-nums ${danger ? "text-rose-300" : "text-white"}`}>{fmtTime(sec)}</span>
    </div>
  );
}

/** The rules, on the TV before play starts. */
function Rules({ s }: { s: Top10Public }) {
  return (
    <div className="relative flex h-full flex-col items-center justify-center gap-[4vh] px-[8vw]">
      <p className="tp-shimmer bg-clip-text text-[4.4vw] leading-none font-black text-transparent" style={NEON_TEXT}>
        قوانين توب 10
      </p>
      <ol className="flex w-full max-w-[76vw] flex-col gap-[1.6vh]">
        {top10Rules().map((r, i) => (
          <li key={i} className="tp-bar tv-rise flex items-center gap-[1.4vw] rounded-[1vw] px-[1.4vw] py-[1.6vh]" style={{ animationDelay: `${0.1 + i * 0.1}s` }}>
            <span className="tp-orb flex size-[3.4vw] shrink-0 items-center justify-center rounded-full text-[1.9vw] font-black text-[#03140c]">{i + 1}</span>
            <span className="text-[2.1vw] leading-snug font-bold">{r}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** A wrong answer or time running out: a big red X. */
function MissFlash({ color }: { color: string }) {
  return (
    <div className="tv-flash pointer-events-none absolute inset-0 z-10 flex items-center justify-center" style={{ background: "radial-gradient(circle, rgb(251 113 133 / 0.5), transparent 65%)" }}>
      <div
        className="tv-pop flex size-[26vh] items-center justify-center rounded-[4vh] border-[0.7vh]"
        style={{ background: "#120509", borderColor: "#fb7185", color: "#fb7185", boxShadow: `0 0 0 1.2vh ${color}55, 0 0 10vh #fb7185, inset 0 0 5vh #fb718555` }}
      >
        <X className="size-[18vh]" strokeWidth={3.6} style={{ filter: "drop-shadow(0 0 1.6vh #fb7185)" }} />
      </div>
    </div>
  );
}

function Final({ view, s }: { view: PublicView; s: Top10Public }) {
  const w: TeamIndex | null = s.scores[0] === s.scores[1] ? null : s.scores[0] > s.scores[1] ? 0 : 1;
  const color = w === null ? GREEN : view.teams[w].color;
  return (
    <div className="relative flex h-full flex-col items-center justify-center gap-[3vh] text-center">
      <div className="pointer-events-none absolute top-1/2 left-1/2 size-[70vh] -translate-x-1/2 -translate-y-1/2 rounded-full blur-[10vh]" style={{ background: `${color}33` }} aria-hidden />
      <p className="tp-shimmer relative bg-clip-text text-[2.6vw] font-black text-transparent" style={NEON_TEXT}>
        توب 10 · النتيجة النهائية
      </p>
      <Trophy className="tv-pop relative size-[15vh]" style={{ color, filter: `drop-shadow(0 0 3vh ${color})` }} />
      <h1 className="tv-rise relative text-[6vw] leading-tight font-black" style={{ color, textShadow: `0 0 5vh ${color}` }}>
        {w === null ? "تعادل!" : view.teams[w].name}
      </h1>
      <div className="relative flex items-center gap-[3vw]">
        {([0, 1] as TeamIndex[]).map((t) => (
          <div key={t} className="flex flex-col items-center gap-[1vh]">
            <span className="flex h-[13vh] min-w-[13vh] items-center justify-center rounded-[2vh] px-[2vh] text-[7vh] font-black text-[#050814] tabular-nums" style={{ background: view.teams[t].color, boxShadow: `0 0 5vh ${view.teams[t].color}` }}>
              {s.scores[t]}
            </span>
            <span className="text-[1.6vw] font-bold" style={{ color: view.teams[t].color }}>
              {view.teams[t].name}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
