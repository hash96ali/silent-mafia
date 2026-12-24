"use client";

import { Check, Pause, Trophy, X } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useState } from "react";
import { lettersRules } from "../../features/letters/logic";
import type { LettersPublic } from "../../features/letters/types";
import type { PublicView, TeamIndex } from "../../shared/types";
import { useNow } from "../client";
import { fmtTime, secondsLeft } from "../kit";
import { BOARD_H, BOARD_W, HexBoard, NEON } from "./lettersBoard";
import { useAnswerSound, useCountdownBeeps } from "../sound";

/** The title and highlights: a fuchsia-to-sky neon sweep. */
const NEON_SWEEP = "linear-gradient(90deg, #f0abfc, #a855f7, #38bdf8, #a855f7, #f0abfc)";
const NEON_TEXT = { backgroundImage: NEON_SWEEP, filter: "drop-shadow(0 0 1.6vh rgb(217 70 239 / 0.6))" };
/** Dark glass panel with a neon rim. */
const glass = (rim: string) => ({ background: "rgb(16 10 30 / 0.85)", border: `0.15vw solid ${rim}`, boxShadow: `0 0 4vh ${rim}55, inset 0 0 3vh ${rim}22` });

/** حروف on the TV: a neon game-show stage, the honeycomb in the middle and the question beside it. */
export function LettersDisplay({ view, state: s, offset }: { view: PublicView; state: LettersPublic; offset: number }) {
  const now = useNow(s.timer.startedAt !== null || s.lastJudgement !== null, offset);
  useCountdownBeeps(s.timer, now);
  useAnswerSound(s.lastJudgement?.at, s.lastJudgement?.correct);
  const flash = s.lastJudgement && now - s.lastJudgement.at < 1600 ? s.lastJudgement : null;
  const showTimer = s.timer.startedAt !== null || (s.timer.remainingMs > 0 && s.timer.remainingMs < s.timer.durationMs);
  const side = s.stage !== "pick";

  return (
    <div className="lt-bg absolute inset-0 overflow-hidden">
      {s.status === "finished" ? (
        <Final view={view} s={s} />
      ) : s.briefing ? (
        <Rules view={view} s={s} />
      ) : (
        <div className="relative flex h-full flex-col">
          <header className="grid grid-cols-[1fr_auto_1fr] items-center gap-[2vw] px-[3vw] pt-[2.6vh]">
            <TeamScore view={view} s={s} team={0} />
            <div className="text-center">
              <p className="lt-shimmer bg-clip-text text-[3.4vw] leading-none font-black text-transparent" style={NEON_TEXT}>
                حروف
              </p>
              <p className="mt-[0.6vh] text-[1.5vw] font-bold text-white/70">
                اللوحة <bdi>{s.board}</bdi> <span className="text-white/45">من <bdi>{s.totalBoards}</bdi></span>
              </p>
            </div>
            <TeamScore view={view} s={s} team={1} />
          </header>

          {/* The board stays in the middle: the letter and question to its right, the play's status to its left. */}
          <section className="grid flex-1 grid-cols-[1fr_auto_1fr] items-center gap-[2vw] px-[2vw] pb-[3vh]">
            <div className="flex min-w-0 justify-center">{side && <QuestionSide view={view} s={s} />}</div>
            <div className="relative flex flex-col items-center gap-[1.6vh]">
              {/* Light pooling on the floor under the board. */}
              <div className="pointer-events-none absolute bottom-[2vh] left-1/2 h-[16vh] w-[90%] -translate-x-1/2 rounded-[50%] bg-[#a855f7]/30 blur-[5vh]" aria-hidden />
              <HexBoard
                cells={s.cells}
                teams={view.teams}
                vertical={s.vertical}
                selected={s.cell}
                path={s.path}
                animated
                className="relative block transition-all duration-700"
                style={{
                  height: "69vh",
                  aspectRatio: `${BOARD_W} / ${BOARD_H}`,
                  // Tipped back a little, like a lit stage floor.
                  transform: "perspective(1800px) rotateX(14deg)",
                  transformOrigin: "50% 65%",
                  filter: "drop-shadow(0 3vh 3vh rgb(0 0 0 / 0.7))",
                }}
              />
              {s.stage === "pick" && <PickerBar view={view} s={s} />}
            </div>
            <div className="flex min-w-0 justify-center">{side && <StatusSide view={view} s={s} now={now} showTimer={showTimer} />}</div>
          </section>
        </div>
      )}

      {flash && <JudgementFlash key={flash.at} correct={flash.correct} color={view.teams[flash.team].color} />}

      {s.status === "paused" && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-4 bg-[#07040f]/85">
          <Pause className="size-[8vw]" />
          <p className="text-[4vw] font-black">متوقفة مؤقتًا</p>
        </div>
      )}
    </div>
  );
}

