import { makeTimer, pauseTimer, remaining, resetTimer, startTimer } from "../../shared/timer";
import type { Player, Team, TeamIndex } from "../../shared/types";
import { POSSESSION_FLAG_CAP, POSSESSION_STEAL_SEC, POSSESSION_TEAM_MAX, type PossessionAction, type PossessionPublic, type PossessionState } from "./types";

export const POSSESSION_DEFAULTS = { answerSec: 10 };

/** The rules as read out before play (TV and host panel). */
export function possessionRules(answerSec: number): string[] {
  return [
    "اسرع واحد يضغط الزر يجاوب.",
    `بعد ما تضغط عندك \u2066${answerSec}\u2069 ثواني تجاوب.`,
    "الجواب الصح: ترفع علمك على برجك، أو تطيح علم لاعب من الخصم.",
    "ما يرتفع أكثر من ٣ أعلام، إذا صاروا ٣ لازم تطيح علم.",
    `الجواب الغلط: الفريق الثاني له \u2066${POSSESSION_STEAL_SEC}\u2069 ثانية، وإذا غلطوا أو ما ضغطوا ينفتح للكل.`,
    "اللي يغش، المقدّم يمنعه من جولة أو يشيل علمه.",
    "أول فريق يرفع أعلام كل لاعبينه يفوز.",
  ];
}

export function initPossession(): PossessionState {
  return {
    status: "setup",
    lineup: [[], []],
    marks: [],
    scores: [0, 0],
    answerSec: POSSESSION_DEFAULTS.answerSec,
    round: 0,
    history: [],
    timer: makeTimer(POSSESSION_DEFAULTS.answerSec),
    stage: "load",
    phase: "open",
    stealTeam: null,
    question: null,
    questionShown: false,
    answerShown: false,
    responder: null,
    lastJudgement: null,
    lastClaim: null,
    winner: null,
    usedQuestionIds: [],
    bans: [],
  };
}

/** Reset keeps the setup and the played questions, and clears play. */
export function resetPossession(s: PossessionState): PossessionState {
  return { ...initPossession(), lineup: s.lineup, answerSec: s.answerSec, timer: makeTimer(s.answerSec), usedQuestionIds: s.usedQuestionIds ?? [] };
}

export type PossessionCtx = { now: number; players: Player[]; teams?: [Team, Team] };
type Result = { ok: true; state: PossessionState } | { ok: false; error: string };

const other = (t: TeamIndex): TeamIndex => (t === 0 ? 1 : 0);
const fail = (error: string): Result => ({ ok: false, error });

/** Timer clicks, and the server ending the other team's window, aren't worth an undo step. */
export const possessionUndoable = (a: PossessionAction) => a.type !== "timer" && a.type !== "steal-over";

/** The other team's window after a wrong answer: only they may buzz until it runs out. */
const stealing = (s: PossessionState) => s.stage === "buzzing" && s.phase === "steal";
const stealTimer = (now: number) => startTimer(makeTimer(POSSESSION_STEAL_SEC), now);

/** An earlier state brought back by undo. A steal window starts over, as its old clock has run on since. */
export const possessionRestored = (s: PossessionState, now: number): PossessionState =>
  s.status === "playing" && stealing(s) ? { ...s, timer: stealTimer(now) } : s;

/** When the other team's window runs out, the server opens the buzzers to everyone. */
export function possessionDeadline(s: PossessionState): { at: number; action: PossessionAction } | null {
  if (s.status !== "playing" || !stealing(s) || s.timer.startedAt === null) return null;
  return { at: s.timer.startedAt + s.timer.remainingMs, action: { type: "steal-over" } };
}

/** Nobody has buzzed on this question yet, so it can still be swapped. */
export const isFresh = (s: PossessionState) => s.stage === "ready" || (s.stage === "buzzing" && s.phase === "open");

export function possessionTeamOf(s: PossessionState, playerId: string): TeamIndex | null {
  if (s.lineup[0].includes(playerId)) return 0;
  if (s.lineup[1].includes(playerId)) return 1;
  return null;
}

/** The question a ban given now applies to: the open one, or the next when this one is over. */
const banRound = (s: PossessionState) => (s.stage === "done" ? s.round + 1 : s.round);

/** True when the player is barred from answering the current question. */
export const isBanned = (s: PossessionState, playerId: string) => (s.bans ?? []).some((b) => b.playerId === playerId && b.round === banRound(s));

/** Whether this player may buzz right now. */
export function canBuzz(s: PossessionState, playerId: string): boolean {
  const team = possessionTeamOf(s, playerId);
  if (team === null || s.briefing || s.stage !== "buzzing" || s.marks.includes(playerId) || isBanned(s, playerId)) return false;
  return s.phase !== "steal" || team === s.stealTeam;
}

