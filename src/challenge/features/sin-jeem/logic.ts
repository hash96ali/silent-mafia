import { makeTimer, pauseTimer, resetTimer, startTimer } from "../../shared/timer";
import type { Player, Team, TeamIndex } from "../../shared/types";
import type { SinJeemAction, SinJeemPublic, SinJeemState } from "./types";

export const SIN_JEEM_DEFAULTS = { totalRounds: 5, points: 1, timerSec: 30 };

export function initSinJeem(): SinJeemState {
  return {
    status: "setup",
    totalRounds: SIN_JEEM_DEFAULTS.totalRounds,
    points: SIN_JEEM_DEFAULTS.points,
    lineup: [[], []],
    round: 0,
    scores: [0, 0],
    history: [],
    timer: makeTimer(SIN_JEEM_DEFAULTS.timerSec),
    stage: "pick",
    question: null,
    questionShown: false,
    answerShown: false,
    responder: null,
    tried: [false, false],
    lastJudgement: null,
    roundWinner: null,
    usedQuestionIds: [],
  };
}

/** Reset keeps the setup (rounds, points, players) and clears play. */
export function resetSinJeem(s: SinJeemState): SinJeemState {
  // Played questions stay marked, so a rematch doesn't repeat them.
  return { ...initSinJeem(), totalRounds: s.totalRounds, points: s.points, lineup: s.lineup, timer: resetTimer(s.timer), usedQuestionIds: s.usedQuestionIds ?? [] };
}

export type Ctx = { now: number; players: Player[]; teams?: [Team, Team] };
type Result = { ok: true; state: SinJeemState } | { ok: false; error: string };

const other = (t: TeamIndex): TeamIndex => (t === 0 ? 1 : 0);
const fail = (error: string): Result => ({ ok: false, error });

export function teamOf(s: SinJeemState, playerId: string): TeamIndex | null {
  if (s.lineup[0].includes(playerId)) return 0;
  if (s.lineup[1].includes(playerId)) return 1;
  return null;
}

