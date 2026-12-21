import { makeTimer, pauseTimer, resetTimer, startTimer } from "../../shared/timer";
import type { Team, TeamIndex } from "../../shared/types";
import { TOP10_SIZE, type Top10Action, type Top10Public, type Top10State } from "./types";

export const TOP10_DEFAULTS = { totalQuestions: 5, turnSec: 30 };

/** The rules as read out before play (TV and host panel). */
export function top10Rules(totalQuestions: number, turnSec: number): string[] {
  return [
    "كل سؤال له عشر إجابات مرتبة.",
    "نقاط الإجابة رقم ترتيبها: رقم \u20661\u2069 بنقطة، ورقم \u206610\u2069 بعشر نقاط.",
    "الفريقين بالدور، إجابة وحدة لكل دور.",
    `الجواب الغلط أو خلص الوقت (\u2066${turnSec}\u2069 ثانية): بدون نقاط والدور ينتقل.`,
    "السؤال الأول يبدأه الفريق الأول، والثاني يبدأه الفريق الثاني، وهكذا.",
    `بعد ${totalQuestions === 1 ? "سؤال واحد" : totalQuestions === 2 ? "سؤالين" : `\u2066${totalQuestions}\u2069 ${totalQuestions <= 10 ? "أسئلة" : "سؤال"}`}، الأكثر نقاط يفوز.`,
  ];
}

const empty = <T,>(v: T): T[] => Array.from({ length: TOP10_SIZE }, () => v);

export function initTop10(): Top10State {
  return {
    status: "setup",
    totalQuestions: TOP10_DEFAULTS.totalQuestions,
    turnSec: TOP10_DEFAULTS.turnSec,
    round: 0,
    scores: [0, 0],
    history: [],
    timer: makeTimer(TOP10_DEFAULTS.turnSec),
    stage: "load",
    question: null,
    found: empty(null),
    shown: empty(false),
    turn: 0,
    turns: 0,
    lastJudgement: null,
    usedQuestionIds: [],
  };
}

/** Reset keeps the setup and the played questions, and clears play. */
export function resetTop10(s: Top10State): Top10State {
  return { ...initTop10(), totalQuestions: s.totalQuestions, turnSec: s.turnSec, timer: makeTimer(s.turnSec), usedQuestionIds: s.usedQuestionIds ?? [] };
}

/** Team 1 starts the first question, team 2 the second, and so on. */
export const starterOf = (round: number): TeamIndex => (round % 2 === 1 ? 0 : 1);

/** Points for an answer: its rank. */
export const pointsOf = (rank: number) => rank;

export type Top10Ctx = { now: number; teams?: [Team, Team] };
type Result = { ok: true; state: Top10State } | { ok: false; error: string };

const other = (t: TeamIndex): TeamIndex => (t === 0 ? 1 : 0);
const fail = (error: string): Result => ({ ok: false, error });

/** Timer clicks aren't worth an undo step. */
export const top10Undoable = (a: Top10Action) => a.type !== "timer";

/** A fresh question slot. */
const clearQuestion = (s: Top10State) => ({
  question: null,
  found: empty<TeamIndex | null>(null),
  shown: empty(false),
  lastJudgement: null,
  usedQuestionIds: s.question?.id ? [...new Set([...(s.usedQuestionIds ?? []), s.question.id])] : (s.usedQuestionIds ?? []),
});

