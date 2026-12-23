"use client";

import { Check, Pause, Trophy, X } from "lucide-react";
import type { SinJeemPublic } from "../../features/sin-jeem/types";
import type { PublicView, TeamIndex } from "../../shared/types";
import { useNow } from "../client";
import { fmtTime, secondsLeft } from "../kit";
import { useAnswerSound, useCountdownBeeps } from "../sound";

/** سين جيم on the TV. */
export function SinJeemDisplay({ view, state: s, offset }: { view: PublicView; state: SinJeemPublic; offset: number }) {
  const now = useNow(s.timer.startedAt !== null || s.lastJudgement !== null, offset);
  useCountdownBeeps(s.timer, now);
  useAnswerSound(s.lastJudgement?.at, s.lastJudgement?.correct);
  const showTimer = s.timer.startedAt !== null || (s.timer.remainingMs > 0 && s.timer.remainingMs < s.timer.durationMs);
  const flash = s.lastJudgement && now - s.lastJudgement.at < 1600 ? s.lastJudgement : null;

  if (s.status === "finished") return <Victory view={view} s={s} />;

  return (
    <div className="flex h-full flex-col">
      {/* Scoreboard */}
      <header className="grid grid-cols-[1fr_auto_1fr] items-center gap-[2vw] px-[3vw] pt-[3vh]">
        <TeamScore view={view} s={s} team={0} />
        <div className="text-center">
          <p className="text-[1.4vw] font-bold text-amber-300">سين جيم</p>
          <p className="text-[2.2vw] font-black">
            الجولة {s.round} <span className="text-neutral-500">/ {s.totalRounds}</span>
          </p>
        </div>
        <TeamScore view={view} s={s} team={1} />
      </header>

      {/* Stage */}
      <section className="relative flex flex-1 flex-col items-center justify-center gap-[4vh] px-[6vw] text-center">
        {s.question ? (
          <p key={s.question} className="tv-rise max-w-[85vw] text-[4.2vw] leading-snug font-black">
            {s.question}
          </p>
        ) : (
          <p className="tv-pulse text-[3vw] font-bold text-neutral-400">استعدوا للسؤال…</p>
        )}

        {s.stage === "buzzing" && <p className="tv-pulse text-[3.2vw] font-black text-amber-300">اضغطوا الآن!</p>}

        {s.stage === "answering" && s.responder && (
          <div
            key={`${s.responder.team}-${s.responder.playerName}`}
            className="tv-pop rounded-[2vw] px-[4vw] py-[2vh] text-[3vw] font-black text-black"
            style={{ background: view.teams[s.responder.team].color, boxShadow: `0 0 60px ${view.teams[s.responder.team].color}` }}
          >
            {view.teams[s.responder.team].name}
            {s.responder.playerName && <span> · {s.responder.playerName}</span>}
          </div>
        )}

        {s.answer && (
          <div key={s.answer} className="tv-rise rounded-[2vw] border-2 border-emerald-400/60 bg-emerald-400/10 px-[4vw] py-[2vh]">
            <p className="text-[1.6vw] text-emerald-300">الإجابة</p>
            <p className="text-[3.6vw] font-black">{s.answer}</p>
          </div>
        )}

        {s.stage === "done" && (
          <p className="tv-rise text-[2.2vw] font-bold" style={{ color: s.roundWinner !== null ? view.teams[s.roundWinner].color : "#a3a3a3" }}>
            {s.roundWinner !== null ? `+${s.points} لـ ${view.teams[s.roundWinner].name}` : "لا نقاط في هذه الجولة"}
          </p>
        )}

        {showTimer && <BigTimer sec={secondsLeft(s.timer, now)} total={s.timer.durationMs / 1000} />}
      </section>

      {flash && <JudgementFlash key={flash.at} correct={flash.correct} color={view.teams[flash.team].color} />}

      {s.status === "paused" && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-4 bg-black/80">
          <Pause className="size-[8vw]" />
          <p className="text-[4vw] font-black">متوقفة مؤقتًا</p>
        </div>
      )}
    </div>
  );
}

