"use client";

import { Ban, Pause, Trophy, X, Zap } from "lucide-react";
import { possessionRules } from "../../features/possession/logic";
import type { PossessionPublic } from "../../features/possession/types";
import type { PublicView, TeamIndex } from "../../shared/types";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useState } from "react";
import { useNow } from "../client";
import { fmtTime, secondsLeft } from "../kit";
import { useAnswerSound, useCountdownBeeps } from "../sound";

/** The game's own colour: pale sandstorm. Flags fly in each team's colour. */
const SAND = "#e6cf9f";
const NEON_TEXT = { backgroundImage: "linear-gradient(90deg, #f3e4c2, #c9a66b, #fbf3df, #c9a66b, #f3e4c2)", filter: "drop-shadow(0 0 1.6vh rgb(214 184 128 / 0.55))" };
const glass = (rim: string) => ({ background: "rgb(16 12 7 / 0.85)", border: `0.2vw solid ${rim}`, boxShadow: `0 0 4vh ${rim}77, inset 0 0 3vh ${rim}22` });

type Slot = PossessionPublic["lineup"][number][number];

/** الاستحواذ on the TV: each team's towers face each other; a flag in the team's colour flies on every tower its player has captured. */
export function PossessionDisplay({ view, state: s, offset }: { view: PublicView; state: PossessionPublic; offset: number }) {
  const now = useNow(s.timer.startedAt !== null || s.lastJudgement !== null || s.lastClaim !== null, offset);
  useCountdownBeeps(s.timer, now);
  useAnswerSound(s.lastJudgement?.at, s.lastJudgement?.correct);
  const claim = s.lastClaim && now - s.lastClaim.at < 2200 ? s.lastClaim : null;
  const miss = s.lastJudgement && !s.lastJudgement.correct && now - s.lastJudgement.at < 1500 ? s.lastJudgement : null;

  return (
    <div className="ps-bg absolute inset-0 overflow-hidden">
      {s.briefing ? (
        <Rules view={view} s={s} />
      ) : (
        <div className="relative flex h-full flex-col">
          <header className="pt-[3vh] text-center">
            <p className="tp-shimmer bg-clip-text text-[3.2vw] leading-none font-black text-transparent" style={NEON_TEXT}>
              الاستحواذ
            </p>
          </header>

          <div className="flex h-[22vh] flex-col items-center justify-center gap-[1.4vh] px-[10vw]">
            {s.status === "finished" ? (
              <Winner view={view} s={s} />
            ) : s.question && (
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
            <div className="pointer-events-none absolute bottom-[3vh] left-1/2 h-[16vh] w-[86vw] -translate-x-1/2 rounded-[50%] bg-amber-200/15 blur-[5vh]" aria-hidden />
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
  const over = s.status === "finished" && s.winner !== null;
  // After a wrong answer the question is the other team's: this side waits.
  const waiting = !over && (s.stage === "buzzing" || s.stage === "answering") && s.phase === "steal" && s.stealTeam !== team;
  // Game won: the losing side goes dark and grey.
  const lost = over && s.winner !== team;
  return (
    <div
      className={`relative flex flex-col items-center gap-[2vh] transition-all duration-1000 ${waiting ? "opacity-35" : ""}`}
      style={lost ? { filter: "grayscale(1) brightness(0.45)" } : over ? { filter: `drop-shadow(0 0 3vh ${color}66)` } : undefined}
    >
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

/** One player's tower: battlements in the team's colour, a pole, and a flag in the team's colour when captured. */
function Tower({ p, color, turn, raised, fell, miss }: { p: Slot; color: string; turn: boolean; raised: number | null; fell: number | null; miss: boolean }) {
  return (
    <div className="relative flex flex-col items-center" style={{ "--c": color } as React.CSSProperties}>
      {p.banned && (
        <div className="tv-pop absolute top-[14vh] z-10 flex size-[9vh] items-center justify-center rounded-full border-[0.4vh] border-rose-400 bg-[#120509]" style={{ boxShadow: "0 0 4vh #fb7185" }}>
          <Ban className="size-[6vh] text-rose-400" strokeWidth={2.6} />
        </div>
      )}
      {raised && <div key={raised} className="ps-beam pointer-events-none absolute bottom-[6vh] left-1/2 h-[46vh] w-[7vh] -translate-x-1/2 origin-bottom rounded-full blur-[1vh]" style={{ background: `linear-gradient(to top, ${color}b3, transparent)` }} aria-hidden />}
      <svg
        viewBox="0 0 136 270"
        className={`h-[40vh] w-auto transition-opacity duration-500 ${turn ? "ps-turn" : ""} ${p.banned ? "opacity-35" : ""}`}
        style={turn ? undefined : { filter: p.marked ? `drop-shadow(0 0 2.2vh ${color}59)` : "drop-shadow(0 1vh 1.4vh rgb(0 0 0 / 0.6))" }}
      >
        <defs>
          {/* Sandstone lit from the left: front face, the shaded side, and the sunlit tops. */}
          <linearGradient id={`stone-${p.id}`} x1="0" x2="1">
            <stop offset="0" stopColor="#5b4a33" />
            <stop offset="0.35" stopColor="#8a7352" />
            <stop offset="1" stopColor="#4a3c29" />
          </linearGradient>
          <linearGradient id={`side-${p.id}`} x1="0" x2="1">
            <stop offset="0" stopColor="#2e2417" />
            <stop offset="1" stopColor="#1a140c" />
          </linearGradient>
          {/* Cloth folds: shade laid over the team's colour. */}
          <linearGradient id={`flag-${p.id}`} x1="0" x2="1">
            <stop offset="0" stopColor="#000" stopOpacity="0.5" />
            <stop offset="0.4" stopColor="#000" stopOpacity="0" />
            <stop offset="0.7" stopColor="#000" stopOpacity="0.3" />
            <stop offset="1" stopColor="#000" stopOpacity="0.2" />
          </linearGradient>
        </defs>
        <ellipse cx="68" cy="262" rx="60" ry="6" fill="#000" opacity="0.55" />
        {/* Pole, standing on the roof */}
        <rect x="65" y="10" width="3" height="118" fill={p.marked ? "#e6cf9f" : "#8c7a5c"} />
        <circle cx="66.5" cy="10" r="3" fill={p.marked ? "#f3e4c2" : "#a58b63"} />
        {/* Flag */}
        {p.marked && (
          <g key={raised ?? "up"} className={raised ? "ps-raise" : undefined} style={{ "--drop": "90px" } as React.CSSProperties}>
            <g className="ps-wave" style={{ transformBox: "fill-box" }}>
              <path d="M68 18 C84 12 98 26 116 20 C112 30 114 42 118 52 C100 58 86 46 68 52 Z" fill={color} />
              <path d="M68 18 C84 12 98 26 116 20 C112 30 114 42 118 52 C100 58 86 46 68 52 Z" fill={`url(#flag-${p.id})`} />
              <path d="M68 18 C84 12 98 26 116 20" stroke="rgb(255 255 255 / 0.35)" strokeWidth="1" fill="none" />
            </g>
          </g>
        )}
        {!p.marked && fell && (
          <g key={fell} className="ps-fall" style={{ "--drop": "100px", transformBox: "fill-box", transformOrigin: "0 0" } as React.CSSProperties}>
            <path d="M68 18 C84 12 98 26 116 20 C112 30 114 42 118 52 C100 58 86 46 68 52 Z" fill={color} />
              <path d="M68 18 C84 12 98 26 116 20 C112 30 114 42 118 52 C100 58 86 46 68 52 Z" fill={`url(#flag-${p.id})`} />
          </g>
        )}
        {/* Body: side face, then front face with stone courses */}
        <path d="M96 150 L110 142 L116 248 L102 256 Z" fill={`url(#side-${p.id})`} />
        {[160, 174, 188, 202, 216, 230, 244].map((y) => (
          <path key={`s${y}`} d={`M${96 + (y - 150) * 0.057} ${y} L${110 + (y - 150) * 0.057} ${y - 8}`} stroke="rgb(0 0 0 / 0.35)" strokeWidth="1" />
        ))}
        <path d="M24 150 H96 L102 256 H18 Z" fill={`url(#stone-${p.id})`} />
        {[162, 176, 190, 204, 218, 232, 246].map((y) => (
          <path key={y} d={`M${24 - (y - 150) * 0.057} ${y} H${96 + (y - 150) * 0.057}`} stroke="rgb(0 0 0 / 0.33)" strokeWidth="1.2" />
        ))}
        {[150, 162, 176, 190, 204, 218, 232, 246].map((y, k) =>
          (k % 2 ? [44, 68, 88] : [34, 56, 78]).map((x) => <path key={`${y}-${x}`} d={`M${x} ${y} v${y === 246 ? 10 : y === 150 ? 12 : 14}`} stroke="rgb(0 0 0 / 0.27)" strokeWidth="1.2" />),
        )}
        <path d="M96 150 L102 256" stroke="rgb(255 240 210 / 0.12)" strokeWidth="1" />
        {/* Battlements: side, roof tops (sunlit), then the front */}
        <path d="M102 128 L116 120 L116 142 L102 150 Z" fill={`url(#side-${p.id})`} />
        <path d="M32 138 L46 130 L58 130 L44 138 Z M76 138 L90 130 L102 130 L88 138 Z" fill="#6b583c" />
        <path d="M18 128 L32 120 L46 120 L32 128 Z M44 128 L58 120 L90 120 L76 128 Z M88 128 L102 120 L116 120 L102 128 Z" fill="#b89c70" />
        <path d="M18 128 h14 v10 h12 v-10 h32 v10 h12 v-10 h14 v22 H18 Z" fill={`url(#stone-${p.id})`} />
        <path d="M18 150 H102" stroke="rgb(0 0 0 / 0.45)" strokeWidth="2" />
        {/* Window: always dark; the flag alone shows the mark */}
        <path d="M53 216 v-20 a7 7 0 0 1 14 0 v20 Z" fill="#0a0704" />
        <path d="M67 216 v-20 l3 -2 v20 Z" fill="#1a140c" />
        {/* Ground line in the team's colour */}
        <path d="M14 256 H106 L120 248 V252 L106 260 H14 Z" fill={color} opacity="0.85" />
      </svg>
      <span
        className="mt-[1vh] min-w-[10vw] rounded-[0.9vw] px-[1vw] py-[0.6vh] text-center text-[1.9vw] leading-tight font-black transition-colors duration-300"
        style={turn ? { background: color, color: "#04100a", boxShadow: `0 0 4vh ${color}` } : { background: "rgb(14 11 6 / 0.85)", border: `0.15vw solid ${color}66`, color: p.marked ? color : "#fff" }}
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

/** The middle: the answer timer while someone answers, the other team's window after a wrong answer, a pulsing bolt while the buzzers are open. */
function Core({ view, s, now }: { view: PublicView; s: PossessionPublic; now: number }) {
  const answering = s.stage === "answering" && s.responder;
  const stealing = s.stage === "buzzing" && s.phase === "steal" && s.stealTeam !== null;
  const counting = answering || stealing;
  const color = s.status === "finished" && s.winner !== null ? view.teams[s.winner].color : answering ? view.teams[s.responder!.team].color : stealing ? view.teams[s.stealTeam!].color : SAND;
  const sec = secondsLeft(s.timer, now);
  const total = s.timer.durationMs / 1000;
  const r = 44;
  const c = 2 * Math.PI * r;
  const frac = total > 0 ? Math.max(0, Math.min(1, sec / total)) : 0;
  const danger = counting && sec <= 3;
  const tone = danger ? "#fb7185" : color;
  return (
    <div className={`relative flex shrink-0 items-center justify-center self-end transition-all duration-500 ${counting ? "mb-[8vh] size-[36vh]" : "mb-[12vh] size-[24vh]"}`}>
      <svg viewBox="0 0 100 100" className="absolute inset-0 size-full -rotate-90" style={{ filter: `drop-shadow(0 0 2vh ${tone})` }}>
        <circle cx="50" cy="50" r={r} fill="#0c0905" stroke={`${tone}44`} strokeWidth={counting ? 8 : 6} />
        {counting && <circle cx="50" cy="50" r={r} fill="none" stroke={tone} strokeWidth="8" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - frac)} style={{ transition: "stroke-dashoffset 0.25s linear" }} />}
      </svg>
      {s.status === "finished" && s.winner !== null ? (
        <Trophy className="tv-pop relative size-[12vh]" style={{ color: view.teams[s.winner].color, filter: `drop-shadow(0 0 2.4vh ${view.teams[s.winner].color})` }} />
      ) : counting ? (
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

/** Game won: the winner's name where the question was. */
function Winner({ view, s }: { view: PublicView; s: PossessionPublic }) {
  if (s.winner === null) return <p className="text-[3.4vw] font-black text-white/70">انتهت اللعبة</p>;
  const color = view.teams[s.winner].color;
  return (
    <div className="tv-rise text-center">
      <p className="text-[5.4vw] leading-tight font-black" style={{ color, textShadow: `0 0 5vh ${color}` }}>
        فاز {view.teams[s.winner].name}
      </p>
    </div>
  );
}

/** The rules, on the TV before play starts, with the code players scan for their buzzers. */
function Rules({ view, s }: { view: PublicView; s: PossessionPublic }) {
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  return (
    <div className="relative flex h-full flex-col items-center justify-center gap-[4vh] px-[6vw]">
      <p className="tp-shimmer bg-clip-text text-[4.4vw] leading-none font-black text-transparent" style={NEON_TEXT}>
        قوانين الاستحواذ
      </p>
      <div className="flex w-full items-center gap-[3vw]">
        <ol className="flex flex-1 flex-col gap-[1.6vh]">
          {possessionRules(s.answerSec).map((r, i) => (
            <li key={i} className="tv-rise flex items-center gap-[1.4vw] rounded-[1vw] px-[1.8vw] py-[1.8vh]" style={{ animationDelay: `${0.1 + i * 0.1}s`, ...glass(`${SAND}88`) }}>
              <span className="flex size-[3.2vw] shrink-0 items-center justify-center rounded-[0.6vw] text-[1.8vw] font-black text-[#1a1309]" style={{ background: SAND }}>
                {i + 1}
              </span>
              <span className="text-[2.1vw] leading-snug font-bold">{r}</span>
            </li>
          ))}
        </ol>
        {origin && (
          <div className="tv-rise flex w-[22vw] shrink-0 flex-col items-center gap-[2vh] rounded-[1.4vw] px-[1.6vw] py-[3vh] text-center" style={{ animationDelay: "0.4s", ...glass(SAND) }}>
            <p className="text-[2.2vw] leading-tight font-black" style={{ color: SAND }}>
              زرّك على جوالك
            </p>
            <div className="rounded-[1vw] bg-[#f3e4c2] p-[1vw]">
              <QRCodeSVG value={`${origin}/buzz/${view.code}`} bgColor="#f3e4c2" fgColor="#1a1309" className="size-[15vw]" />
            </div>
            <p className="text-[1.6vw] leading-snug font-bold text-white/80">امسح الرمز واختر اسمك</p>
          </div>
        )}
      </div>
    </div>
  );
}
