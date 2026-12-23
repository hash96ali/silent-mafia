"use client";

import { ArrowRight, Check, Eye, Flag, MonitorPlay, Pause, Play, RotateCcw, Timer as TimerIcon, Undo2, X, Zap } from "lucide-react";
import { useState } from "react";
import type { SinJeemAction, SinJeemState } from "../../features/sin-jeem/types";
import { isRunning } from "../../shared/timer";
import type { HostView, SessionAction, TeamIndex } from "../../shared/types";
import { useNow } from "../client";
import { Btn, Card, ConfirmBtn, TeamDot, field, fmtTime, secondsLeft } from "../kit";
import { RepeatNotice } from "../RepeatNotice";

type Run = (a: SessionAction) => Promise<void>;

export function SinJeemHost({ view, run, offset, onBack }: { view: HostView; run: Run; offset: number; onBack: () => void }) {
  const s = view.games.sinJeem;
  const go = (action: SinJeemAction) => run({ type: "game", game: "sinJeem", action });
  const onScreen = view.activeGame === "sinJeem";

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Btn onClick={onBack}>
          <ArrowRight className="size-4" /> الألعاب
        </Btn>
        <h2 className="text-2xl font-black text-white">سين جيم</h2>
        <StatusPill s={s} />
        <div className="ms-auto flex flex-wrap gap-2">
          <Btn tone={onScreen ? "ghost" : "primary"} disabled={onScreen} onClick={() => run({ type: "display:show", game: "sinJeem" })}>
            <MonitorPlay className="size-4" /> {onScreen ? "معروضة على الشاشة" : "اعرض على الشاشة"}
          </Btn>
          <Btn disabled={!view.undoCount.sinJeem} onClick={() => run({ type: "game:undo", game: "sinJeem" })}>
            <Undo2 className="size-4" /> تراجع
          </Btn>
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
          {(s.status === "playing" || s.status === "paused") && (
            <ConfirmBtn ask="إنهاء سين جيم الآن وإعلان النتيجة؟" onConfirm={() => go({ type: "finish" })}>
              <Flag className="size-4" /> إنهاء اللعبة
            </ConfirmBtn>
          )}
          {s.status !== "setup" && (
            <ConfirmBtn ask="إعادة ضبط سين جيم؟ تُمسح النقاط والجولات لهذه اللعبة فقط." onConfirm={() => run({ type: "game:reset", game: "sinJeem" })}>
              <RotateCcw className="size-4" /> إعادة ضبط
            </ConfirmBtn>
          )}
        </div>
      </div>

      {s.status === "setup" ? (
        <Setup view={view} go={go} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
          <div className="flex flex-col gap-4">
            <Scores view={view} s={s} />
            {s.status === "finished" ? <Finished view={view} s={s} /> : <Round view={view} s={s} go={go} />}
          </div>
          <div className="flex flex-col gap-4">
            <TimerCard s={s} go={go} offset={offset} />
            <Card title="السجل">
              <ol className="flex max-h-80 flex-col-reverse gap-1 overflow-y-auto text-sm">
                {s.history.map((h, i) => (
                  <li key={i} className="flex gap-2 text-neutral-300">
                    <span className="shrink-0 text-neutral-500">ج{h.round}</span> {h.text}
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

function StatusPill({ s }: { s: SinJeemState }) {
  const label = { setup: "الإعداد", playing: `الجولة ${s.round} من ${s.totalRounds}`, paused: "متوقفة مؤقتًا", finished: "انتهت" }[s.status];
  return <span className="rounded-full bg-white/10 px-3 py-1 text-sm text-neutral-200">{label}</span>;
}

function Setup({ view, go }: { view: HostView; go: (a: SinJeemAction) => void }) {
  const s = view.games.sinJeem;
  const [rounds, setRounds] = useState(String(s.totalRounds));
  const [points, setPoints] = useState(String(s.points));
  const toggle = (team: TeamIndex, id: string) => {
    const lineup: [string[], string[]] = [[...s.lineup[0]], [...s.lineup[1]]];
    lineup[team] = lineup[team].includes(id) ? lineup[team].filter((x) => x !== id) : [...lineup[team], id];
    go({ type: "configure", lineup });
  };
  const all = () => go({ type: "configure", lineup: [view.players.filter((p) => p.team === 0).map((p) => p.id), view.players.filter((p) => p.team === 1).map((p) => p.id)] });

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card title="الإعدادات">
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1 text-xs text-neutral-400">
            عدد الجولات (سؤال لكل جولة)
            <input className={field} type="number" min={1} max={50} value={rounds} onChange={(e) => setRounds(e.target.value)} onBlur={() => go({ type: "configure", totalRounds: Number(rounds) })} />
          </label>
          <label className="flex flex-col gap-1 text-xs text-neutral-400">
            نقاط الإجابة الصحيحة
            <input className={field} type="number" min={1} max={100} value={points} onChange={(e) => setPoints(e.target.value)} onBlur={() => go({ type: "configure", points: Number(points) })} />
          </label>
        </div>
        <Btn tone="primary" className="mt-4 w-full py-3 text-base" disabled={!s.lineup[0].length || !s.lineup[1].length} onClick={() => go({ type: "start" })}>
          <Play className="size-5" /> ابدأ سين جيم
        </Btn>
        {(!s.lineup[0].length || !s.lineup[1].length) && <p className="mt-2 text-center text-xs text-neutral-500">اختر لاعبًا واحدًا على الأقل من كل فريق.</p>}
      </Card>
      <Card title="اللاعبون في هذه اللعبة" aside={<Btn onClick={all}>اختر الكل</Btn>}>
        <div className="grid grid-cols-2 gap-3">
          {([0, 1] as TeamIndex[]).map((t) => (
            <div key={t}>
              <p className="mb-2 flex items-center gap-2 text-sm font-bold">
                <TeamDot team={view.teams[t]} /> {view.teams[t].name}
              </p>
              {view.players
                .filter((p) => p.team === t)
                .map((p) => (
                  <label key={p.id} className="flex items-center gap-2 py-1 text-sm">
                    <input type="checkbox" className="size-4 accent-amber-400" checked={s.lineup[t].includes(p.id)} onChange={() => toggle(t, p.id)} />
                    {p.name}
                  </label>
                ))}
              {!view.players.some((p) => p.team === t) && <p className="text-xs text-neutral-500">أضف لاعبين من تبويب الفرق.</p>}
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

function Scores({ view, s }: { view: HostView; s: SinJeemState }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      {([0, 1] as TeamIndex[]).map((t) => (
        <div key={t} className="rounded-2xl border p-4 text-center" style={{ borderColor: `${view.teams[t].color}55`, background: `${view.teams[t].color}12` }}>
          <p className="font-bold" style={{ color: view.teams[t].color }}>
            {view.teams[t].name}
          </p>
          <p className="text-5xl font-black text-white tabular-nums">{s.scores[t]}</p>
        </div>
      ))}
    </div>
  );
}

function Round({ view, s, go }: { view: HostView; s: SinJeemState; go: (a: SinJeemAction) => void }) {
  const name = (id: string | null) => view.players.find((p) => p.id === id)?.name;
  const paused = s.status === "paused";
  return (
    <>
      {(s.stage === "pick" || s.stage === "ready") && !paused && <QuestionPicker view={view} s={s} go={go} />}
      {s.question && (
        <Card title="السؤال (خاص بالمقدّم)" aside={<span className="text-xs text-neutral-400">{s.questionShown ? "ظاهر على الشاشة" : "مخفي عن الشاشة"}</span>}>
          <p className="text-xl font-bold text-white">{s.question.text}</p>
          <RepeatNotice content={view.content} ids={[s.question.id]} />
          <p className="mt-2 text-lg text-emerald-300">الإجابة: {s.question.answer || "—"}</p>
          {s.question.notes && <p className="mt-1 text-sm text-neutral-400">ملاحظة: {s.question.notes}</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            {!s.questionShown && (
              <Btn disabled={paused} onClick={() => go({ type: "show-question" })}>
                <Eye className="size-4" /> اعرض السؤال
              </Btn>
            )}
            {s.stage === "ready" && (
              <Btn tone="primary" disabled={paused} onClick={() => go({ type: "open-buzzers" })}>
                <Zap className="size-4" /> افتح الأزرار
              </Btn>
            )}
            {!s.answerShown && (
              <Btn disabled={paused} onClick={() => go({ type: "reveal-answer" })}>
                <Eye className="size-4" /> اكشف الإجابة
              </Btn>
            )}
            {s.stage !== "done" && (
              <ConfirmBtn ask="إغلاق الجولة بدون نقاط؟" disabled={paused} onConfirm={() => go({ type: "close-round" })}>
                أغلق الجولة بدون نقاط
              </ConfirmBtn>
            )}
          </div>
        </Card>
      )}

      {s.stage === "buzzing" && (
        <Card title="الأزرار مفتوحة">
          <p className="mb-3 animate-pulse text-amber-300">بانتظار أول لاعب يضغط…</p>
          <p className="mb-2 text-xs text-neutral-500">إذا جوال لاعب غير متصل، اختر الفريق اللي سبق:</p>
          <div className="flex gap-2">
            {([0, 1] as TeamIndex[]).map((t) => (
              <Btn key={t} tone={t === 0 ? "team0" : "team1"} className="flex-1" disabled={s.tried[t] || paused} onClick={() => go({ type: "set-responder", team: t })}>
                {view.teams[t].name} ضغط أولًا
              </Btn>
            ))}
          </div>
        </Card>
      )}

      {s.stage === "answering" && s.responder && (
        <Card title="يجيب الآن">
          <p className="text-2xl font-black" style={{ color: view.teams[s.responder.team].color }}>
            {view.teams[s.responder.team].name}
            {s.responder.playerId && <span className="text-white"> · {name(s.responder.playerId)}</span>}
          </p>
          {s.tried[s.responder.team === 0 ? 1 : 0] && <p className="mt-1 text-sm text-neutral-400">الفرصة انتقلت بعد إجابة خاطئة.</p>}
          <div className="mt-4 flex gap-2">
            <Btn tone="good" className="flex-1 py-4 text-lg" disabled={paused} onClick={() => go({ type: "judge", correct: true })}>
              <Check className="size-5" /> صح (+{s.points})
            </Btn>
            <Btn tone="bad" className="flex-1 py-4 text-lg" disabled={paused} onClick={() => go({ type: "judge", correct: false })}>
              <X className="size-5" /> خطأ
            </Btn>
          </div>
        </Card>
      )}

      {s.stage === "done" && (
        <Card title="نهاية الجولة">
          <p className="text-xl font-bold text-white">{s.roundWinner === null ? "لا نقاط في هذه الجولة." : `النقاط لـ ${view.teams[s.roundWinner].name} (+${s.points})`}</p>
          <Btn tone="primary" className="mt-4 w-full py-3 text-base" disabled={paused} onClick={() => go({ type: "next-round" })}>
            {s.round >= s.totalRounds ? "اعرض النتيجة النهائية" : `الجولة ${s.round + 1}`}
          </Btn>
        </Card>
      )}
    </>
  );
}

function QuestionPicker({ view, s, go }: { view: HostView; s: SinJeemState; go: (a: SinJeemAction) => void }) {
  const [text, setText] = useState("");
  const [answer, setAnswer] = useState("");
  const usedIds = new Set(s.usedQuestionIds ?? []);
  const bank = view.content.filter((q) => q.game === "sinJeem").sort((a, b) => (a.playedAt ?? 0) - (b.playedAt ?? 0));
  return (
    <Card title={s.question ? "غيّر السؤال" : `اختر سؤال الجولة ${s.round}`}>
      {bank.length > 0 && (
        <ul className="mb-4 flex max-h-64 flex-col gap-1.5 overflow-y-auto">
          {bank.map((q) => (
            <li key={q.id}>
              <button
                type="button"
                onClick={() => go({ type: "load", question: { id: q.id, text: q.text, answer: q.answer, notes: q.notes } })}
                className={`w-full rounded-xl border px-3 py-2 text-start text-sm transition hover:border-amber-400/60 ${s.question?.id === q.id ? "border-amber-400 bg-amber-400/10" : "border-white/5 bg-black/20"} ${usedIds.has(q.id) ? "opacity-50" : ""}`}
              >
                <span className="text-white">{q.text}</span>
                {usedIds.has(q.id) && <span className="ms-2 text-xs text-neutral-500">(استُخدم)</span>}
                {!usedIds.has(q.id) && q.playedAt && <span className="ms-2 text-xs text-amber-400/80">(انلعب في مباراة قبل)</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      <form
        className="flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          go({ type: "load", question: { id: null, text, answer, notes: "" } });
          setText("");
          setAnswer("");
        }}
      >
        <p className="text-xs text-neutral-400">{bank.length ? "أو اكتب سؤالًا سريعًا:" : "اكتب السؤال (أو أضف أسئلة من بنك الأسئلة):"}</p>
        <input className={field} placeholder="السؤال" value={text} onChange={(e) => setText(e.target.value)} />
        <input className={field} placeholder="الإجابة" value={answer} onChange={(e) => setAnswer(e.target.value)} />
        <Btn type="submit" tone="primary" disabled={!text.trim()}>
          حمّل السؤال
        </Btn>
      </form>
    </Card>
  );
}

function TimerCard({ s, go, offset }: { s: SinJeemState; go: (a: SinJeemAction) => void; offset: number }) {
  const now = useNow(s.timer.startedAt !== null, offset);
  const left = secondsLeft(s.timer, now);
  const [sec, setSec] = useState(String(Math.round(s.timer.durationMs / 1000)));
  const running = isRunning(s.timer, now);
  return (
    <Card title={<span className="flex items-center gap-2"><TimerIcon className="size-4" /> المؤقت</span>}>
      <p className={`text-center text-6xl font-black tabular-nums ${left <= 5 && running ? "text-rose-400" : "text-white"}`}>{fmtTime(left)}</p>
      <div className="mt-3 flex gap-2">
        {running ? (
          <Btn className="flex-1" onClick={() => go({ type: "timer", op: "pause" })}>
            <Pause className="size-4" /> إيقاف
          </Btn>
        ) : (
          <Btn tone="primary" className="flex-1" disabled={s.status !== "playing"} onClick={() => go({ type: "timer", op: "start" })}>
            <Play className="size-4" /> {left > 0 && left * 1000 < s.timer.durationMs ? "استئناف" : "ابدأ"}
          </Btn>
        )}
        <Btn onClick={() => go({ type: "timer", op: "reset" })}>
          <RotateCcw className="size-4" />
        </Btn>
      </div>
      <div className="mt-3 flex items-center gap-2 text-sm text-neutral-400">
        <span>المدة:</span>
        <input className={`${field} w-20 py-1.5`} type="number" min={1} max={600} value={sec} onChange={(e) => setSec(e.target.value)} />
        <span>ثانية</span>
        <Btn className="ms-auto" onClick={() => go({ type: "timer", op: "reset", sec: Number(sec) })}>
          اضبط
        </Btn>
      </div>
    </Card>
  );
}

function Finished({ view, s }: { view: HostView; s: SinJeemState }) {
  const w = s.scores[0] === s.scores[1] ? null : s.scores[0] > s.scores[1] ? 0 : 1;
  return (
    <Card title="انتهت سين جيم">
      <p className="text-3xl font-black text-white">{w === null ? "تعادل!" : `الفائز: ${view.teams[w].name}`}</p>
      <p className="mt-1 text-neutral-400">يمكنك إعادة ضبط اللعبة لبدء مباراة جديدة.</p>
    </Card>
  );
}