export function reduceSinJeem(s: SinJeemState, a: SinJeemAction, ctx: Ctx): Result {
  const { now } = ctx;
  const log = (text: string) => [...s.history, { at: now, round: s.round, text }];
  const name = (id: string | null) => ctx.players.find((p) => p.id === id)?.name ?? null;
  const teamName = (t: TeamIndex) => ctx.teams?.[t].name ?? `الفريق ${t + 1}`;

  switch (a.type) {
    case "configure": {
      if (s.status !== "setup") return fail("يمكن تغيير الإعدادات قبل بدء اللعبة فقط.");
      const next = { ...s };
      if (a.totalRounds !== undefined) {
        if (!Number.isInteger(a.totalRounds) || a.totalRounds < 1 || a.totalRounds > 50) return fail("عدد الجولات من 1 إلى 50.");
        next.totalRounds = a.totalRounds;
      }
      if (a.points !== undefined) {
        if (!Number.isInteger(a.points) || a.points < 1 || a.points > 100) return fail("النقاط من 1 إلى 100.");
        next.points = a.points;
      }
      if (a.lineup) {
        const known = new Set(ctx.players.map((p) => p.id));
        const [l0, l1] = a.lineup;
        if ([...l0, ...l1].some((id) => !known.has(id))) return fail("لاعب غير معروف.");
        if (l0.some((id) => l1.includes(id))) return fail("اللاعب لا يكون في الفريقين.");
        next.lineup = [[...l0], [...l1]];
      }
      return { ok: true, state: next };
    }
    case "start":
      if (s.status !== "setup") return fail("اللعبة بدأت بالفعل.");
      if (s.lineup[0].length === 0 || s.lineup[1].length === 0) return fail("كل فريق يحتاج لاعبًا واحدًا على الأقل.");
      return { ok: true, state: { ...s, status: "playing", round: 1, stage: "pick", history: [{ at: now, round: 1, text: "بدأت اللعبة" }] } };
    case "pause":
      if (s.status !== "playing") return fail("اللعبة ليست قيد اللعب.");
      return { ok: true, state: { ...s, status: "paused", timer: pauseTimer(s.timer, now) } };
    case "resume":
      if (s.status !== "paused") return fail("اللعبة ليست متوقفة.");
      return { ok: true, state: { ...s, status: "playing" } };
    case "finish":
      if (s.status === "setup" || s.status === "finished") return fail("لا توجد لعبة جارية.");
      return { ok: true, state: { ...s, status: "finished", timer: pauseTimer(s.timer, now), history: log("انتهت اللعبة") } };
  }

  if (s.status === "paused") return fail("اللعبة متوقفة مؤقتًا.");
  if (s.status !== "playing") return fail("اللعبة ليست قيد اللعب.");

  switch (a.type) {
    case "load": {
      if (s.stage !== "pick" && s.stage !== "ready") return fail("لا يمكن تغيير السؤال الآن.");
      const text = a.question.text.trim();
      if (!text) return fail("اكتب السؤال.");
      return {
        ok: true,
        state: {
          ...s,
          stage: "ready",
          question: { ...a.question, text, answer: a.question.answer.trim(), notes: a.question.notes.trim() },
          questionShown: false,
          answerShown: false,
          responder: null,
          tried: [false, false],
          lastJudgement: null,
        },
      };
    }
    case "show-question":
      if (!s.question) return fail("لا يوجد سؤال.");
      return { ok: true, state: { ...s, questionShown: true } };
    case "open-buzzers":
      if (s.stage !== "ready") return fail("حمّل السؤال أولًا.");
      return { ok: true, state: { ...s, stage: "buzzing", questionShown: true } };
    case "buzz": {
      if (s.stage !== "buzzing") return fail("الأزرار مغلقة.");
      const team = teamOf(s, a.playerId);
      if (team === null) return fail("أنت لست في هذه اللعبة.");
      if (s.tried[team]) return fail("فريقك أجاب على هذا السؤال.");
      return {
        ok: true,
        state: { ...s, stage: "answering", responder: { team, playerId: a.playerId }, history: log(`ضغط أولًا: ${name(a.playerId)}`) },
      };
    }
    case "set-responder":
      if (s.stage !== "buzzing") return fail("الأزرار ليست مفتوحة.");
      if (s.tried[a.team]) return fail("هذا الفريق أجاب على هذا السؤال.");
      return { ok: true, state: { ...s, stage: "answering", responder: { team: a.team, playerId: null } } };
    case "judge": {
      if (s.stage !== "answering" || !s.responder) return fail("لا يوجد فريق يجيب.");
      const team = s.responder.team;
      const judged = { team, correct: a.correct, at: now };
      if (a.correct) {
        const scores: [number, number] = [...s.scores];
        scores[team] += s.points;
        return {
          ok: true,
          state: {
            ...s,
            scores,
            stage: "done",
            answerShown: true,
            roundWinner: team,
            lastJudgement: judged,
            timer: pauseTimer(s.timer, now),
            history: log(`إجابة صحيحة: ${teamName(team)} (+${s.points})`),
          },
        };
      }
      const tried: [boolean, boolean] = [...s.tried];
      tried[team] = true;
      const opp = other(team);
      if (!tried[opp]) {
        // Wrong: the chance passes straight to the other team.
        return {
          ok: true,
          state: { ...s, tried, responder: { team: opp, playerId: null }, lastJudgement: judged, history: log(`إجابة خاطئة: ${teamName(team)}، الفرصة لـ ${teamName(opp)}`) },
        };
      }
      return {
        ok: true,
        state: { ...s, tried, stage: "done", responder: null, roundWinner: null, lastJudgement: judged, timer: pauseTimer(s.timer, now), history: log("أخطأ الفريقان") },
      };
    }
    case "reveal-answer":
      if (!s.question) return fail("لا يوجد سؤال.");
      return { ok: true, state: { ...s, answerShown: true } };
    case "close-round":
      if (s.stage === "done" || s.stage === "pick") return fail("لا توجد جولة مفتوحة.");
      return { ok: true, state: { ...s, stage: "done", responder: null, roundWinner: null, timer: pauseTimer(s.timer, now), history: log("أُغلقت الجولة بدون نقاط") } };
    case "next-round": {
      if (s.stage !== "done") return fail("أنهِ الجولة الحالية أولًا.");
      const used = s.question?.id ? [...new Set([...(s.usedQuestionIds ?? []), s.question.id])] : (s.usedQuestionIds ?? []);
      const fresh = { usedQuestionIds: used, question: null, questionShown: false, answerShown: false, responder: null, tried: [false, false] as [boolean, boolean], lastJudgement: null, roundWinner: null, timer: resetTimer(s.timer) };
      if (s.round >= s.totalRounds) return { ok: true, state: { ...s, ...fresh, status: "finished", history: log("انتهت الجولات") } };
      return { ok: true, state: { ...s, ...fresh, round: s.round + 1, stage: "pick" } };
    }
    case "timer":
      if (a.op === "start") return { ok: true, state: { ...s, timer: startTimer(s.timer, now) } };
      if (a.op === "pause") return { ok: true, state: { ...s, timer: pauseTimer(s.timer, now) } };
      if (a.sec !== undefined && (a.sec < 1 || a.sec > 600)) return fail("الوقت من 1 إلى 600 ثانية.");
      return { ok: true, state: { ...s, timer: resetTimer(s.timer, a.sec) } };
  }
}

export function winnerOf(scores: [number, number]): TeamIndex | "draw" {
  if (scores[0] === scores[1]) return "draw";
  return scores[0] > scores[1] ? 0 : 1;
}

/** What the TV may see: no answer before reveal, no question before shown, no notes. */
export function sinJeemPublic(s: SinJeemState, players: Player[]): SinJeemPublic {
  return {
    status: s.status,
    totalRounds: s.totalRounds,
    points: s.points,
    round: s.round,
    scores: s.scores,
    stage: s.stage,
    question: s.questionShown && s.question ? s.question.text : null,
    answer: s.answerShown && s.question ? s.question.answer : null,
    responder: s.responder ? { team: s.responder.team, playerName: players.find((p) => p.id === s.responder!.playerId)?.name ?? null } : null,
    tried: s.tried,
    lastJudgement: s.lastJudgement,
    roundWinner: s.roundWinner,
    timer: s.timer,
    winner: s.status === "finished" ? winnerOf(s.scores) : null,
  };
}
