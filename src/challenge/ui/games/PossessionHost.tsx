"use client";

import { ArrowRight, Ban, Check, Eye, Flag, MonitorPlay, Pause, Play, RotateCcw, Timer as TimerIcon, Undo2, Shuffle, X, Zap } from "lucide-react";
import { useState } from "react";
import { canBuzz, isBanned, isFresh, possessionRules } from "../../features/possession/logic";
import { POSSESSION_FLAG_CAP, POSSESSION_TEAM_MAX, type PossessionAction, type PossessionState } from "../../features/possession/types";
import { isRunning } from "../../shared/timer";
import type { HostView, SessionAction, TeamIndex } from "../../shared/types";
import { useNow } from "../client";
import { Btn, Card, ConfirmBtn, TeamDot, field, fmtTime, secondsLeft } from "../kit";
import { mixedDraw } from "../../shared/category";
import { RepeatNotice } from "../RepeatNotice";

type Run = (a: SessionAction) => Promise<void>;
type Go = (a: PossessionAction) => void;

/** الاستحواذ's own colours for the host panel's buttons. */
export const POSSESSION_VARS = {
  "--acc-1": "#f3e4c2",
  "--acc-2": "#c9a66b",
  "--acc-ink": "#1a1309",
  "--acc-glow": "rgb(214 184 128 / 0.4)",
} as React.CSSProperties;

const other = (t: TeamIndex): TeamIndex => (t === 0 ? 1 : 0);

