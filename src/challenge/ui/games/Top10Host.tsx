"use client";

import { ArrowRight, Check, Eye, Flag, MonitorPlay, Pause, Play, RotateCcw, Timer as TimerIcon, Undo2, X, Shuffle } from "lucide-react";
import { useState } from "react";
import { top10Rules } from "../../features/top10/logic";
import { TOP10_SIZE, type Top10Action, type Top10State } from "../../features/top10/types";
import { isRunning } from "../../shared/timer";
import type { HostView, SessionAction, TeamIndex } from "../../shared/types";
import { useNow } from "../client";
import { Btn, Card, ConfirmBtn, field, fmtTime, secondsLeft } from "../kit";
import { mixedDraw } from "../../shared/category";
import { RepeatNotice } from "../RepeatNotice";

type Run = (a: SessionAction) => Promise<void>;
type Go = (a: Top10Action) => void;

/** توب 10's own colours for the host panel's buttons. */
export const TOP10_VARS = {
  "--acc-1": "#6ee7b7",
  "--acc-2": "#10b981",
  "--acc-ink": "#ffffff",
  "--acc-glow": "rgb(16 185 129 / 0.4)",
} as React.CSSProperties;

export function Top10Host({ view, run, offset, onBack }: { view: HostView; run: Run; offset: number; onBack: () => void }) {
  const s = view.games.top10;
  const go: Go = (action) => run({ type: "game", game: "top10", action });
  const onScreen = view.activeGame === "top10";

  return (
    <div className="flex flex-col gap-4" style={TOP10_VARS}>
      <div className="flex flex-wrap items-center gap-2">
        <Btn onClick={onBack}>
          <ArrowRight className="size-4" /> الألعاب
        </Btn>
        <h2 className="bg-gradient-to-l from-emerald-300 via-lime-200 to-green-300 bg-clip-text text-2xl font-black text-transparent">توب 10</h2>
        <StatusPill s={s} />
        <div className="ms-auto flex flex-wrap gap-2">
          <Btn tone={onScreen ? "ghost" : "primary"} disabled={onScreen} onClick={() => run({ type: "display:show", game: "top10" })}>
            <MonitorPlay className="size-4" /> {onScreen ? "معروضة على الشاشة" : "اعرض على الشاشة"}
          </Btn>
          <Btn disabled={!view.undoCount.top10} onClick={() => run({ type: "game:undo", game: "top10" })}>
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
            <ConfirmBtn ask="إنهاء توب 10 الآن وإعلان النتيجة؟" onConfirm={() => go({ type: "finish" })}>
              <Flag className="size-4" /> إنهاء اللعبة
            </ConfirmBtn>
          )}
          {s.status !== "setup" && (
            <ConfirmBtn ask="إعادة ضبط توب 10؟ تُمسح الأسئلة والنقاط لهذه اللعبة فقط." onConfirm={() => run({ type: "game:reset", game: "top10" })}>
              <RotateCcw className="size-4" /> إعادة ضبط
            </ConfirmBtn>
          )}
        </div>
      </div>

      {s.status === "setup" ? (
        <Setup s={s} go={go} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
          <div className="flex flex-col gap-4">
            <Scores view={view} s={s} />
            {s.status === "finished" ? <Finished view={view} s={s} /> : <Play_ view={view} s={s} go={go} />}
          </div>
          <div className="flex flex-col gap-4">
            <TimerCard s={s} go={go} offset={offset} />
            <Card title="السجل">
              <ol className="flex max-h-80 flex-col-reverse gap-1 overflow-y-auto text-sm">
                {s.history.map((h, i) => (
                  <li key={i} className="flex gap-2 text-neutral-300">
                    <span className="shrink-0 text-neutral-500">س{h.round}</span> {h.text}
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

function StatusPill({ s }: { s: Top10State }) {
  const label = { setup: "الإعداد", playing: `السؤال ${s.round} من ${s.totalQuestions}`, paused: "متوقفة مؤقتًا", finished: "انتهت" }[s.status];
  return <span className="rounded-full bg-emerald-500/15 px-3 py-1 text-sm text-emerald-100">{label}</span>;
}

function Setup({ s, go }: { s: Top10State; go: Go }) {
  const [total, setTotal] = useState(String(s.totalQuestions));
  const [sec, setSec] = useState(String(s.turnSec));
  return (
    <Card title="الإعدادات" className="max-w-xl">
      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1 text-xs text-neutral-400">
          عدد الأسئلة
          <input className={field} type="number" min={1} max={30} value={total} onChange={(e) => setTotal(e.target.value)} onBlur={() => go({ type: "configure", totalQuestions: Number(total) })} />
        </label>
        <label className="flex flex-col gap-1 text-xs text-neutral-400">
          وقت كل دور (ثانية)
          <input className={field} type="number" min={5} max={300} value={sec} onChange={(e) => setSec(e.target.value)} onBlur={() => go({ type: "configure", turnSec: Number(sec) })} />
        </label>
      </div>
      <p className="mt-4 text-sm text-neutral-400">لما تبدأ، تطلع القوانين على الشاشة أول شي.</p>
      <Btn tone="primary" className="mt-4 w-full py-3 text-base" onClick={() => go({ type: "start" })}>
        <Play className="size-5" /> ابدأ توب 10
      </Btn>
    </Card>
  );
}

function Scores({ view, s }: { view: HostView; s: Top10State }) {
  const live = s.stage === "playing";
  return (
    <div className="grid grid-cols-2 gap-3">
      {([0, 1] as TeamIndex[]).map((t) => (
        <div
          key={t}
          className="rounded-2xl border-2 p-3 text-center transition"
          style={{ borderColor: live && s.turn === t ? view.teams[t].color : `${view.teams[t].color}40`, background: `${view.teams[t].color}${live && s.turn === t ? "26" : "10"}` }}
        >
          <p className="font-bold" style={{ color: view.teams[t].color }}>
            {view.teams[t].name}
          </p>
          <p className="text-4xl font-black text-white tabular-nums">{s.scores[t]}</p>
          <p className="text-xs text-neutral-400">{live && s.turn === t ? "دورهم الآن" : "نقطة"}</p>
        </div>
      ))}
    </div>
  );
}

function Play_({ view, s, go }: { view: HostView; s: Top10State; go: Go }) {
  const paused = s.status === "paused";
  const playing = s.stage === "playing";
  const turnTeam = view.teams[s.turn];
  const j = s.lastJudgement;

  if (s.briefing)
    return (
      <Card title="القوانين على الشاشة">
        <ol className="flex flex-col gap-2">
          {top10Rules().map((r, i) => (
            <li key={i} className="flex gap-2 text-white">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-emerald-300/80 text-sm font-black text-black">{i + 1}</span>
              {r}
            </li>
          ))}
        </ol>
        <p className="mt-3 text-sm text-neutral-400">اقرأ القوانين بصوت عالي، وجاوب على أي سؤال قبل البداية.</p>
        <Btn tone="primary" className="mt-4 w-full py-4 text-lg" disabled={paused} onClick={() => {
          go({ type: "rules", show: false });
          // Starting play draws the first question too.
          if (s.stage === "load" && !s.question) {
            const act = drawAction(view, s);
            if (act) go(act);
          }
        }}>
          <Play className="size-5" /> الكل فاهم، ابدأ اللعب
        </Btn>
      </Card>
    );

  return (
    <>
      {s.stage !== "playing" && (
        <Btn className="self-start" disabled={paused} onClick={() => go({ type: "rules", show: true })}>
          <Eye className="size-4" /> اعرض القوانين على الشاشة
        </Btn>
      )}
      {(s.stage === "load" || s.stage === "ready") && !paused && <QuestionPicker view={view} s={s} go={go} />}

      {s.question && (
        <Card
          title={`السؤال ${s.round} (خاص بالمقدّم)`}
          aside={<span className="text-xs text-neutral-400">{s.stage === "ready" ? "مخفي عن الشاشة" : "ظاهر على الشاشة"}</span>}
        >
          <p className="text-xl font-bold text-white">{s.question.text}</p>
          <RepeatNotice content={view.content} ids={[s.question.id]} />
          {s.question.notes && <p className="mt-1 text-sm text-neutral-400">ملاحظة: {s.question.notes}</p>}

          {s.stage === "ready" && (
            <Btn tone="primary" className="mt-4 w-full py-3 text-base" disabled={paused} onClick={() => go({ type: "show-question" })}>
              <Eye className="size-5" /> اعرض السؤال (يبدأ {view.teams[s.round % 2 === 1 ? 0 : 1].name})
            </Btn>
          )}

          {playing && (
            <div className="mt-4 rounded-2xl border-2 p-3" style={{ borderColor: turnTeam.color, background: `${turnTeam.color}14` }}>
              <p className="text-sm text-neutral-400">الدور الآن</p>
              <p className="text-2xl font-black" style={{ color: turnTeam.color }}>
                {turnTeam.name}
              </p>
              {j && (
                <p className="mt-1 text-sm text-neutral-400">
                  قبلها: {view.teams[j.team].name} {j.correct ? <>جاب رقم <bdi>{j.rank}</bdi> (<bdi dir="ltr">+{j.rank}</bdi>)</> : j.timeout ? "خلص وقته" : "غلط"}
                </p>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                <Btn tone="bad" className="flex-1 py-4 text-lg" disabled={paused} onClick={() => go({ type: "wrong" })}>
                  <X className="size-5" /> غلط (الدور ينتقل)
                </Btn>
                <ConfirmBtn ask="إنهاء السؤال وكشف الإجابات الباقية؟" disabled={paused} onConfirm={() => go({ type: "end-question" })}>
                  <Eye className="size-4" /> أنهِ السؤال واكشف الباقي
                </ConfirmBtn>
              </div>
              <p className="mt-2 text-xs text-neutral-400">الإجابة الصح: اضغطها من القائمة تحت.</p>
            </div>
          )}

          <ol className="mt-4 grid gap-1.5">
            {s.question.answers.map((a, i) => {
              const rank = i + 1;
              const owner = s.found[i];
              const open = !s.shown[i];
              const canTake = playing && open && !paused;
              return (
                <li key={i}>
                  <button
                    type="button"
                    disabled={!canTake}
                    onClick={() => go({ type: "correct", rank })}
                    className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2 text-start transition ${canTake ? "border-white/10 bg-black/30 hover:border-emerald-400/70 hover:bg-emerald-500/10" : "border-white/5 bg-black/20"}`}
                    style={owner !== null ? { borderColor: `${view.teams[owner].color}88`, background: `${view.teams[owner].color}1f` } : undefined}
                  >
                    <span className="w-8 shrink-0 text-center text-lg font-black text-emerald-300 tabular-nums">{rank}</span>
                    <span className={`flex-1 font-bold ${open ? "text-white" : owner !== null ? "text-white" : "text-neutral-500"}`}>{a}</span>
                    {owner !== null ? (
                      <span className="text-xs font-bold" style={{ color: view.teams[owner].color }}>
                        {view.teams[owner].name} <bdi dir="ltr">+{rank}</bdi>
                      </span>
                    ) : !open ? (
                      <span className="text-xs text-neutral-500">انكشفت</span>
                    ) : canTake ? (
                      <span className="flex items-center gap-1 text-xs text-emerald-300">
                        <Check className="size-3.5" /> صح <bdi dir="ltr">+{rank}</bdi>
                      </span>
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ol>

          {s.stage === "done" && (
            <Btn tone="primary" className="mt-4 w-full py-3 text-base" disabled={paused} onClick={() => {
                go({ type: "next-question" });
                // The next question is drawn straight away.
                const act = s.round >= s.totalQuestions ? null : drawAction(view, { ...s, question: null, usedQuestionIds: s.question?.id ? [...(s.usedQuestionIds ?? []), s.question.id] : s.usedQuestionIds });
                if (act) go(act);
              }}>
              {s.round >= s.totalQuestions ? "اعرض النتيجة النهائية" : `السؤال ${s.round + 1}`}
            </Btn>
          )}
        </Card>
      )}
    </>
  );
}

/** A load action for a random bank question not played yet this game (else any but the current one), on another subject than the last ones. */
function drawAction(view: HostView, s: Top10State): Top10Action | null {
  const usedIds = new Set(s.usedQuestionIds ?? []);
  const bank = view.content.filter((q) => q.game === "top10" && (q.items?.length ?? 0) === TOP10_SIZE);
  const fresh = bank.filter((q) => !usedIds.has(q.id) && q.id !== s.question?.id);
  const from = fresh.length ? fresh : bank.filter((q) => q.id !== s.question?.id);
  const q = mixedDraw(from, bank);
  return q ? ({ type: "load", question: { id: q.id, text: q.text, answers: q.items ?? [], notes: q.notes } }) : null;
}

function QuestionPicker({ view, s, go }: { view: HostView; s: Top10State; go: Go }) {
  const [text, setText] = useState("");
  const [lines, setLines] = useState("");
  const usedIds = new Set(s.usedQuestionIds ?? []);
  const bank = view.content.filter((q) => q.game === "top10" && (q.items?.length ?? 0) === TOP10_SIZE);
  // A random question not played yet this game (the current one counts as played).
  const fresh = bank.filter((q) => !usedIds.has(q.id) && q.id !== s.question?.id);
  const typed = lines.split("\n").map((x) => x.trim()).filter(Boolean);
  const draw = () => {
    const act = drawAction(view, s);
    if (act) go(act);
  };
  return (
    <Card title={`السؤال ${s.round}`}>
      {bank.length > 0 ? (
        <div className="mb-4 flex flex-col gap-2">
          <Btn tone={s.question ? "ghost" : "primary"} className="w-full py-3 text-base" onClick={draw}>
            <Shuffle className="size-4" /> {s.question ? "سؤال ثاني عشوائي" : "اسحب سؤال عشوائي"}
          </Btn>
          <p className="text-center text-xs text-neutral-500">
            {fresh.length ? (
              <>
                باقي <bdi>{fresh.length}</bdi> ما انلعبت من <bdi>{bank.length}</bdi>
              </>
            ) : (
              "انلعبت كلها، السحب يعيد منها"
            )}
          </p>
        </div>
      ) : (
        <p className="mb-3 text-sm text-neutral-500">ما فيه أسئلة توب 10 في بنك الأسئلة.</p>
      )}
      <form
        className="flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          go({ type: "load", question: { id: null, text, answers: typed, notes: "" } });
          setText("");
          setLines("");
        }}
      >
        <p className="text-xs text-neutral-400">{bank.length ? "أو اكتب سؤالًا سريعًا:" : "اكتب السؤال:"}</p>
        <input className={field} placeholder="السؤال" value={text} onChange={(e) => setText(e.target.value)} />
        <textarea className={`${field} min-h-40`} placeholder={"العشر إجابات، كل وحدة بسطر\nالأول = رقم 1 (نقطة)… العاشر = رقم 10"} value={lines} onChange={(e) => setLines(e.target.value)} />
        <Btn type="submit" tone="primary" disabled={!text.trim() || typed.length !== TOP10_SIZE}>
          حمّل السؤال ({typed.length}/{TOP10_SIZE})
        </Btn>
      </form>
    </Card>
  );
}

function TimerCard({ s, go, offset }: { s: Top10State; go: Go; offset: number }) {
  const now = useNow(s.timer.startedAt !== null, offset);
  const left = secondsLeft(s.timer, now);
  const running = isRunning(s.timer, now);
  const playing = s.stage === "playing" && s.status === "playing";
  return (
    <Card title={<span className="flex items-center gap-2"><TimerIcon className="size-4" /> وقت الدور</span>}>
      <p className={`text-center text-6xl font-black tabular-nums ${left <= 5 && running ? "text-rose-400" : "text-white"}`}>{fmtTime(left)}</p>
      <p className="mt-1 text-center text-xs text-neutral-500">يبدأ لحاله مع كل دور، وإذا خلص ينتقل الدور.</p>
      <div className="mt-3 flex gap-2">
        {running ? (
          <Btn className="flex-1" onClick={() => go({ type: "timer", op: "pause" })}>
            <Pause className="size-4" /> إيقاف
          </Btn>
        ) : (
          <Btn tone="primary" className="flex-1" disabled={!playing} onClick={() => go({ type: "timer", op: "start" })}>
            <Play className="size-4" /> {left > 0 && left * 1000 < s.timer.durationMs ? "استئناف" : "ابدأ"}
          </Btn>
        )}
        <Btn title="من جديد" onClick={() => go({ type: "timer", op: "reset" })}>
          <RotateCcw className="size-4" />
        </Btn>
      </div>
    </Card>
  );
}

function Finished({ view, s }: { view: HostView; s: Top10State }) {
  const w = s.scores[0] === s.scores[1] ? null : s.scores[0] > s.scores[1] ? 0 : 1;
  return (
    <Card title="انتهت توب 10">
      <p className="text-3xl font-black text-white">{w === null ? "تعادل!" : `الفائز: ${view.teams[w].name}`}</p>
      <p className="mt-1 text-neutral-400">يمكنك إعادة ضبط اللعبة لبدء مباراة جديدة.</p>
    </Card>
  );
}
