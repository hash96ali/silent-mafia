"use client";

import { ArrowLeftRight, ArrowUpDown, Check, Pause, Trophy, X } from "lucide-react";
import type { LettersPublic } from "../../features/letters/types";
import type { PublicView, TeamIndex } from "../../shared/types";
import { useNow } from "../client";
import { fmtTime, secondsLeft } from "../kit";
import { BOARD_H, BOARD_W, HexBoard, LETTER_INKS } from "./lettersBoard";

const RAINBOW = "linear-gradient(90deg, #f472b6, #facc15, #4ade80, #22d3ee, #a78bfa, #f472b6)";

/** حروف on the TV: a bright honeycomb in the middle, the question beside it. */
export function LettersDisplay({ view, state: s, offset }: { view: PublicView; state: LettersPublic; offset: number }) {
  const now = useNow(s.timer.startedAt !== null || s.lastJudgement !== null, offset);
  const flash = s.lastJudgement && now - s.lastJudgement.at < 1600 ? s.lastJudgement : null;
  const showTimer = s.timer.startedAt !== null || (s.timer.remainingMs > 0 && s.timer.remainingMs < s.timer.durationMs);
  const side = s.stage !== "pick";

  return (
    <div className="lt-bg absolute inset-0 overflow-hidden">
      <Blobs />
      {s.status === "finished" ? (
        <Final view={view} s={s} />
      ) : (
        <div className="relative flex h-full flex-col">
          <header className="grid grid-cols-[1fr_auto_1fr] items-center gap-[2vw] px-[3vw] pt-[2.6vh]">
            <TeamScore view={view} s={s} team={0} />
            <div className="text-center">
              <p className="lt-shimmer bg-clip-text text-[3.4vw] leading-none font-black text-transparent" style={{ backgroundImage: RAINBOW }}>
                حروف
              </p>
              <p className="mt-[0.6vh] text-[1.5vw] font-bold text-white/85">
                اللوحة <bdi>{s.board}</bdi> <span className="text-white/45">من <bdi>{s.totalBoards}</bdi></span>
              </p>
            </div>
            <TeamScore view={view} s={s} team={1} />
          </header>

          <section className={`grid flex-1 items-center gap-[3vw] px-[3vw] pb-[3vh] ${side ? "grid-cols-[1fr_auto]" : "grid-cols-1"}`}>
            {side && <SidePanel view={view} s={s} now={now} showTimer={showTimer} />}
            <div className="flex flex-col items-center gap-[1.6vh]">
              <HexBoard
                cells={s.cells}
                teams={view.teams}
                vertical={s.vertical}
                selected={s.cell}
                path={s.path}
                animated
                className="block drop-shadow-[0_2vh_4vh_rgb(0_0_0/0.45)] transition-all duration-700"
                style={{ height: side ? "76vh" : "74vh", aspectRatio: `${BOARD_W} / ${BOARD_H}` }}
              />
              {s.stage === "pick" && <PickerBar view={view} s={s} />}
            </div>
          </section>
        </div>
      )}

      {flash && <JudgementFlash key={flash.at} correct={flash.correct} color={view.teams[flash.team].color} />}

      {s.status === "paused" && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-4 bg-[#14114f]/85">
          <Pause className="size-[8vw]" />
          <p className="text-[4vw] font-black">متوقفة مؤقتًا</p>
        </div>
      )}
    </div>
  );
}

function Blobs() {
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden>
      <span className="lt-blob" style={{ background: "#ec4899", width: "26vw", height: "26vw", top: "-6vh", left: "-4vw" }} />
      <span className="lt-blob" style={{ background: "#22d3ee", width: "24vw", height: "24vw", bottom: "-8vh", right: "-3vw", animationDelay: "-5s" }} />
      <span className="lt-blob" style={{ background: "#facc15", width: "16vw", height: "16vw", top: "8vh", right: "18vw", opacity: 0.3, animationDelay: "-9s" }} />
      <span className="lt-blob" style={{ background: "#a3e635", width: "14vw", height: "14vw", bottom: "4vh", left: "22vw", opacity: 0.25, animationDelay: "-3s" }} />
    </div>
  );
}

