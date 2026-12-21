"use client";

import { Ban, Pause, X, Zap } from "lucide-react";
import type { PossessionPublic } from "../../features/possession/types";
import type { PublicView, TeamIndex } from "../../shared/types";
import { useNow } from "../client";
import { fmtTime, secondsLeft } from "../kit";

const GREEN = "#4ade80";
/** The game's own colour: pale sandstorm. Green stays for the flags (the marks). */
const SAND = "#e6cf9f";
const NEON_TEXT = { backgroundImage: "linear-gradient(90deg, #f3e4c2, #c9a66b, #fbf3df, #c9a66b, #f3e4c2)", filter: "drop-shadow(0 0.4vh 0.6vh rgb(30 20 8 / 0.85)) drop-shadow(0 0 1.6vh rgb(214 184 128 / 0.5))" };
const glass = (rim: string) => ({ background: "rgb(40 31 19 / 0.82)", border: `0.2vw solid ${rim}`, boxShadow: `0 0 4vh ${rim}77, inset 0 0 3vh ${rim}22` });

type Slot = PossessionPublic["lineup"][number][number];

/** الاستحواذ on the TV: each team's towers face each other; a green flag flies on every tower its player has captured. */
export function PossessionDisplay({ view, state: s, offset }: { view: PublicView; state: PossessionPublic; offset: number }) {
  const now = useNow(s.timer.startedAt !== null || s.lastJudgement !== null || s.lastClaim !== null, offset);
  const claim = s.lastClaim && now - s.lastClaim.at < 2200 ? s.lastClaim : null;
  const miss = s.lastJudgement && !s.lastJudgement.correct && now - s.lastJudgement.at < 1500 ? s.lastJudgement : null;

  return (
    <div className="ps-bg absolute inset-0 overflow-hidden">
      {s.status === "finished" ? (
        <Final view={view} s={s} />
      ) : (
        <div className="relative flex h-full flex-col">
          <header className="pt-[3vh] text-center">
            <p className="tp-shimmer bg-clip-text text-[3.2vw] leading-none font-black text-transparent" style={NEON_TEXT}>
              الاستحواذ
            </p>
          </header>

          <div className="flex h-[22vh] flex-col items-center justify-center gap-[1.4vh] px-[10vw]">
            {s.question && (
              <div key={s.question} className="tv-rise w-full rounded-[2vw] px-[3vw] py-[2.4vh] text-center" style={glass(SAND)}>
                <p className="text-[2.7vw] leading-snug font-black">{s.question}</p>
                {s.answer && (
                  <p className="tv-rise mt-[1vh] text-[2.2vw] font-black" style={{ color: SAND, textShadow: `0 0 2vh ${SAND}` }}>
                    {s.answer}
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="relative flex flex-1 items-end justify-center gap-[3vw] pb-[7vh]">
            {/* Light pooling on the arena floor. */}
            <div className="pointer-events-none absolute bottom-[3vh] left-1/2 h-[16vh] w-[86vw] -translate-x-1/2 rounded-[50%] bg-amber-200/30 blur-[5vh]" aria-hidden />
            <Side view={view} s={s} team={0} claim={claim} miss={miss?.playerId ?? null} />
            <Core view={view} s={s} now={now} />
            <Side view={view} s={s} team={1} claim={claim} miss={miss?.playerId ?? null} />
          </div>
        </div>
      )}

      {s.status === "paused" && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-4 bg-[#0c0905]/85">
          <Pause className="size-[8vw]" />
          <p className="text-[4vw] font-black">متوقفة مؤقتًا</p>
        </div>
      )}
    </div>
  );
}

function Side({ view, s, team, claim, miss }: { view: PublicView; s: PossessionPublic; team: TeamIndex; claim: PossessionPublic["lastClaim"]; miss: string | null }) {
  const color = view.teams[team].color;
  // After a wrong answer the question is the other team's: this side waits.
  const waiting = (s.stage === "buzzing" || s.stage === "answering") && s.phase === "steal" && s.stealTeam !== team;
  return (
    <div className={`relative flex flex-col items-center gap-[2vh] transition-opacity duration-500 ${waiting ? "opacity-35" : ""}`}>
      <p className="text-[2.6vw] leading-none font-black" style={{ color, textShadow: `0 0 2.4vh ${color}` }}>
        {view.teams[team].name}
      </p>
      <div className="flex items-end gap-[1.2vw]">
        {s.lineup[team].map((p) => (
          <Tower
            key={p.id}
            p={p}
            color={color}
            turn={s.responder?.playerId === p.id && s.stage === "answering"}
            raised={claim?.kind === "self" && claim.by === p.id ? claim.at : null}
            fell={claim?.kind === "pull" && claim.from === p.id ? claim.at : null}
            miss={miss === p.id}
          />
        ))}
      </div>
    </div>
  );
}

/** One player's tower: battlements in the team's colour, a pole, and a green flag when captured. */
function Tower({ p, color, turn, raised, fell, miss }: { p: Slot; color: string; turn: boolean; raised: number | null; fell: number | null; miss: boolean }) {
  return (
    <div className="relative flex flex-col items-center" style={{ "--c": color } as React.CSSProperties}>
      {p.banned && (
        <div className="tv-pop absolute top-[14vh] z-10 flex size-[9vh] items-center justify-center rounded-full border-[0.4vh] border-rose-400 bg-[#120509]" style={{ boxShadow: "0 0 4vh #fb7185" }}>
          <Ban className="size-[6vh] text-rose-400" strokeWidth={2.6} />
        </div>
      )}
      {raised && <div key={raised} className="ps-beam pointer-events-none absolute bottom-[6vh] left-1/2 h-[46vh] w-[7vh] -translate-x-1/2 origin-bottom rounded-full bg-gradient-to-t from-green-400/70 to-transparent blur-[1vh]" aria-hidden />}
      <svg viewBox="0 0 120 260" className={`h-[40vh] w-auto transition-opacity duration-500 ${turn ? "ps-turn" : ""} ${p.banned ? "opacity-35" : ""}`} style={turn ? undefined : { filter: `drop-shadow(0 0 1.6vh ${p.marked ? GREEN + "99" : color + "55"})` }}>
        <defs>
          <linearGradient id={`stone-${p.id}`} x1="0" x2="1">
            <stop offset="0" stopColor="#2a2115" />
            <stop offset="0.45" stopColor="#4a3c27" />
            <stop offset="1" stopColor="#1f180e" />
          </linearGradient>
          <linearGradient id={`flag-${p.id}`} x1="0" x2="1" y1="0" y2="1">
            <stop offset="0" stopColor="#dcfce7" />
            <stop offset="0.35" stopColor="#4ade80" />
            <stop offset="1" stopColor="#15803d" />
          </linearGradient>
        </defs>
        {/* Pole */}
        <rect x="57" y="8" width="5" height="116" rx="2.5" fill={p.marked ? "#d1fae5" : "#3f4b45"} />
        <circle cx="59.5" cy="8" r="5" fill={p.marked ? "#bbf7d0" : "#4b5852"} />
        {/* Flag */}
        {p.marked && (
          <g key={raised ?? "up"} className={raised ? "ps-raise" : undefined} style={{ "--drop": "90px" } as React.CSSProperties}>
            <g className="ps-wave" style={{ transformBox: "fill-box" }}>
              <path d="M62 14 C80 8 96 22 114 16 L114 52 C96 58 80 44 62 50 Z" fill={`url(#flag-${p.id})`} stroke="#bbf7d0" strokeWidth="1.5" />
            </g>
          </g>
        )}
        {!p.marked && fell && (
          <g key={fell} className="ps-fall" style={{ "--drop": "100px", transformBox: "fill-box", transformOrigin: "0 0" } as React.CSSProperties}>
            <path d="M62 14 C80 8 96 22 114 16 L114 52 C96 58 80 44 62 50 Z" fill="#4ade80" />
          </g>
        )}
        {/* Battlements */}
        <path d="M18 124 h16 v12 h12 v-12 h28 v12 h12 v-12 h16 v26 H18 Z" fill={`url(#stone-${p.id})`} stroke={color} strokeWidth="2.5" />
        {/* Body */}
        <path d="M24 150 H96 L104 252 H16 Z" fill={`url(#stone-${p.id})`} stroke={color} strokeWidth="2.5" />
        <path d="M20 200 H100" stroke={color} strokeOpacity="0.35" strokeWidth="2" />
        {/* Window: glows green once captured */}
        <path d="M50 214 v-22 a10 10 0 0 1 20 0 v22 Z" fill={p.marked ? "#4ade80" : "#060402"} stroke={color} strokeWidth="2" style={p.marked ? { filter: "drop-shadow(0 0 6px #4ade80)" } : undefined} />
        <rect x="12" y="248" width="96" height="10" rx="3" fill={color} opacity="0.9" />
      </svg>
      <span
        className="mt-[1vh] min-w-[10vw] rounded-[0.9vw] px-[1vw] py-[0.6vh] text-center text-[1.9vw] leading-tight font-black transition-colors duration-300"
        style={turn ? { background: color, color: "#04100a", boxShadow: `0 0 4vh ${color}` } : { background: "rgb(38 29 18 / 0.85)", border: `0.15vw solid ${color}66`, color: p.marked ? "#bbf7d0" : "#fff" }}
      >
        {p.name}
      </span>
      {miss && (
        <div className="tv-flash pointer-events-none absolute inset-x-0 top-[10vh] flex justify-center">
          <div className="tv-pop flex size-[14vh] items-center justify-center rounded-[2.4vh] border-[0.5vh] border-rose-400 bg-[#120509]" style={{ boxShadow: "0 0 6vh #fb7185" }}>
            <X className="size-[10vh] text-rose-400" strokeWidth={3.4} />
          </div>
        </div>
      )}
    </div>
  );
}

/** The middle: the answer timer while someone answers, a pulsing bolt while the buzzers are open. */
function Core({ view, s, now }: { view: PublicView; s: PossessionPublic; now: number }) {
  const answering = s.stage === "answering" && s.responder;
  const color = answering ? view.teams[s.responder!.team].color : SAND;
  const sec = secondsLeft(s.timer, now);
  const total = s.timer.durationMs / 1000;
  const r = 44;
  const c = 2 * Math.PI * r;
  const frac = total > 0 ? Math.max(0, Math.min(1, sec / total)) : 0;
  const danger = answering && sec <= 3;
  const tone = danger ? "#fb7185" : color;
  return (
    <div className={`relative flex shrink-0 items-center justify-center self-end transition-all duration-500 ${answering ? "mb-[8vh] size-[36vh]" : "mb-[12vh] size-[24vh]"}`}>
      <svg viewBox="0 0 100 100" className="absolute inset-0 size-full -rotate-90" style={{ filter: `drop-shadow(0 0 2vh ${tone})` }}>
        <circle cx="50" cy="50" r={r} fill="#2a2115" stroke={`${tone}44`} strokeWidth={answering ? 8 : 6} />
        {answering && <circle cx="50" cy="50" r={r} fill="none" stroke={tone} strokeWidth="8" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - frac)} style={{ transition: "stroke-dashoffset 0.25s linear" }} />}
      </svg>
      {answering ? (
        <span className={`relative text-[18vh] leading-none font-black tabular-nums ${danger ? "tv-pulse text-rose-300" : "text-white"}`} style={{ textShadow: `0 0 4vh ${tone}` }}>
          {fmtTime(sec)}
        </span>
      ) : s.stage === "buzzing" ? (
        <Zap className="tv-pulse relative size-[11vh]" style={{ color: SAND, filter: `drop-shadow(0 0 2vh ${SAND})` }} fill={SAND} />
      ) : (
        <span className="relative text-[2vw] font-black text-white/60">
          <bdi>{s.round}</bdi>
        </span>
      )}
    </div>
  );
}

function Final({ view, s }: { view: PublicView; s: PossessionPublic }) {
  const w = s.winner;
  const color = w === null ? SAND : view.teams[w].color;
  return (
    <div className="relative flex h-full flex-col items-center justify-center gap-[3vh] text-center">
      <div className="pointer-events-none absolute top-1/2 left-1/2 size-[70vh] -translate-x-1/2 -translate-y-1/2 rounded-full blur-[10vh]" style={{ background: `${color}33` }} aria-hidden />
      <p className="tp-shimmer relative bg-clip-text text-[2.6vw] font-black text-transparent" style={NEON_TEXT}>
        الاستحواذ
      </p>
      <h1 className="tv-rise relative text-[6vw] leading-tight font-black" style={{ color, textShadow: `0 0 5vh ${color}` }}>
        {w === null ? "انتهت اللعبة" : view.teams[w].name}
      </h1>
      {w !== null && (
        <div className="relative flex items-end gap-[1.6vw]">
          {s.lineup[w].map((p) => (
            <Tower key={p.id} p={p} color={color} turn={false} raised={null} fell={null} miss={false} />
          ))}
        </div>
      )}
    </div>
  );
}