export function reduceTop10(s: Top10State, a: Top10Action, ctx: Top10Ctx): Result {
  const { now } = ctx;
  const log = (text: string) => [...s.history, { at: now, round: s.round, text }];
  const teamName = (t: TeamIndex) => ctx.teams?.[t].name ?? `الفريق ${t + 1}`;
  /** The turn goes to `team` with a fresh running timer. */
  const turnTo = (team: TeamIndex) => ({ turn: team, turns: s.turns + 1, timer: startTimer(makeTimer(s.turnSec), now) });

  switch (a.type) {
    case "configure": {
      if (s.status !== "setup") return fail("يمكن تغيير الإعدادات قبل بدء اللعبة فقط.");
      const next = { ...s };
      if (a.totalQuestions !== undefined) {
        if (!Number.isInteger(a.totalQuestions) || a.totalQuestions < 1 || a.totalQuestions > 30) return fail("عدد الأسئلة من 1 إلى 30.");
        next.totalQuestions = a.totalQuestions;
      }
      if (a.turnSec !== undefined) {
        if (!Number.isInteger(a.turnSec) || a.turnSec < 5 || a.turnSec > 300) return fail("وقت الدور من 5 إلى 300 ثانية.");
        next.turnSec = a.turnSec;
        next.timer = makeTimer(a.turnSec);
      }
      return { ok: true, state: next };
    }
    case "start":
      if (s.status !== "setup") return fail("اللعبة بدأت بالفعل.");
      return { ok: true, state: { ...s, status: "playing", round: 1, stage: "load", turn: starterOf(1), briefing: true, history: [{ at: now, round: 1, text: "بدأت توب 10: السؤال 1" }] } };
    case "pause":
      if (s.status !== "playing") return fail("اللعبة ليست قيد اللعب.");
      return { ok: true, state: { ...s, status: "paused", timer: pauseTimer(s.timer, now) } };
    case "resume":
      if (s.status !== "paused") return fail("اللعبة ليست متوقفة.");
      return { ok: true, state: { ...s, status: "playing", timer: s.stage === "playing" ? startTimer(s.timer, now) : s.timer } };
    case "finish":
      if (s.status === "setup" || s.status === "finished") return fail("لا توجد لعبة جارية.");
      return { ok: true, state: { ...s, status: "finished", timer: pauseTimer(s.timer, now), history: log("انتهت اللعبة") } };
  }

  if (s.status === "paused") return fail("اللعبة متوقفة مؤقتًا.");
  if (s.status !== "playing") return fail("اللعبة ليست قيد اللعب.");

  if (a.type === "rules") {
    if (a.show && s.stage === "playing") return fail("اعرض القوانين بين الأسئلة.");
    return { ok: true, state: { ...s, briefing: !!a.show } };
  }
  if (s.briefing && a.type !== "timer") return fail("القوانين على الشاشة. ابدأ اللعب أولًا.");

  switch (a.type) {
    case "load": {
      if (s.stage !== "load" && s.stage !== "ready") return fail("السؤال ظاهر على الشاشة.");
      const text = String(a.question?.text ?? "").trim();
      if (!text) return fail("اكتب السؤال.");
      const answers = (Array.isArray(a.question.answers) ? a.question.answers : []).map((x) => String(x ?? "").trim());
      if (answers.length !== TOP10_SIZE || answers.some((x) => !x)) return fail("السؤال يحتاج عشر إجابات مرتبة.");
      const used = s.question?.id ? [...new Set([...(s.usedQuestionIds ?? []), s.question.id])] : (s.usedQuestionIds ?? []);
      return { ok: true, state: { ...s, stage: "ready", question: { id: a.question.id ?? null, text, answers, notes: String(a.question.notes ?? "").trim() }, usedQuestionIds: used } };
    }
    case "show-question": {
      if (s.stage !== "ready" || !s.question) return fail("حمّل السؤال أولًا.");
      const first = starterOf(s.round);
      return { ok: true, state: { ...s, stage: "playing", ...turnTo(first), history: log(`السؤال ${s.round}: يبدأ ${teamName(first)}`) } };
    }
    case "correct": {
      if (s.stage !== "playing" || !s.question) return fail("لا يوجد دور الآن.");
      const rank = a.rank;
      if (!Number.isInteger(rank) || rank < 1 || rank > TOP10_SIZE) return fail("اختر ترتيب الإجابة.");
      if (s.shown[rank - 1]) return fail("هذه الإجابة مكشوفة.");
      const team = s.turn;
      const found = s.found.map((f, i) => (i === rank - 1 ? team : f));
      const shown = s.shown.map((x, i) => x || i === rank - 1);
      const scores: [number, number] = [...s.scores];
      scores[team] += pointsOf(rank);
      const judged = { team, correct: true, rank, at: now };
      const history = log(`${teamName(team)}: «${s.question.answers[rank - 1]}» رقم ${rank} (\u2066+${pointsOf(rank)}\u2069)`);
      if (shown.every(Boolean)) return { ok: true, state: { ...s, found, shown, scores, stage: "done", lastJudgement: judged, timer: pauseTimer(s.timer, now), history } };
      return { ok: true, state: { ...s, found, shown, scores, lastJudgement: judged, ...turnTo(other(team)), history } };
    }
    case "wrong":
    case "time-up": {
      if (s.stage !== "playing") return fail("لا يوجد دور الآن.");
      if (a.type === "time-up" && a.turns !== s.turns) return fail("انتهى هذا الدور.");
      const team = s.turn;
      const timeout = a.type === "time-up";
      return {
        ok: true,
        state: {
          ...s,
          lastJudgement: { team, correct: false, rank: null, timeout, at: now },
          ...turnTo(other(team)),
          history: log(`${teamName(team)}: ${timeout ? "انتهى الوقت" : "إجابة خاطئة"}`),
        },
      };
    }
    case "end-question":
      if (s.stage !== "playing") return fail("لا يوجد سؤال مفتوح على الشاشة.");
      return { ok: true, state: { ...s, stage: "done", shown: empty(true), timer: pauseTimer(s.timer, now), history: log(`انتهى السؤال ${s.round}`) } };
    case "next-question": {
      if (s.stage !== "done") return fail("أنهِ السؤال أولًا.");
      const fresh = { ...clearQuestion(s), timer: makeTimer(s.turnSec) };
      if (s.round >= s.totalQuestions) return { ok: true, state: { ...s, ...fresh, status: "finished", history: log("انتهت الأسئلة") } };
      const round = s.round + 1;
      return { ok: true, state: { ...s, ...fresh, round, stage: "load", turn: starterOf(round), history: log(`السؤال ${round}`) } };
    }
    case "timer":
      if (a.op === "start") return { ok: true, state: { ...s, timer: startTimer(s.timer, now) } };
      if (a.op === "pause") return { ok: true, state: { ...s, timer: pauseTimer(s.timer, now) } };
      return { ok: true, state: { ...s, timer: resetTimer(s.timer) } };
  }
  return fail("طلب غير معروف.");
}