/** The rules before play, with the code players scan for their buzzers. */
function Rules({ view, s }: { view: PublicView; s: LettersPublic }) {
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  return (
    <div className="relative flex h-full flex-col items-center justify-center gap-[4vh] px-[5vw]">
      <p className="lt-shimmer bg-clip-text text-[4.4vw] leading-none font-black text-transparent" style={NEON_TEXT}>
        قوانين حروف
      </p>
      <div className="flex w-full items-center gap-[3vw]">
        <ol className="flex flex-1 flex-col gap-[2.6vh]">
          {lettersRules().map((r, i) => (
            <li key={i} className="tv-rise flex items-center gap-[1.4vw] rounded-[1vw] px-[2vw] py-[2.6vh]" style={{ animationDelay: `${0.1 + i * 0.1}s`, ...glass("#a855f788") }}>
              <span
                className="flex size-[3.6vw] shrink-0 items-center justify-center rounded-[0.7vw] text-[2vw] font-black text-[#07040f]"
                style={{ background: NEON.pick[0], boxShadow: `0 0 2vh ${NEON.glow}` }}
              >
                {i + 1}
              </span>
              <span className="text-[2.3vw] leading-snug font-bold">{r}</span>
            </li>
          ))}
        </ol>
        {origin && (
          <div className="tv-rise flex w-[22vw] shrink-0 flex-col items-center gap-[2vh] rounded-[1.4vw] px-[1.6vw] py-[3vh] text-center" style={{ animationDelay: "0.4s", ...glass(NEON.glow) }}>
            <p className="text-[2.2vw] leading-tight font-black" style={{ color: NEON.pick[0], textShadow: `0 0 2vh ${NEON.glow}` }}>
              زرّك على جوالك
            </p>
            <div className="rounded-[1vw] bg-white p-[1vw]" style={{ boxShadow: `0 0 4vh ${NEON.glow}` }}>
              <QRCodeSVG value={`${origin}/buzz/${view.code}`} bgColor="#ffffff" fgColor="#07040f" className="size-[15vw]" />
            </div>
            <p className="text-[1.6vw] leading-snug font-bold text-white/80">امسح الرمز واختر اسمك</p>
          </div>
        )}
      </div>
    </div>
  );
}

function TeamScore({ view, s, team }: { view: PublicView; s: LettersPublic; team: TeamIndex }) {
  const color = view.teams[team].color;
  const answering = s.responder?.team === team && s.stage === "answering";
  return (
    <div
      className={`flex items-center justify-between gap-[1.4vw] rounded-[1.6vw] border-[0.25vw] px-[2vw] py-[1.4vh] transition-all ${team === 1 ? "flex-row-reverse" : ""}`}
      style={{
        background: answering ? `${color}26` : "rgb(10 6 20 / 0.75)",
        borderColor: color,
        boxShadow: answering ? `0 0 0 0.3vw ${color}55, 0 0 7vh ${color}` : `0 0 3vh ${color}77, inset 0 0 3vh ${color}22`,
        transform: answering ? "scale(1.03)" : undefined,
      }}
    >
      <div className={`min-w-0 ${team === 1 ? "text-end" : ""}`}>
        <p className="truncate text-[2.8vw] leading-tight font-black" style={{ color, textShadow: `0 0 2vh ${color}88` }}>
          {view.teams[team].name}
        </p>
      </div>
      <span
        key={s.scores[team]}
        className="tv-pop flex size-[6.4vw] shrink-0 items-center justify-center rounded-[1.2vw] text-[4.4vw] leading-none font-black text-[#07040f] tabular-nums"
        style={{ background: color, boxShadow: `0 0 3vh ${color}` }}
      >
        {s.scores[team]}
      </span>
    </div>
  );
}

function PickerBar({ view, s }: { view: PublicView; s: LettersPublic }) {
  const color = s.picker === null ? NEON.pick[0] : view.teams[s.picker].color;
  return (
    <div key={`${s.picker}`} className="tv-rise flex items-center gap-[1vw] rounded-full px-[2vw] py-[1vh] text-[1.8vw] font-black" style={glass(color)}>
      <span className="text-white/60">يختار الحرف:</span>
      <span style={{ color, textShadow: `0 0 2vh ${color}` }}>{s.picker === null ? "المقدّم" : view.teams[s.picker].name}</span>
    </div>
  );
}

function QuestionSide({ view, s }: { view: PublicView; s: LettersPublic }) {
  const winner = s.stage === "board-done" && s.boardWinner !== null ? s.boardWinner : null;
  if (winner !== null) return <BoardWon view={view} s={s} team={winner} />;
  // The picked letter already glows on the board, so this side only carries the question once it's shown.
  if (!s.question) return null;
  return (
    <p key={s.question} className="tv-rise w-full rounded-[1.4vw] px-[1.8vw] py-[2.2vh] text-center text-[2.1vw] leading-snug font-black" style={glass("#d946ef")}>
      {s.question}
    </p>
  );
}