function TeamScore({ view, s, team }: { view: PublicView; s: LettersPublic; team: TeamIndex }) {
  const color = view.teams[team].color;
  const answering = s.responder?.team === team && s.stage === "answering";
  const Arrow = team === s.vertical ? ArrowUpDown : ArrowLeftRight;
  return (
    <div
      className={`flex items-center justify-between gap-[1.4vw] rounded-[1.6vw] border-[0.25vw] px-[2vw] py-[1.4vh] transition-all ${team === 1 ? "flex-row-reverse" : ""}`}
      style={{
        borderColor: answering ? "#ffffff" : `${color}`,
        background: `linear-gradient(135deg, ${color}ee, ${color}99)`,
        boxShadow: answering ? `0 0 0 0.4vw ${color}66, 0 0 6vh ${color}` : `0 1.4vh 4vh ${color}55`,
        transform: answering ? "scale(1.04)" : undefined,
      }}
    >
      <div className={`min-w-0 ${team === 1 ? "text-end" : ""}`}>
        <p className="truncate text-[2.3vw] leading-tight font-black text-white drop-shadow">{view.teams[team].name}</p>
        <p className={`flex items-center gap-[0.5vw] text-[1.1vw] font-bold text-white/85 ${team === 1 ? "justify-end" : ""}`}>
          <Arrow className="size-[1.3vw]" strokeWidth={3} /> {team === s.vertical ? "من فوق لتحت" : "من اليمين لليسار"}
        </p>
      </div>
      <span key={s.scores[team]} className="tv-pop flex size-[6.4vw] shrink-0 items-center justify-center rounded-[1.2vw] bg-white text-[4.4vw] leading-none font-black tabular-nums" style={{ color }}>
        {s.scores[team]}
      </span>
    </div>
  );
}

function PickerBar({ view, s }: { view: PublicView; s: LettersPublic }) {
  const color = s.picker === null ? "#facc15" : view.teams[s.picker].color;
  return (
    <div key={`${s.picker}`} className="tv-rise flex items-center gap-[1vw] rounded-full px-[2vw] py-[1vh] text-[1.8vw] font-black" style={{ background: `${color}30`, border: `0.2vw solid ${color}`, color: "#fff" }}>
      <span className="text-white/70">يختار الحرف:</span>
      <span style={{ color }}>{s.picker === null ? "المقدّم" : view.teams[s.picker].name}</span>
    </div>
  );
}

function SidePanel({ view, s, now, showTimer }: { view: PublicView; s: LettersPublic; now: number; showTimer: boolean }) {
  const letter = s.cell !== null ? s.cells[s.cell]?.letter : "";
  const ink = s.cell !== null ? LETTER_INKS[s.cell % LETTER_INKS.length] : "#7c3aed";
  const winner = s.stage === "board-done" && s.boardWinner !== null ? s.boardWinner : null;
  if (winner !== null) return <BoardWon view={view} s={s} team={winner} />;
  const owner = s.cell !== null ? s.cells[s.cell]?.owner : null;
  return (
    <div key={s.cell ?? "none"} className="lt-in flex min-w-0 flex-col items-center gap-[2.4vh] text-center">
      <div className="relative">
        <svg viewBox="0 0 100 100" className="size-[17vh]">
          <polygon points="50,2 93,26 93,74 50,98 7,74 7,26" fill={owner != null ? view.teams[owner].color : "#fde047"} stroke="#fff" strokeWidth="4" />
          <text x="50" y="54" textAnchor="middle" dominantBaseline="middle" fontSize="58" fontWeight="900" fill={owner != null ? "#fff" : ink} style={{ fontFamily: "inherit" }}>
            {letter}
          </text>
        </svg>
      </div>

      {s.question ? (
        <p key={s.question} className="tv-rise max-w-[50vw] rounded-[1.6vw] bg-white px-[2.4vw] py-[2.4vh] text-[2.6vw] leading-snug font-black text-[#2e1065] shadow-[0_2vh_5vh_rgb(0_0_0/0.35)]">
          {s.question}
        </p>
      ) : (
        <p className="tv-pulse text-[2.2vw] font-bold text-white/75">استعدوا للسؤال…</p>
      )}

      {s.stage === "buzzing" && (
        <p className="tv-pulse lt-shimmer bg-clip-text text-[3.2vw] font-black text-transparent" style={{ backgroundImage: RAINBOW }}>
          اضغطوا الآن!
        </p>
      )}

      {s.stage === "answering" && s.responder && (
        <div
          key={`${s.responder.team}-${s.responder.playerName}`}
          className="tv-pop rounded-[1.6vw] px-[3vw] py-[1.6vh] text-[2.6vw] font-black text-white"
          style={{ background: view.teams[s.responder.team].color, boxShadow: `0 0 6vh ${view.teams[s.responder.team].color}` }}
        >
          يجاوب: {view.teams[s.responder.team].name}
          {s.responder.playerName && <span className="text-white/85"> · {s.responder.playerName}</span>}
        </div>
      )}

      {s.answer && (
        <div key={s.answer} className="tv-rise rounded-[1.6vw] border-[0.25vw] border-emerald-300 bg-emerald-500/25 px-[3vw] py-[1.4vh]">
          <p className="text-[1.3vw] font-bold text-emerald-200">الإجابة</p>
          <p className="text-[3vw] leading-tight font-black">{s.answer}</p>
        </div>
      )}

      {s.stage === "cell-done" && (
        <p className="tv-rise text-[2.2vw] font-black" style={{ color: owner != null ? view.teams[owner].color : "#e9d5ff", textShadow: "0 0.3vh 1vh rgb(0 0 0 / 0.4)" }}>
          {owner != null ? `«${letter}» صار لـ ${view.teams[owner].name}` : `«${letter}» تبقى فاضية`}
        </p>
      )}

      {showTimer && s.stage !== "cell-done" && <Ring sec={secondsLeft(s.timer, now)} total={s.timer.durationMs / 1000} />}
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
        <div className="tv-pop flex size-[18vh] items-center justify-center rounded-full border-[0.4vw] border-white" style={{ background: color, boxShadow: `0 0 8vh ${color}` }}>
          <Trophy className="size-[10vh] text-white" strokeWidth={2.4} />
        </div>
      </div>
      <p className="text-[2vw] font-bold text-white/80">
        وصّل {s.vertical === team ? "من فوق لتحت" : "من اليمين لليسار"}!
      </p>
      <h2 className="tv-rise text-[4.6vw] leading-tight font-black" style={{ color: "#fff", textShadow: `0 0 4vh ${color}, 0 0.4vh 0 ${color}` }}>
        {view.teams[team].name}
      </h2>
      <p className="tv-rise rounded-full bg-white px-[2.4vw] py-[0.8vh] text-[2vw] font-black" style={{ color, animationDelay: "0.2s" }}>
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
      <svg viewBox="0 0 100 100" className="size-full -rotate-90">
        <circle cx="50" cy="50" r={r} fill="rgb(255 255 255 / 0.12)" stroke="rgb(255 255 255 / 0.18)" strokeWidth="9" />
        <circle cx="50" cy="50" r={r} fill="none" stroke={danger ? "#fb7185" : "#facc15"} strokeWidth="9" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - frac)} style={{ transition: "stroke-dashoffset 0.25s linear" }} />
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
      <div className="tv-pop flex size-[24vh] items-center justify-center rounded-full border-[0.6vh] border-white" style={{ background: correct ? "#22c55e" : "#f43f5e", boxShadow: `0 0 0 1.2vh ${color}, 0 0 10vh ${correct ? "#4ade80" : "#fb7185"}` }}>
        {correct ? <Check className="size-[15vh] text-white" strokeWidth={3.4} /> : <X className="size-[15vh] text-white" strokeWidth={3.4} />}
      </div>
    </div>
  );
}