/** A state brought back by undo: a turn in play gets a fresh full timer, so an old one can't run out at once. */
export function top10Restored(s: Top10State, now: number): Top10State {
  if (s.status !== "playing" || s.stage !== "playing") return { ...s, timer: s.timer.startedAt === null ? s.timer : { ...s.timer, startedAt: null } };
  return { ...s, turns: s.turns + 1, timer: startTimer(makeTimer(s.turnSec), now) };
}

/** When the current turn's time runs out, the server counts it as wrong. */
export function top10Deadline(s: Top10State): { at: number; action: Top10Action } | null {
  if (s.status !== "playing" || s.stage !== "playing" || s.timer.startedAt === null) return null;
  return { at: s.timer.startedAt + s.timer.remainingMs, action: { type: "time-up", turns: s.turns } };
}

/** What the TV may see: no question before it is shown, an answer only once shown, no notes. */
export function top10Public(s: Top10State): Top10Public {
  const visible = s.stage === "playing" || s.stage === "done";
  return {
    status: s.status,
    totalQuestions: s.totalQuestions,
    round: s.round,
    scores: s.scores,
    stage: s.stage,
    question: visible && s.question ? s.question.text : null,
    answers: Array.from({ length: TOP10_SIZE }, (_, i) => ({
      rank: i + 1,
      text: visible && s.question && s.shown[i] ? s.question.answers[i] : null,
      team: s.found[i] ?? null,
    })),
    turn: s.turn,
    lastJudgement: s.lastJudgement,
    timer: s.timer,
    turnSec: s.turnSec,
    briefing: s.status === "playing" && !!s.briefing,
  };
}