function TeamScore({ view, s, team }: { view: PublicView; s: SinJeemPublic; team: TeamIndex }) {
  const color = view.teams[team].color;
  const answering = s.responder?.team === team && s.stage === "answering";
  return (
    <div
      className={`flex items-center justify-between gap-[2vw] rounded-[1.6vw] border-2 px-[2.4vw] py-[1.6vh] transition-all ${team === 1 ? "flex-row-reverse" : ""}`}
      style={{ borderColor: answering ? color : `${color}44`, background: `${color}${answering ? "30" : "14"}`, boxShadow: answering ? `0 0 40px ${color}88` : "none" }}
    >
      <span className="truncate text-[2.4vw] font-black" style={{ color }}>
        {view.teams[team].name}
      </span>
      <span key={s.scores[team]} className="tv-pop text-[5vw] leading-none font-black tabular-nums">
        {s.scores[team]}
      </span>
    </div>
  );
}

function BigTimer({ sec, total }: { sec: number; total: number }) {
  const r = 46;
  const c = 2 * Math.PI * r;
  const frac = total > 0 ? Math.max(0, Math.min(1, sec / total)) : 0;
  const danger = sec <= 5;
  return (
    <div className="relative size-[14vh]">
      <svg viewBox="0 0 100 100" className="size-full -rotate-90">
        <circle cx="50" cy="50" r={r} fill="none" stroke="rgb(255 255 255 / 0.1)" strokeWidth="7" />
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke={danger ? "#f43f5e" : "#fbbf24"}
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - frac)}
          style={{ transition: "stroke-dashoffset 0.25s linear" }}
        />
      </svg>
      <span className={`absolute inset-0 flex items-center justify-center text-[5vh] font-black tabular-nums ${danger ? "text-rose-400" : ""}`}>{fmtTime(sec)}</span>
    </div>
  );
}

function JudgementFlash({ correct, color }: { correct: boolean; color: string }) {
  return (
    <div
      className="tv-flash pointer-events-none absolute inset-0 z-10 flex items-center justify-center"
      style={{ background: correct ? "radial-gradient(circle, rgb(16 185 129 / 0.55), transparent 70%)" : "radial-gradient(circle, rgb(244 63 94 / 0.55), transparent 70%)" }}
    >
      <div className="tv-pop flex size-[22vh] items-center justify-center rounded-full border-4" style={{ borderColor: color, background: correct ? "#10b981" : "#e11d48" }}>
        {correct ? <Check className="size-[14vh]" strokeWidth={3} /> : <X className="size-[14vh]" strokeWidth={3} />}
      </div>
    </div>
  );
}

function Victory({ view, s }: { view: PublicView; s: SinJeemPublic }) {
  const w = s.winner;
  const color = w === 0 || w === 1 ? view.teams[w].color : "#fbbf24";
  return (
    <div className="relative flex h-full flex-col items-center justify-center gap-[3vh] text-center">
      <div className="tv-confetti pointer-events-none absolute inset-0 overflow-hidden">
        {Array.from({ length: 36 }, (_, i) => (
          <span
            key={i}
            style={{
              left: `${(i * 37) % 100}%`,
              background: [color, "#fbbf24", "#ffffff"][i % 3],
              animationDuration: `${3 + (i % 5) * 0.6}s`,
              animationDelay: `${(i % 9) * 0.35}s`,
            }}
          />
        ))}
      </div>
      <Trophy className="tv-pop size-[16vh]" style={{ color, filter: `drop-shadow(0 0 30px ${color})` }} />
      <p className="text-[2.4vw] text-neutral-300">سين جيم · النتيجة النهائية</p>
      <h1 className="tv-rise text-[6vw] font-black" style={{ color }}>
        {w === "draw" ? "تعادل!" : `الفائز: ${view.teams[w as TeamIndex].name}`}
      </h1>
      <p className="text-[4vw] font-black tabular-nums" dir="ltr">
        <span style={{ color: view.teams[0].color }}>{s.scores[0]}</span>
        <span className="text-neutral-500"> : </span>
        <span style={{ color: view.teams[1].color }}>{s.scores[1]}</span>
      </p>
    </div>
  );
}