function StatusSide({ view, s, now, showTimer }: { view: PublicView; s: LettersPublic; now: number; showTimer: boolean }) {
  if (s.stage === "board-done") return null;
  const letter = s.cell !== null ? s.cells[s.cell]?.letter : "";
  const owner = s.cell !== null ? s.cells[s.cell]?.owner : null;
  return (
    <div className="flex min-w-0 flex-col items-center gap-[2.6vh] text-center">
      {showTimer && s.stage !== "cell-done" && <Ring sec={secondsLeft(s.timer, now)} total={s.timer.durationMs / 1000} />}

      {s.stage === "buzzing" && s.lastJudgement?.correct === false && (
        <p className="tv-rise text-[2vw] leading-snug font-black text-rose-300" style={{ textShadow: "0 0 2vh #fb7185" }}>
          أخطأ الفريقان
          <br />
          <span className="text-[1.6vw] text-rose-200/80">الحرف مستمر</span>
        </p>
      )}

      {s.stage === "buzzing" && (
        <p className="tv-pulse lt-shimmer bg-clip-text text-[3vw] font-black text-transparent" style={NEON_TEXT}>
          اضغطوا الآن!
        </p>
      )}

      {s.stage === "answering" && s.responder && (
        <div
          key={`${s.responder.team}-${s.responder.playerName}`}
          className="tv-pop rounded-[1.4vw] px-[2.4vw] py-[1.6vh] font-black"
          style={{ ...glass(view.teams[s.responder.team].color), color: view.teams[s.responder.team].color, textShadow: `0 0 2.4vh ${view.teams[s.responder.team].color}` }}
        >
          <p className="text-[1.3vw] text-white/60">يجاوب</p>
          <p className="text-[2.6vw] leading-tight">{view.teams[s.responder.team].name}</p>
          {s.responder.playerName && <p className="text-[1.6vw] text-white/80">{s.responder.playerName}</p>}
        </div>
      )}

      {s.answer && (
        <div key={s.answer} className="tv-rise rounded-[1.4vw] px-[2.4vw] py-[1.4vh]" style={glass("#34d399")}>
          <p className="text-[1.3vw] font-bold text-emerald-300">الإجابة</p>
          <p className="text-[2.6vw] leading-tight font-black">{s.answer}</p>
        </div>
      )}

      {/* A won letter speaks for itself on the board; only a letter closed with no winner gets a line. */}
      {s.stage === "cell-done" && owner == null && (
        <p className="tv-rise text-[2vw] font-black text-violet-300" style={{ textShadow: "0 0 2vh #a855f7" }}>
          «{letter}» تبقى فاضية
        </p>
      )}
    </div>
  );
}

function BoardWon({ view, s, team }: { view: PublicView; s: LettersPublic; team: TeamIndex }) {
  const color = view.teams[team].color;
  return (
    <div className="lt-in flex flex-col items-center gap-[3vh] text-center">
      <div className="relative flex size-[22vh] items-center justify-center" style={{ color }}>
        <span className="lt-ring" />
        <span className="lt-ring" style={{ animationDelay: "0.7s" }} />
        <span className="lt-ring" style={{ animationDelay: "1.4s" }} />
        <div className="tv-pop flex size-[18vh] items-center justify-center rounded-full border-[0.3vw]" style={{ background: "#0d0819", borderColor: color, boxShadow: `0 0 8vh ${color}, inset 0 0 4vh ${color}55` }}>
          <Trophy className="size-[10vh]" style={{ color, filter: `drop-shadow(0 0 1.6vh ${color})` }} strokeWidth={2.2} />
        </div>
      </div>
      <p className="text-[2vw] font-bold text-white/70">
        وصّل {s.vertical === team ? "من فوق لتحت" : "من اليمين لليسار"}!
      </p>
      <h2 className="tv-rise text-[3.8vw] leading-tight font-black" style={{ color, textShadow: `0 0 4vh ${color}` }}>
        {view.teams[team].name}
      </h2>
      <p className="tv-rise rounded-full px-[2.4vw] py-[0.8vh] text-[2vw] font-black text-white" style={{ ...glass(color), animationDelay: "0.2s" }}>
        فاز باللوحة <bdi>{s.board}</bdi>
      </p>
    </div>
  );
}