/** Flags per team. */
export const scoresOf = (lineup: [string[], string[]], marks: string[]): [number, number] => [
  lineup[0].filter((id) => marks.includes(id)).length,
  lineup[1].filter((id) => marks.includes(id)).length,
];

/** True when every player of the team has a flag up. */
export const teamFull = (s: Pick<PossessionState, "lineup" | "marks">, t: TeamIndex) => s.lineup[t].length > 0 && s.lineup[t].every((id) => s.marks.includes(id));

export function reducePossession(s: PossessionState, a: PossessionAction, ctx: PossessionCtx): Result {
  const { now } = ctx;
  const log = (text: string) => [...s.history, { at: now, round: s.round, text }];
  const name = (id: string | null) => ctx.players.find((p) => p.id === id)?.name ?? "لاعب";
  const teamName = (t: TeamIndex) => ctx.teams?.[t].name ?? `الفريق ${t + 1}`;
  /** `playerId` takes the turn with a fresh running timer. */
  const answerBy = (playerId: string, team: TeamIndex, text: string): Result => ({
    ok: true,
    state: { ...s, stage: "answering", responder: { playerId, team }, timer: startTimer(makeTimer(s.answerSec), now), history: log(text) },
  });

  switch (a.type) {
    case "configure": {
      if (s.status !== "setup") return fail("يمكن تغيير الإعدادات قبل بدء اللعبة فقط.");
      const next = { ...s };
      if (a.answerSec !== undefined) {
        if (!Number.isInteger(a.answerSec) || a.answerSec < 3 || a.answerSec > 120) return fail("وقت الجواب من 3 إلى 120 ثانية.");
        next.answerSec = a.answerSec;
        next.timer = makeTimer(a.answerSec);
      }
      if (a.lineup) {
        const known = new Set(ctx.players.map((p) => p.id));
        const [l0, l1] = a.lineup;
        if (!Array.isArray(l0) || !Array.isArray(l1)) return fail("اختر اللاعبين.");
        if ([...l0, ...l1].some((id) => !known.has(id))) return fail("لاعب غير معروف.");
        if (l0.some((id) => l1.includes(id))) return fail("اللاعب لا يكون في الفريقين.");
        if (l0.length > POSSESSION_TEAM_MAX || l1.length > POSSESSION_TEAM_MAX) return fail(`كل فريق ${POSSESSION_TEAM_MAX} لاعبين كحد أقصى.`);
        next.lineup = [[...new Set(l0)], [...new Set(l1)]];
      }
      return { ok: true, state: next };
    }
    case "start":
      if (s.status !== "setup") return fail("اللعبة بدأت بالفعل.");
      if (!s.lineup[0].length || !s.lineup[1].length) return fail("كل فريق يحتاج لاعبًا واحدًا على الأقل.");
      return { ok: true, state: { ...s, status: "playing", round: 1, stage: "load", marks: [], scores: [0, 0], briefing: true, history: [{ at: now, round: 1, text: "بدأ الاستحواذ: السؤال 1" }] } };
    case "pause":
      if (s.status !== "playing") return fail("اللعبة ليست قيد اللعب.");
      return { ok: true, state: { ...s, status: "paused", timer: pauseTimer(s.timer, now) } };
    case "resume":
      if (s.status !== "paused") return fail("اللعبة ليست متوقفة.");
      return { ok: true, state: { ...s, status: "playing", timer: stealing(s) ? startTimer(s.timer, now) : s.timer } };
    case "finish":
      if (s.status === "setup" || s.status === "finished") return fail("لا توجد لعبة جارية.");
      return { ok: true, state: { ...s, status: "finished", timer: pauseTimer(s.timer, now), history: log("انتهت اللعبة") } };
  }

  if (s.status === "paused") return fail("اللعبة متوقفة مؤقتًا.");
  if (s.status !== "playing") return fail("اللعبة ليست قيد اللعب.");

  if (a.type === "rules") {
    if (a.show && s.stage !== "load" && s.stage !== "done" && !isFresh(s)) return fail("اعرض القوانين بين الأسئلة.");
    return { ok: true, state: { ...s, briefing: !!a.show } };
  }
  if (s.briefing && a.type !== "ban" && a.type !== "unban" && a.type !== "strip" && a.type !== "timer") return fail("القوانين على الشاشة. ابدأ اللعب أولًا.");

  switch (a.type) {
    case "load": {
      if (s.stage !== "load" && !isFresh(s)) return fail("فيه لاعب ضغط على هذا السؤال. ألغه أولًا.");
      const text = String(a.question?.text ?? "").trim();
      if (!text) return fail("اكتب السؤال.");
      const used = s.question?.id ? [...new Set([...(s.usedQuestionIds ?? []), s.question.id])] : (s.usedQuestionIds ?? []);
      return {
        ok: true,
        state: {
          ...s,
          // The buzzers open at once, with the question still off the TV: the host reads it out.
          stage: "buzzing",
          phase: "open",
          stealTeam: null,
          responder: null,
          lastJudgement: null,
          lastClaim: null,
          question: { id: a.question.id ?? null, text, answer: String(a.question.answer ?? "").trim(), notes: String(a.question.notes ?? "").trim() },
          questionShown: false,
          answerShown: false,
          usedQuestionIds: used,
        },
      };
    }
    case "show-question":
      if (!s.question) return fail("لا يوجد سؤال.");
      return { ok: true, state: { ...s, questionShown: true } };
    case "open-buzzers":
      if (s.stage !== "ready" || !s.question) return fail("حمّل السؤال أولًا.");
      return { ok: true, state: { ...s, stage: "buzzing", phase: "open", stealTeam: null, responder: null, lastJudgement: null, lastClaim: null } };
    case "steal-over":
      if (!stealing(s) || remaining(s.timer, now) > 0) return fail("وقت الفريق الثاني ما انتهى.");
      return { ok: true, state: { ...s, phase: "all", stealTeam: null, timer: makeTimer(s.answerSec), history: log("انتهى وقت الفريق الثاني، الأزرار مفتوحة للكل") } };
    case "buzz": {
      if (s.stage !== "buzzing") return fail("الأزرار مغلقة.");
      const team = possessionTeamOf(s, a.playerId);
      if (team === null) return fail("أنت لست في هذه اللعبة.");
      if (s.marks.includes(a.playerId)) return fail("عندك علم.");
      if (isBanned(s, a.playerId)) return fail("أنت ممنوع من هذا السؤال.");
      if (s.phase === "steal" && team !== s.stealTeam) return fail("السؤال عند الفريق الثاني.");
      return answerBy(a.playerId, team, `ضغط أولًا: ${name(a.playerId)}`);
    }
    case "set-responder": {
      if (s.stage !== "buzzing") return fail("الأزرار ليست مفتوحة.");
      const team = possessionTeamOf(s, a.playerId);
      if (team === null) return fail("اللاعب ليس في هذه اللعبة.");
      if (!canBuzz(s, a.playerId)) return fail(s.marks.includes(a.playerId) ? "هذا اللاعب عنده علم." : isBanned(s, a.playerId) ? "هذا اللاعب ممنوع من هذا السؤال." : "السؤال عند الفريق الثاني.");
      return answerBy(a.playerId, team, `ضغط أولًا: ${name(a.playerId)}`);
    }
    case "judge": {
      if (s.stage !== "answering" || !s.responder) return fail("لا يوجد لاعب يجيب.");
      const { playerId, team } = s.responder;
      const judged = { playerId, team, correct: !!a.correct, at: now };
      const timer = pauseTimer(s.timer, now);
      if (a.correct) return { ok: true, state: { ...s, stage: "reward", answerShown: true, lastJudgement: judged, timer, history: log(`إجابة صحيحة: ${name(playerId)}`) } };
      // Wrong: first to the other team, then open to everyone without a mark until someone gets it.
      if (s.phase === "open") {
        const opp = other(team);
        return { ok: true, state: { ...s, stage: "buzzing", phase: "steal", stealTeam: opp, responder: null, lastJudgement: judged, timer: stealTimer(now), history: log(`إجابة خاطئة: ${name(playerId)}، السؤال لـ ${teamName(opp)}`) } };
      }
      return { ok: true, state: { ...s, stage: "buzzing", phase: "all", stealTeam: null, responder: null, lastJudgement: judged, timer, history: log(`إجابة خاطئة: ${name(playerId)}، الأزرار مفتوحة للكل`) } };
    }
    case "claim": {
      if (s.stage !== "reward" || !s.responder) return fail("لا توجد إجابة صحيحة الآن.");
      const { playerId, team } = s.responder;
      if (a.kind === "self") {
        if (s.marks.includes(playerId)) return fail("عنده علم.");
        if (s.marks.length >= POSSESSION_FLAG_CAP) return fail("فيه ٣ أعلام مرفوعة. لازم يطيّح علم من الخصم.");
        const marks = [...s.marks, playerId];
        const claim = { by: playerId, team, kind: "self" as const, from: null, at: now };
        const scores = scoresOf(s.lineup, marks);
        const won = teamFull({ lineup: s.lineup, marks }, team);
        const history = log(`${name(playerId)} رفع علمه`);
        if (won) return { ok: true, state: { ...s, marks, scores, lastClaim: claim, stage: "done", status: "finished", winner: team, history: [...history, { at: now, round: s.round, text: `فاز ${teamName(team)}` }] } };
        return { ok: true, state: { ...s, marks, scores, lastClaim: claim, stage: "done", history } };
      }
      if (a.kind === "pull") {
        const opp = other(team);
        if (!s.lineup[opp].includes(a.playerId)) return fail("اختر لاعبًا من الفريق الثاني.");
        if (!s.marks.includes(a.playerId)) return fail("هذا اللاعب ما عنده علم.");
        const marks = s.marks.filter((id) => id !== a.playerId);
        return {
          ok: true,
          state: { ...s, marks, scores: scoresOf(s.lineup, marks), lastClaim: { by: playerId, team, kind: "pull", from: a.playerId, at: now }, stage: "done", history: log(`${name(playerId)} طيّح علم ${name(a.playerId)}`) },
        };
      }
      return fail("اختر: يرفع علمه أو يطيّح علم من الخصم.");
    }
    case "reveal-answer":
      if (!s.question) return fail("لا يوجد سؤال.");
      return { ok: true, state: { ...s, answerShown: true } };
    case "cancel-question":
      if (s.stage !== "ready" && s.stage !== "buzzing" && s.stage !== "answering") return fail("لا يوجد سؤال مفتوح.");
      return { ok: true, state: { ...s, stage: "done", responder: null, timer: pauseTimer(s.timer, now), history: log("أُلغي السؤال") } };
    case "next-question": {
      if (s.stage !== "done") return fail("أنهِ السؤال أولًا.");
      const used = s.question?.id ? [...new Set([...(s.usedQuestionIds ?? []), s.question.id])] : (s.usedQuestionIds ?? []);
      const round = s.round + 1;
      return {
        ok: true,
        state: {
          ...s,
          round,
          stage: "load",
          phase: "open",
          stealTeam: null,
          question: null,
          questionShown: false,
          answerShown: false,
          responder: null,
          lastJudgement: null,
          lastClaim: null,
          timer: makeTimer(s.answerSec),
          usedQuestionIds: used,
          bans: (s.bans ?? []).filter((b) => b.round >= round),
          history: log(`السؤال ${round}`),
        },
      };
    }
    case "ban": {
      if (possessionTeamOf(s, a.playerId) === null) return fail("اللاعب ليس في هذه اللعبة.");
      if (isBanned(s, a.playerId)) return fail("اللاعب ممنوع أصلًا.");
      const round = banRound(s);
      return { ok: true, state: { ...s, bans: [...(s.bans ?? []), { playerId: a.playerId, round }], history: log(`منع ${name(a.playerId)} من ${round === s.round ? "هذا السؤال" : "السؤال الجاي"}`) } };
    }
    case "unban":
      if (!isBanned(s, a.playerId)) return fail("اللاعب غير ممنوع.");
      return { ok: true, state: { ...s, bans: (s.bans ?? []).filter((b) => b.playerId !== a.playerId), history: log(`رجع ${name(a.playerId)} يجاوب`) } };
    case "strip": {
      if (possessionTeamOf(s, a.playerId) === null) return fail("اللاعب ليس في هذه اللعبة.");
      if (!s.marks.includes(a.playerId)) return fail("هذا اللاعب ما عنده علم.");
      const marks = s.marks.filter((id) => id !== a.playerId);
      return { ok: true, state: { ...s, marks, scores: scoresOf(s.lineup, marks), history: log(`شال المقدّم علم ${name(a.playerId)}`) } };
    }
    case "timer":
      if (a.op === "start") return { ok: true, state: { ...s, timer: startTimer(s.timer, now) } };
      if (a.op === "pause") return { ok: true, state: { ...s, timer: pauseTimer(s.timer, now) } };
      return { ok: true, state: { ...s, timer: resetTimer(s.timer) } };
  }
  return fail("طلب غير معروف.");
}

/** What the TV may see: no question before it is shown, no answer before it is revealed, no notes. */
export function possessionPublic(s: PossessionState, players: Player[]): PossessionPublic {
  const name = (id: string) => players.find((p) => p.id === id)?.name ?? "لاعب";
  const row = (t: TeamIndex) => s.lineup[t].map((id) => ({ id, name: name(id), marked: s.marks.includes(id), banned: s.status === "playing" && isBanned(s, id) }));
  return {
    status: s.status,
    briefing: s.status === "playing" && !!s.briefing,
    answerSec: s.answerSec,
    round: s.round,
    scores: s.scores,
    lineup: [row(0), row(1)],
    stage: s.stage,
    phase: s.phase,
    stealTeam: s.stealTeam,
    question: s.questionShown && s.question ? s.question.text : null,
    answer: s.answerShown && s.question ? s.question.answer : null,
    responder: s.responder ? { ...s.responder, name: name(s.responder.playerId) } : null,
    lastJudgement: s.lastJudgement,
    lastClaim: s.lastClaim,
    winner: s.winner,
    timer: s.timer,
  };
}
