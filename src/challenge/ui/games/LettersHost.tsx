"use client";

import { ArrowRight, Check, Eye, Flag, MonitorPlay, Pause, Play, RotateCcw, Shuffle, Timer as TimerIcon, Undo2, X, Zap } from "lucide-react";
import { useState } from "react";
import type { LettersAction, LettersState } from "../../features/letters/types";
import { isRunning } from "../../shared/timer";
import type { HostView, SessionAction, TeamIndex } from "../../shared/types";
import { useNow } from "../client";
import { Btn, Card, ConfirmBtn, TeamDot, field, fmtTime, secondsLeft } from "../kit";
import { lettersRules } from "../../features/letters/logic";
import { HexBoard } from "./lettersBoard";
import { freshFirst } from "../../shared/played";
import { RepeatNotice } from "../RepeatNotice";

type Run = (a: SessionAction) => Promise<void>;
type Go = (a: LettersAction) => void;

/** حروف's own colours for the host panel's buttons. */
export const LETTERS_VARS = {
  "--acc-1": "#f0abfc",
  "--acc-2": "#c026d3",
  "--acc-ink": "#ffffff",
  "--acc-glow": "rgb(217 70 239 / 0.4)",
} as React.CSSProperties;

export function LettersHost({ view, run, offset, onBack }: { view: HostView; run: Run; offset: number; onBack: () => void }) {
  const s = view.games.letters;
  const go: Go = (action) => run({ type: "game", game: "letters", action });
  const onScreen = view.activeGame === "letters";

  return (
    <div className="flex flex-col gap-4" style={LETTERS_VARS}>
      <div className="flex flex-wrap items-center gap-2">
        <Btn onClick={onBack}>
          <ArrowRight className="size-4" /> الألعاب
        </Btn>
        <h2 className="bg-gradient-to-l from-fuchsia-300 via-amber-200 to-cyan-300 bg-clip-text text-2xl font-black text-transparent">حروف</h2>
        <StatusPill s={s} />
        <div className="ms-auto flex flex-wrap gap-2">
          <Btn tone={onScreen ? "ghost" : "primary"} disabled={onScreen} onClick={() => run({ type: "display:show", game: "letters" })}>
            <MonitorPlay className="size-4" /> {onScreen ? "معروضة على الشاشة" : "اعرض على الشاشة"}
          </Btn>
          <Btn disabled={!view.undoCount.letters} onClick={() => run({ type: "game:undo", game: "letters" })}>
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
            <ConfirmBtn ask="إنهاء حروف الآن وإعلان النتيجة؟" onConfirm={() => go({ type: "finish" })}>
              <Flag className="size-4" /> إنهاء اللعبة
            </ConfirmBtn>
          )}
          {s.status !== "setup" && (
            <ConfirmBtn ask="إعادة ضبط حروف؟ تُمسح اللوحات والنقاط لهذه اللعبة فقط." onConfirm={() => run({ type: "game:reset", game: "letters" })}>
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
            {s.status === "finished" ? <Finished view={view} s={s} /> : <Play_ view={view} s={s} go={go} />}
          </div>
          <div className="flex flex-col gap-4">
            <TimerCard s={s} go={go} offset={offset} />
            <Card title="السجل">
              <ol className="flex max-h-80 flex-col-reverse gap-1 overflow-y-auto text-sm">
                {s.history.map((h, i) => (
                  <li key={i} className="flex gap-2 text-neutral-300">
                    <span className="shrink-0 text-neutral-500">ل{h.round}</span> {h.text}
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

function StatusPill({ s }: { s: LettersState }) {
  const label = { setup: "الإعداد", playing: `اللوحة ${s.board} من ${s.totalBoards}`, paused: "متوقفة مؤقتًا", finished: "انتهت" }[s.status];
  return <span className="rounded-full bg-fuchsia-500/15 px-3 py-1 text-sm text-fuchsia-100">{label}</span>;
}

const edgesOf = (s: LettersState, t: TeamIndex) => (t === s.vertical ? "من فوق لتحت" : "من اليمين لليسار");

function Setup({ view, go }: { view: HostView; go: Go }) {
  const s = view.games.letters;
  const [boards, setBoards] = useState(String(s.totalBoards));
  const toggle = (team: TeamIndex, id: string) => {
    const lineup: [string[], string[]] = [[...s.lineup[0]], [...s.lineup[1]]];
    lineup[team] = lineup[team].includes(id) ? lineup[team].filter((x) => x !== id) : [...lineup[team], id];
    go({ type: "configure", lineup });
  };
  const all = () => go({ type: "configure", lineup: [view.players.filter((p) => p.team === 0).map((p) => p.id), view.players.filter((p) => p.team === 1).map((p) => p.id)] });

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card title="الإعدادات">
        <label className="flex flex-col gap-1 text-xs text-neutral-400">
          عدد اللوحات (نقطة لكل لوحة)
          <input className={field} type="number" min={1} max={15} value={boards} onChange={(e) => setBoards(e.target.value)} onBlur={() => go({ type: "configure", totalBoards: Number(boards) })} />
        </label>
        <p className="mt-4 mb-2 text-xs text-neutral-400">مين يوصل من فوق لتحت؟</p>
        <div className="grid grid-cols-2 gap-2">
          {([0, 1] as TeamIndex[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => go({ type: "configure", vertical: t })}
              className="rounded-xl border-2 px-3 py-3 text-start transition"
              style={{ borderColor: s.vertical === t ? view.teams[t].color : "rgb(255 255 255 / 0.08)", background: s.vertical === t ? `${view.teams[t].color}22` : "transparent" }}
            >
              <span className="flex items-center gap-2 font-bold text-white">
                <TeamDot team={view.teams[t]} /> {view.teams[t].name}
              </span>
              <span className="mt-1 block text-xs text-neutral-400">{edgesOf(s, t)}</span>
            </button>
          ))}
        </div>
        <Btn tone="primary" className="mt-4 w-full py-3 text-base" disabled={!s.lineup[0].length || !s.lineup[1].length} onClick={() => go({ type: "start" })}>
          <Play className="size-5" /> ابدأ حروف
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
                    <input type="checkbox" className="size-4 accent-fuchsia-500" checked={s.lineup[t].includes(p.id)} onChange={() => toggle(t, p.id)} />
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

function Scores({ view, s }: { view: HostView; s: LettersState }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      {([0, 1] as TeamIndex[]).map((t) => (
        <div key={t} className="rounded-2xl border p-3 text-center" style={{ borderColor: `${view.teams[t].color}55`, background: `${view.teams[t].color}12` }}>
          <p className="font-bold" style={{ color: view.teams[t].color }}>
            {view.teams[t].name}
          </p>
          <p className="text-4xl font-black text-white tabular-nums">{s.scores[t]}</p>
          <p className="text-xs text-neutral-400">لوحات · يوصل {edgesOf(s, t)}</p>
        </div>
      ))}
    </div>
  );
}

function Play_({ view, s, go }: { view: HostView; s: LettersState; go: Go }) {
  const paused = s.status === "paused";
  const canPick = !paused && !s.locked && (s.stage === "pick" || s.stage === "ready" || s.stage === "buzzing");
  // The buzzers are open again after both teams missed (a swapped question clears the judgement).
  const bothMissed = s.stage === "buzzing" && s.lastJudgement?.correct === false;
  const fresh = s.stage === "pick" && s.cells.every((c) => c.owner === null);
  const letter = s.cell !== null ? s.cells[s.cell]?.letter : null;
  const pickerName = s.picker === null ? "المقدّم" : view.teams[s.picker].name;
  const name = (id: string | null) => view.players.find((p) => p.id === id)?.name;
  const swap = s.stage === "answering" && letter ? drawAction(view, s, letter) : null;

  if (s.briefing)
    return (
      <Card title="القوانين على الشاشة">
        <ol className="flex flex-col gap-2">
          {lettersRules().map((r, i) => (
            <li key={i} className="flex gap-2 text-white">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-fuchsia-400/80 text-sm font-black text-black">{i + 1}</span>
              {r}
            </li>
          ))}
        </ol>
        <p className="mt-3 text-sm text-neutral-400">رمز الأزرار ظاهر على الشاشة جنب القوانين. خل اللاعبين يمسحونه ويختارون أساميهم، واقرأ القوانين بصوت عالي.</p>
        <Btn tone="primary" className="mt-4 w-full py-4 text-lg" disabled={paused} onClick={() => go({ type: "rules", show: false })}>
          <Play className="size-5" /> الكل فاهم، ابدأ اللعب
        </Btn>
      </Card>
    );

  return (
    <>
      {(s.stage === "pick" || s.stage === "board-done") && (
        <Btn className="self-start" disabled={paused} onClick={() => go({ type: "rules", show: true })}>
          <Eye className="size-4" /> اعرض القوانين على الشاشة
        </Btn>
      )}
      <Card
        title={`اللوحة ${s.board}`}
        aside={
          fresh ? (
            <Btn disabled={paused} onClick={() => go({ type: "shuffle" })}>
              <Shuffle className="size-4" /> حروف جديدة
            </Btn>
          ) : undefined
        }
      >
        <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
          {s.stage === "board-done" && s.boardWinner !== null ? (
            <span className="text-lg font-black" style={{ color: view.teams[s.boardWinner].color }}>
              {view.teams[s.boardWinner].name} وصّل طرفيه وفاز باللوحة!
            </span>
          ) : (
            <>
              <span className="text-neutral-400">يختار الحرف:</span>
              <span className="rounded-full px-3 py-0.5 font-bold" style={s.picker === null ? { background: "#fde04733", color: "#fde047" } : { background: `${view.teams[s.picker].color}33`, color: view.teams[s.picker].color }}>
                {pickerName}
              </span>
              {canPick && <span className="text-xs text-neutral-500">اضغط الحرف اللي يختارونه</span>}
            </>
          )}
        </div>
        <HexBoard cells={s.cells} teams={view.teams} vertical={s.vertical} selected={s.cell} path={s.path} onPick={
            canPick
              ? (i) => {
                  go({ type: "pick", cell: i });
                  // Picking a letter draws a random question for it straight away.
                  const act = drawAction(view, { ...s, question: null }, s.cells[i]?.letter ?? "");
                  // Loading it opens the buzzers; the host reads the question out.
                  if (act) go(act);
                }
              : undefined
          } className="mx-auto block w-full max-w-lg" />
      </Card>

      {bothMissed && (
        <Card title="أخطأ الفريقان">
          <p className="text-white">
            حرف «{letter}» مستمر والأزرار مفتوحة للفريقين على نفس السؤال. تقدر تغيّر السؤال من القائمة تحت.
          </p>
        </Card>
      )}

      {(s.stage === "ready" || s.stage === "buzzing") && letter && !paused && <QuestionPicker view={view} s={s} letter={letter} go={go} />}

      {s.question && (
        <Card title={`السؤال · حرف «${letter ?? ""}» (خاص بالمقدّم)`} aside={<span className="text-xs text-neutral-400">اقرأه بصوتك، ما يطلع على الشاشة</span>}>
          <p className="text-xl font-bold text-white">{s.question.text}</p>
          <RepeatNotice content={view.content} ids={[s.question.id]} />
          <p className="mt-2 text-lg text-emerald-300">الإجابة: {s.question.answer || "—"}</p>
          {s.question.notes && <p className="mt-1 text-sm text-neutral-400">ملاحظة: {s.question.notes}</p>}
          <div className="mt-4 flex flex-wrap gap-2">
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
            {(s.stage === "ready" || s.stage === "buzzing" || s.stage === "answering") && (
              <ConfirmBtn ask="إغلاق السؤال بدون فائز؟ تبقى الخلية فاضية." disabled={paused} onConfirm={() => go({ type: "close-cell" })}>
                أغلق بدون فائز
              </ConfirmBtn>
            )}
          </div>
        </Card>
      )}

      {s.stage === "buzzing" && (
        <Card title="الأزرار مفتوحة">
          <p className="mb-3 animate-pulse text-fuchsia-300">بانتظار أول لاعب يضغط…</p>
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
              <Check className="size-5" /> صح (الحرف لهم)
            </Btn>
            <Btn tone="bad" className="flex-1 py-4 text-lg" disabled={paused} onClick={() => go({ type: "judge", correct: false })}>
              <X className="size-5" /> خطأ
            </Btn>
          </div>
          {swap && (
            <Btn className="mt-2 w-full" disabled={paused} onClick={() => go(swap)}>
              <Shuffle className="size-4" /> غيّر السؤال وافتح الأزرار من جديد
            </Btn>
          )}
        </Card>
      )}

      {s.stage === "cell-done" && (
        <Card title="انتهى السؤال">
          <p className="text-xl font-bold text-white">
            {s.cell !== null && s.cells[s.cell]?.owner != null ? `«${letter}» لـ ${view.teams[s.cells[s.cell].owner!].name}` : `«${letter ?? ""}» بقيت فاضية`}
          </p>
          <p className="mt-1 text-sm text-neutral-400">يختار الحرف التالي: {pickerName}</p>
          <Btn tone="primary" className="mt-4 w-full py-3 text-base" disabled={paused} onClick={() => go({ type: "next-cell" })}>
            الحرف التالي
          </Btn>
        </Card>
      )}

      {s.stage === "board-done" && s.boardWinner !== null && (
        <Card title="انتهت اللوحة">
          <p className="text-xl font-bold text-white">
            {view.teams[s.boardWinner].name} فاز باللوحة {s.board} (+1)
          </p>
          <Btn tone="primary" className="mt-4 w-full py-3 text-base" disabled={paused} onClick={() => go({ type: "next-board" })}>
            {s.board >= s.totalBoards ? "اعرض النتيجة النهائية" : `اللوحة ${s.board + 1}`}
          </Btn>
        </Card>
      )}
    </>
  );
}

/** A load action for a random bank question of this letter, not played yet this game (else any but the current one). */
function drawAction(view: HostView, s: LettersState, letter: string): LettersAction | null {
  const usedIds = new Set(s.usedQuestionIds ?? []);
  const bank = view.content.filter((q) => q.game === "letters" && q.sub === letter);
  const fresh = bank.filter((q) => !usedIds.has(q.id) && q.id !== s.question?.id);
  const from = fresh.length ? fresh : bank.filter((q) => q.id !== s.question?.id);
  const q = freshFirst(from)[0];
  return q ? { type: "load", question: { id: q.id, text: q.text, answer: q.answer, notes: q.notes } } : null;
}

function QuestionPicker({ view, s, letter, go }: { view: HostView; s: LettersState; letter: string; go: Go }) {
  const [text, setText] = useState("");
  const [answer, setAnswer] = useState("");
  const usedIds = new Set(s.usedQuestionIds ?? []);
  const bank = view.content.filter((q) => q.game === "letters" && q.sub === letter);
  const fresh = bank.filter((q) => !usedIds.has(q.id) && q.id !== s.question?.id);
  const draw = () => {
    const act = drawAction(view, s, letter);
    if (act) go(act);
  };
  return (
    <Card title={`سؤال حرف «${letter}»`}>
      {bank.length > 0 ? (
        <div className="mb-4 flex flex-col gap-2">
          <Btn tone={s.question ? "ghost" : "primary"} className="w-full py-3 text-base" onClick={draw}>
            <Shuffle className="size-4" /> {s.question ? "سؤال ثاني عشوائي" : "اسحب سؤال عشوائي"}
          </Btn>
          <p className="text-center text-xs text-neutral-500">
            {fresh.length ? (
              <>
                باقي <bdi>{fresh.length}</bdi> ما انلعبت من <bdi>{bank.length}</bdi> لهالحرف
              </>
            ) : (
              "انلعبت كلها، السحب يعيد منها"
            )}
          </p>
        </div>
      ) : (
        <p className="mb-3 text-sm text-neutral-500">ما فيه أسئلة لحرف «{letter}» في بنك الأسئلة.</p>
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

function TimerCard({ s, go, offset }: { s: LettersState; go: Go; offset: number }) {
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

function Finished({ view, s }: { view: HostView; s: LettersState }) {
  const w = s.scores[0] === s.scores[1] ? null : s.scores[0] > s.scores[1] ? 0 : 1;
  return (
    <Card title="انتهت حروف">
      <p className="text-3xl font-black text-white">{w === null ? "تعادل!" : `الفائز: ${view.teams[w].name}`}</p>
      <p className="mt-1 text-neutral-400">يمكنك إعادة ضبط اللعبة لبدء مباراة جديدة.</p>
    </Card>
  );
}