function Ring({ sec, total }: { sec: number; total: number }) {
  const r = 44;
  const c = 2 * Math.PI * r;
  const frac = total > 0 ? Math.max(0, Math.min(1, sec / total)) : 0;
  const danger = sec <= 5;
  return (
    <div className="relative size-[13vh]">
      <svg viewBox="0 0 100 100" className="size-full -rotate-90" style={{ filter: `drop-shadow(0 0 1.4vh ${danger ? "#fb7185" : NEON.glow})` }}>
        <circle cx="50" cy="50" r={r} fill="rgb(16 10 30 / 0.85)" stroke="rgb(168 85 247 / 0.25)" strokeWidth="9" />
        <circle cx="50" cy="50" r={r} fill="none" stroke={danger ? "#fb7185" : NEON.pick[0]} strokeWidth="9" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - frac)} style={{ transition: "stroke-dashoffset 0.25s linear" }} />
      </svg>
      <span className={`absolute inset-0 flex items-center justify-center text-[4.6vh] font-black tabular-nums ${danger ? "text-rose-300" : ""}`}>{fmtTime(sec)}</span>
    </div>
  );
}

function JudgementFlash({ correct, color }: { correct: boolean; color: string }) {
  return (
    <div
      className="tv-flash pointer-events-none absolute inset-0 z-10 flex items-center justify-center"
      style={{ background: correct ? "radial-gradient(circle, rgb(74 222 128 / 0.55), transparent 65%)" : "radial-gradient(circle, rgb(251 113 133 / 0.55), transparent 65%)" }}
    >
      <div
        className="tv-pop flex size-[24vh] items-center justify-center rounded-full border-[0.6vh]"
        style={{ background: "#0d0819", borderColor: correct ? "#4ade80" : "#fb7185", color: correct ? "#4ade80" : "#fb7185", boxShadow: `0 0 0 1.2vh ${color}55, 0 0 10vh ${correct ? "#4ade80" : "#fb7185"}, inset 0 0 5vh ${correct ? "#4ade8055" : "#fb718555"}` }}
      >
        {correct ? <Check className="size-[15vh]" strokeWidth={3.4} style={{ filter: "drop-shadow(0 0 1.6vh #4ade80)" }} /> : <X className="size-[15vh]" strokeWidth={3.4} style={{ filter: "drop-shadow(0 0 1.6vh #fb7185)" }} />}
      </div>
    </div>
  );
}

/** A ring of glowing neon hexagons behind the final result. No falling confetti. */
function HexHalo() {
  const colors = ["#f0abfc", "#a855f7", "#38bdf8", "#d946ef"];
  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden>
      <div className="relative h-full w-full">
        {Array.from({ length: 20 }, (_, i) => {
          const a = (i / 20) * Math.PI * 2;
          return (
            <svg
              key={i}
              viewBox="0 0 100 100"
              className="tv-pulse absolute size-[7vh]"
              style={{ left: `calc(50% + ${Math.cos(a) * 38}vw - 3.5vh)`, top: `calc(50% + ${Math.sin(a) * 42}vh - 3.5vh)`, opacity: 0.85, animationDuration: "2.4s", animationDelay: `${(i % 5) * -0.5}s` }}
            >
              <polygon points="50,6 89,28 89,72 50,94 11,72 11,28" fill="none" stroke={colors[i % colors.length]} strokeWidth="6" style={{ filter: `drop-shadow(0 0 6px ${colors[i % colors.length]})` }} />
            </svg>
          );
        })}
      </div>
    </div>
  );
}

function Final({ view, s }: { view: PublicView; s: LettersPublic }) {
  const w: TeamIndex | null = s.scores[0] === s.scores[1] ? null : s.scores[0] > s.scores[1] ? 0 : 1;
  const color = w === null ? NEON.pick[0] : view.teams[w].color;
  return (
    <div className="relative flex h-full flex-col items-center justify-center gap-[3vh] text-center">
      <HexHalo />
      <p className="lt-shimmer relative bg-clip-text text-[2.6vw] font-black text-transparent" style={NEON_TEXT}>
        حروف · النتيجة النهائية
      </p>
      <Trophy className="tv-pop relative size-[15vh]" style={{ color, filter: `drop-shadow(0 0 3vh ${color})` }} />
      <h1 className="tv-rise relative text-[6vw] leading-tight font-black" style={{ color, textShadow: `0 0 5vh ${color}` }}>
        {w === null ? "تعادل!" : view.teams[w].name}
      </h1>
      <div className="relative flex items-center gap-[3vw]">
        {([0, 1] as TeamIndex[]).map((t) => (
          <div key={t} className="flex flex-col items-center gap-[1vh]">
            <span className="flex size-[13vh] items-center justify-center rounded-[2vh] text-[7vh] font-black text-[#07040f] tabular-nums" style={{ background: view.teams[t].color, boxShadow: `0 0 5vh ${view.teams[t].color}` }}>
              {s.scores[t]}
            </span>
            <span className="text-[1.6vw] font-bold" style={{ color: view.teams[t].color }}>
              {view.teams[t].name}
            </span>
          </div>
        ))}
      </div>
      <p className="relative text-[1.4vw] text-white/60">لوحات</p>
    </div>
  );
}