/** A slow ring of coloured hexagons behind the final result. No falling confetti. */
function HexHalo() {
  const colors = ["#f472b6", "#facc15", "#4ade80", "#22d3ee", "#a78bfa", "#fb923c"];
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
              <polygon points="50,2 93,26 93,74 50,98 7,74 7,26" fill={colors[i % colors.length]} />
            </svg>
          );
        })}
      </div>
    </div>
  );
}

function Final({ view, s }: { view: PublicView; s: LettersPublic }) {
  const w: TeamIndex | null = s.scores[0] === s.scores[1] ? null : s.scores[0] > s.scores[1] ? 0 : 1;
  const color = w === null ? "#facc15" : view.teams[w].color;
  return (
    <div className="relative flex h-full flex-col items-center justify-center gap-[3vh] text-center">
      <HexHalo />
      <p className="lt-shimmer relative bg-clip-text text-[2.6vw] font-black text-transparent" style={{ backgroundImage: RAINBOW }}>
        حروف · النتيجة النهائية
      </p>
      <Trophy className="tv-pop relative size-[15vh]" style={{ color, filter: `drop-shadow(0 0 3vh ${color})` }} />
      <h1 className="tv-rise relative text-[6vw] leading-tight font-black text-white" style={{ textShadow: `0 0 5vh ${color}, 0 0.6vh 0 ${color}` }}>
        {w === null ? "تعادل!" : view.teams[w].name}
      </h1>
      <div className="relative flex items-center gap-[3vw]">
        {([0, 1] as TeamIndex[]).map((t) => (
          <div key={t} className="flex flex-col items-center gap-[1vh]">
            <span className="flex size-[13vh] items-center justify-center rounded-[2vh] text-[7vh] font-black text-white tabular-nums" style={{ background: view.teams[t].color, boxShadow: `0 0 5vh ${view.teams[t].color}` }}>
              {s.scores[t]}
            </span>
            <span className="text-[1.6vw] font-bold">
              {view.teams[t].name}
            </span>
          </div>
        ))}
      </div>
      <p className="relative text-[1.4vw] text-white/60">لوحات</p>
    </div>
  );
}