export function PossessionHost({ view, run, offset, onBack }: { view: HostView; run: Run; offset: number; onBack: () => void }) {
  const s = view.games.possession;
  const go: Go = (action) => run({ type: "game", game: "possession", action });
  const onScreen = view.activeGame === "possession";

  return (
    <div className="flex flex-col gap-4" style={POSSESSION_VARS}>
      <div className="flex flex-wrap items-center gap-2">
        <Btn onClick={onBack}>
          <ArrowRight className="size-4" /> الألعاب
        </Btn>
        <h2 className="bg-gradient-to-l from-amber-100 via-stone-200 to-amber-200 bg-clip-text text-2xl font-black text-transparent">الاستحواذ</h2>
        <StatusPill s={s} />
        <div className="ms-auto flex flex-wrap gap-2">
          <Btn tone={onScreen ? "ghost" : "primary"} disabled={onScreen} onClick={() => run({ type: "display:show", game: "possession" })}>
            <MonitorPlay className="size-4" /> {onScreen ? "معروضة على الشاشة" : "اعرض على الشاشة"}
          </Btn>
          <Btn disabled={!view.undoCount.possession} onClick={() => run({ type: "game:undo", game: "possession" })}>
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
            <ConfirmBtn ask="إنهاء الاستحواذ الآن؟" onConfirm={() => go({ type: "finish" })}>
              <Flag className="size-4" /> إنهاء اللعبة
            </ConfirmBtn>
          )}
          {s.status !== "setup" && (
            <ConfirmBtn ask="إعادة ضبط الاستحواذ؟ تنشال الأعلام لهذه اللعبة فقط." onConfirm={() => run({ type: "game:reset", game: "possession" })}>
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
            <Marks view={view} s={s} go={go} />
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

function StatusPill({ s }: { s: PossessionState }) {
  const label = { setup: "الإعداد", playing: `السؤال ${s.round}`, paused: "متوقفة مؤقتًا", finished: "انتهت" }[s.status];
  return <span className="rounded-full bg-amber-200/15 px-3 py-1 text-sm text-amber-100">{label}</span>;
}

function Setup({ view, go }: { view: HostView; go: Go }) {
  const s = view.games.possession;
  const [sec, setSec] = useState(String(s.answerSec));
  const toggle = (team: TeamIndex, id: string) => {
    const lineup: [string[], string[]] = [[...s.lineup[0]], [...s.lineup[1]]];
    lineup[team] = lineup[team].includes(id) ? lineup[team].filter((x) => x !== id) : [...lineup[team], id];
    go({ type: "configure", lineup });
  };
  const ready = s.lineup[0].length > 0 && s.lineup[1].length > 0;

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card title="الإعدادات">
        <label className="flex flex-col gap-1 text-xs text-neutral-400">
          وقت الجواب بالثواني (للعرض، المقدّم يحكم)
          <input className={field} type="number" min={3} max={120} value={sec} onChange={(e) => setSec(e.target.value)} onBlur={() => go({ type: "configure", answerSec: Number(sec) })} />
        </label>
        <ul className="mt-4 list-disc space-y-1 ps-5 text-xs text-neutral-400">
          <li>أسرع زر يجاوب. اللي عنده علم زره مقفل.</li>
          <li>الجواب الصح: يرفع علمه، أو يطيّح علم لاعب من الخصم.</li>
          <li>ما يرتفع أكثر من ٣ أعلام، إذا صاروا ٣ لازم يطيّح علم.</li>
          <li>الغلط: السؤال للخصم، وإذا غلطوا ينفتح للكل.</li>
          <li>أول فريق كل لاعبينه رافعين أعلامهم يفوز.</li>
        </ul>
        <Btn tone="primary" className="mt-4 w-full py-3 text-base" disabled={!ready} onClick={() => go({ type: "start" })}>
          <Play className="size-5" /> ابدأ الاستحواذ
        </Btn>
        {!ready && <p className="mt-2 text-center text-xs text-neutral-500">اختر لاعبًا واحدًا على الأقل من كل فريق.</p>}
      </Card>
      <Card title={`اللاعبون (${POSSESSION_TEAM_MAX} لكل فريق)`}>
        <div className="grid grid-cols-2 gap-3">
          {([0, 1] as TeamIndex[]).map((t) => (
            <div key={t}>
              <p className="mb-2 flex items-center gap-2 text-sm font-bold">
                <TeamDot team={view.teams[t]} /> {view.teams[t].name}
                <span className="text-xs font-normal text-neutral-500">
                  {s.lineup[t].length}/{POSSESSION_TEAM_MAX}
                </span>
              </p>
              {view.players
                .filter((p) => p.team === t)
                .map((p) => {
                  const on = s.lineup[t].includes(p.id);
                  return (
                    <label key={p.id} className={`flex items-center gap-2 py-1 text-sm ${!on && s.lineup[t].length >= POSSESSION_TEAM_MAX ? "opacity-40" : ""}`}>
                      <input type="checkbox" className="size-4 accent-amber-300" checked={on} disabled={!on && s.lineup[t].length >= POSSESSION_TEAM_MAX} onChange={() => toggle(t, p.id)} />
                      {p.name}
                    </label>
                  );
                })}
              {!view.players.some((p) => p.team === t) && <p className="text-xs text-neutral-500">أضف لاعبين من تبويب الفرق.</p>}
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

/** Both teams' players with their flags, and the host's tools for a cheater. */
function Marks({ view, s, go }: { view: HostView; s: PossessionState; go: Go }) {
  const name = (id: string) => view.players.find((p) => p.id === id)?.name ?? "لاعب";
  const live = s.status === "playing";
  return (
    <div className="grid grid-cols-2 gap-3">
      {([0, 1] as TeamIndex[]).map((t) => (
        <div key={t} className="rounded-2xl border p-3" style={{ borderColor: `${view.teams[t].color}55`, background: `${view.teams[t].color}12` }}>
          <p className="mb-2 flex items-center justify-between font-bold" style={{ color: view.teams[t].color }}>
            {view.teams[t].name}
            <span className="text-sm text-white tabular-nums" dir="ltr">
              {s.scores[t]}/{s.lineup[t].length}
            </span>
          </p>
          <ul className="flex flex-col gap-1.5">
            {s.lineup[t].map((id) => {
              const marked = s.marks.includes(id);
              const turn = s.responder?.playerId === id;
              const banned = live && isBanned(s, id);
              return (
                <li key={id} className={`flex flex-wrap items-center gap-2 rounded-xl px-2.5 py-1.5 text-sm ${turn ? "ring-2 ring-white/60" : ""}`} style={{ background: banned ? "rgb(244 63 94 / 0.15)" : marked ? `${view.teams[t].color}2e` : "rgb(0 0 0 / 0.2)" }}>
                  <Flag className="size-4" style={marked ? { color: view.teams[t].color, fill: view.teams[t].color, filter: `drop-shadow(0 0 6px ${view.teams[t].color})` } : { color: "rgb(255 255 255 / 0.2)" }} />
                  <span className={marked ? "font-bold" : "text-neutral-200"} style={marked ? { color: view.teams[t].color } : undefined}>{name(id)}</span>
                  {banned && <span className="rounded-full bg-rose-500/25 px-2 text-xs text-rose-200">ممنوع {s.stage === "done" ? "السؤال الجاي" : "هالسؤال"}</span>}
                  {live && (
                    <span className="ms-auto flex gap-1">
                      {banned ? (
                        <Btn className="px-2 py-1 text-xs" onClick={() => go({ type: "unban", playerId: id })}>
                          إلغاء المنع
                        </Btn>
                      ) : (
                        <ConfirmBtn ask={`منع ${name(id)} من الجواب ${s.stage === "done" ? "في السؤال الجاي" : "في هالسؤال"}؟`} className="px-2 py-1 text-xs" onConfirm={() => go({ type: "ban", playerId: id })}>
                          <Ban className="size-3.5" /> منع جولة
                        </ConfirmBtn>
                      )}
                      {marked && (
                        <ConfirmBtn ask={`شيل علم ${name(id)}؟ ما أحد ياخذه.`} className="px-2 py-1 text-xs" onConfirm={() => go({ type: "strip", playerId: id })}>
                          شيل العلم
                        </ConfirmBtn>
                      )}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

function Play_({ view, s, go }: { view: HostView; s: PossessionState; go: Go }) {
  const paused = s.status === "paused";
  const name = (id: string | null) => view.players.find((p) => p.id === id)?.name ?? "لاعب";
  const open = s.stage === "ready" || s.stage === "buzzing" || s.stage === "answering";

  if (s.briefing)
    return (
      <Card title="القوانين على الشاشة">
        <ol className="flex flex-col gap-2">
          {possessionRules(s.answerSec).map((r, i) => (
            <li key={i} className="flex gap-2 text-white">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-amber-200/80 text-sm font-black text-black">{i + 1}</span>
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
      {(s.stage === "load" || s.stage === "done" || (isFresh(s) && !s.questionShown)) && (
        <Btn className="self-start" disabled={paused} onClick={() => go({ type: "rules", show: true })}>
          <Eye className="size-4" /> اعرض القوانين على الشاشة
        </Btn>
      )}
      {(s.stage === "load" || isFresh(s)) && !paused && <QuestionPicker view={view} s={s} go={go} />}

      {s.question && (
        <Card title={`السؤال ${s.round} (خاص بالمقدّم)`} aside={<span className="text-xs text-neutral-400">{s.questionShown ? "ظاهر على الشاشة" : "مخفي عن الشاشة"}</span>}>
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
            {open && (
              <ConfirmBtn ask="إلغاء السؤال؟ ما أحد يرفع علم." disabled={paused} onConfirm={() => go({ type: "cancel-question" })}>
                ألغِ السؤال
              </ConfirmBtn>
            )}
          </div>
        </Card>
      )}

      {s.stage === "buzzing" && (
        <Card title={s.phase === "steal" && s.stealTeam !== null ? `السؤال عند ${view.teams[s.stealTeam].name}` : s.phase === "all" ? "الأزرار مفتوحة للكل" : "الأزرار مفتوحة"}>
          <p className="mb-3 animate-pulse text-amber-200">بانتظار أول لاعب يضغط…</p>
          <p className="mb-2 text-xs text-neutral-500">إذا جوال لاعب غير متصل، اختر اللاعب اللي سبق:</p>
          <div className="grid grid-cols-2 gap-2">
            {([0, 1] as TeamIndex[]).map((t) => (
              <div key={t} className="flex flex-col gap-1.5">
                {s.lineup[t].map((id) => (
                  <Btn key={id} tone={t === 0 ? "team0" : "team1"} disabled={paused || !canBuzz(s, id)} onClick={() => go({ type: "set-responder", playerId: id })}>
                    {name(id)}
                  </Btn>
                ))}
              </div>
            ))}
          </div>
        </Card>
      )}

      {s.stage === "answering" && s.responder && (
        <Card title="يجيب الآن">
          <p className="text-2xl font-black" style={{ color: view.teams[s.responder.team].color }}>
            {name(s.responder.playerId)} <span className="text-base text-neutral-400">· {view.teams[s.responder.team].name}</span>
          </p>
          {s.phase !== "open" && <p className="mt-1 text-sm text-neutral-400">{s.phase === "steal" ? "السؤال انتقل بعد إجابة خاطئة." : "الأزرار مفتوحة للكل بعد غلط الفريقين."}</p>}
          <div className="mt-4 flex gap-2">
            <Btn tone="good" className="flex-1 py-4 text-lg" disabled={paused} onClick={() => go({ type: "judge", correct: true })}>
              <Check className="size-5" /> صح
            </Btn>
            <Btn tone="bad" className="flex-1 py-4 text-lg" disabled={paused} onClick={() => go({ type: "judge", correct: false })}>
              <X className="size-5" /> خطأ
            </Btn>
          </div>
        </Card>
      )}

      {s.stage === "reward" && s.responder && <Reward view={view} s={s} go={go} />}

      {s.stage === "done" && (
        <Card title="انتهى السؤال">
          <p className="text-xl font-bold text-white">
            {!s.lastClaim ? "أُلغي السؤال بدون علم" : s.lastClaim.kind === "self" ? `${name(s.lastClaim.by)} رفع علمه` : `${name(s.lastClaim.by)} طيّح علم ${name(s.lastClaim.from)}`}
          </p>
          <Btn tone="primary" className="mt-4 w-full py-3 text-base" disabled={paused} onClick={() => {
                go({ type: "next-question" });
                // The next question is drawn straight away.
                const act = false ? null : drawAction(view, { ...s, question: null, usedQuestionIds: s.question?.id ? [...(s.usedQuestionIds ?? []), s.question.id] : s.usedQuestionIds });
                if (act) go(act);
              }}>
            السؤال التالي
          </Btn>
        </Card>
      )}
    </>
  );
}

/** A right answer: a mark for the answerer, or take one from an opponent he names. */
function Reward({ view, s, go }: { view: HostView; s: PossessionState; go: Go }) {
  const r = s.responder!;
  const opp = other(r.team);
  const name = (id: string) => view.players.find((p) => p.id === id)?.name ?? "لاعب";
  const targets = s.lineup[opp].filter((id) => s.marks.includes(id));
  // Three flags are up: no room for another, so he must take one down.
  const full = s.marks.length >= POSSESSION_FLAG_CAP;
  return (
    <Card title={`إجابة صحيحة: ${name(r.playerId)}`}>
      {full ? (
        <p className="mb-3 rounded-lg bg-amber-300/10 px-3 py-2 text-sm font-bold text-amber-200">فيه ٣ أعلام مرفوعة، لازم يطيّح علم من {view.teams[opp].name}:</p>
      ) : (
        <>
          <p className="mb-3 text-sm text-neutral-300">وش يختار؟</p>
          <Btn tone="good" className="w-full py-4 text-lg" onClick={() => go({ type: "claim", kind: "self" })}>
            <Flag className="size-5" /> يرفع علمه
          </Btn>
          <p className="mt-4 mb-2 text-sm text-neutral-300">أو يطيّح علم من {view.teams[opp].name}:</p>
        </>
      )}
      {targets.length ? (
        <div className="flex flex-wrap gap-2">
          {targets.map((id) => (
            <Btn key={id} tone="bad" className="flex-1" onClick={() => go({ type: "claim", kind: "pull", playerId: id })}>
              طيّح علم {name(id)}
            </Btn>
          ))}
        </div>
      ) : (
        <p className="text-xs text-neutral-500">ما عندهم أعلام.</p>
      )}
    </Card>
  );
}

/** A load action for a random bank question not played yet this game (else any but the current one), on another subject than the last ones. */
function drawAction(view: HostView, s: PossessionState): PossessionAction | null {
  const usedIds = new Set(s.usedQuestionIds ?? []);
  const bank = view.content.filter((q) => q.game === "possession");
  const fresh = bank.filter((q) => !usedIds.has(q.id) && q.id !== s.question?.id);
  const from = fresh.length ? fresh : bank.filter((q) => q.id !== s.question?.id);
  const q = mixedDraw(from, bank);
  return q ? ({ type: "load", question: { id: q.id, text: q.text, answer: q.answer, notes: q.notes } }) : null;
}

function QuestionPicker({ view, s, go }: { view: HostView; s: PossessionState; go: Go }) {
  const [text, setText] = useState("");
  const [answer, setAnswer] = useState("");
  const usedIds = new Set(s.usedQuestionIds ?? []);
  const bank = view.content.filter((q) => q.game === "possession");
  // A random question not played yet this game (the current one counts as played).
  const fresh = bank.filter((q) => !usedIds.has(q.id) && q.id !== s.question?.id);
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
        <p className="mb-3 text-sm text-neutral-500">ما فيه أسئلة للاستحواذ في بنك الأسئلة.</p>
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
        <p className="text-xs text-neutral-400">{bank.length ? "أو اكتب سؤالًا سريعًا:" : "اكتب السؤال:"}</p>
        <input className={field} placeholder="السؤال" value={text} onChange={(e) => setText(e.target.value)} />
        <input className={field} placeholder="الإجابة" value={answer} onChange={(e) => setAnswer(e.target.value)} />
        <Btn type="submit" tone="primary" disabled={!text.trim()}>
          حمّل السؤال
        </Btn>
      </form>
    </Card>
  );
}

function TimerCard({ s, go, offset }: { s: PossessionState; go: Go; offset: number }) {
  const now = useNow(s.timer.startedAt !== null, offset);
  const left = secondsLeft(s.timer, now);
  const running = isRunning(s.timer, now);
  const steal = s.stage === "buzzing" && s.phase === "steal";
  return (
    <Card title={<span className="flex items-center gap-2"><TimerIcon className="size-4" /> {steal ? "أفضلية الفريق الثاني" : "مؤقت الجواب"}</span>}>
      <p className={`text-center text-6xl font-black tabular-nums ${left <= 3 && running ? "text-rose-400" : "text-white"}`}>{fmtTime(left)}</p>
      <p className="mt-1 text-center text-xs text-neutral-500">{steal ? "إذا خلص الوقت وما ضغط أحد، تنفتح الأزرار للكل لحالها." : "يبدأ مع أول ضغطة ويوقف عند الصفر. أنت تحكم."}</p>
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
    </Card>
  );
}

function Finished({ view, s }: { view: HostView; s: PossessionState }) {
  return (
    <Card title="انتهى الاستحواذ">
      <p className="text-3xl font-black text-white">{s.winner === null ? "انتهت بدون فائز" : `الفائز: ${view.teams[s.winner].name}`}</p>
      <p className="mt-1 text-neutral-400">يمكنك إعادة ضبط اللعبة لبدء مباراة جديدة.</p>
    </Card>
  );
}
