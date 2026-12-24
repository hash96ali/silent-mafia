import { makeTimer, pauseTimer, resetTimer, startTimer } from "../../shared/timer";
import type { Player, Team, TeamIndex } from "../../shared/types";
import type { LetterCell, LettersAction, LettersPublic, LettersState } from "./types";

export const SIZE = 5;
export const ARABIC_LETTERS = ["ا", "ب", "ت", "ث", "ج", "ح", "خ", "د", "ذ", "ر", "ز", "س", "ش", "ص", "ض", "ط", "ظ", "ع", "غ", "ف", "ق", "ك", "ل", "م", "ن", "ه", "و", "ي"];
export const LETTERS_DEFAULTS = { totalBoards: 3, timerSec: 30 };

/** The rules as read out before play (TV and host panel), in the host's own wording. */
export function lettersRules(): string[] {
  return [
    "كل فريق يوصّل الطرفين اللي بلونه.",
    "كل سؤال جوابه يبدأ بالحرف المختار.",
    "الشخص اللي يضغط الزر يجاوب، ممنوع يجاوب عنه زميله.",
  ];
}

/** 25 different letters in a random order. */
export function dealLetters(rng: () => number): LetterCell[] {
  const pool = [...ARABIC_LETTERS];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, SIZE * SIZE).map((letter) => ({ letter, owner: null }));
}

/**
 * Neighbours on the hexagon board. Rows are offset like a honeycomb: every odd row
 * (the 2nd and 4th) sits half a cell to the right.
 */
export function neighbours(i: number): number[] {
  const r = Math.floor(i / SIZE);
  const c = i % SIZE;
  const odd = r % 2 === 1;
  const d = odd
    ? [[-1, 0], [-1, 1], [0, -1], [0, 1], [1, 0], [1, 1]]
    : [[-1, -1], [-1, 0], [0, -1], [0, 1], [1, -1], [1, 0]];
  return d
    .map(([dr, dc]) => [r + dr, c + dc])
    .filter(([rr, cc]) => rr >= 0 && rr < SIZE && cc >= 0 && cc < SIZE)
    .map(([rr, cc]) => rr * SIZE + cc);
}

/** The chain of the team's cells linking its two edges, or null. Top–bottom when `vertical`, else side to side. */
export function winningPath(cells: LetterCell[], team: TeamIndex, vertical: boolean): number[] | null {
  const pos = (i: number) => (vertical ? Math.floor(i / SIZE) : i % SIZE);
  const starts = cells.map((_, i) => i).filter((i) => cells[i].owner === team && pos(i) === 0);
  const prev = new Map<number, number>();
  const seen = new Set(starts);
  const queue = [...starts];
  while (queue.length) {
    const i = queue.shift()!;
    if (pos(i) === SIZE - 1) {
      const path = [i];
      for (let p = prev.get(i); p !== undefined; p = prev.get(p)) path.unshift(p);
      return path;
    }
    for (const n of neighbours(i)) {
      if (seen.has(n) || cells[n].owner !== team) continue;
      seen.add(n);
      prev.set(n, i);
      queue.push(n);
    }
  }
  return null;
}

export function initLetters(): LettersState {
  return {
    status: "setup",
    totalBoards: LETTERS_DEFAULTS.totalBoards,
    lineup: [[], []],
    vertical: 0,
    board: 0,
    scores: [0, 0],
    history: [],
    timer: makeTimer(LETTERS_DEFAULTS.timerSec),
    stage: "pick",
    cells: [],
    picker: null,
    cell: null,
    question: null,
    questionShown: false,
    answerShown: false,
    responder: null,
    tried: [false, false],
    lastJudgement: null,
    boardWinner: null,
    path: [],
    usedQuestionIds: [],
  };
}

/** Reset keeps the setup and the played questions, and clears play. */
export function resetLetters(s: LettersState): LettersState {
  return { ...initLetters(), totalBoards: s.totalBoards, lineup: s.lineup, vertical: s.vertical, timer: resetTimer(s.timer), usedQuestionIds: s.usedQuestionIds ?? [] };
}

export type LettersCtx = { now: number; players: Player[]; teams?: [Team, Team]; rng?: () => number };
type Result = { ok: true; state: LettersState } | { ok: false; error: string };

const other = (t: TeamIndex): TeamIndex => (t === 0 ? 1 : 0);
const fail = (error: string): Result => ({ ok: false, error });

export function lettersTeamOf(s: LettersState, playerId: string): TeamIndex | null {
  if (s.lineup[0].includes(playerId)) return 0;
  if (s.lineup[1].includes(playerId)) return 1;
  return null;
}

/** A fresh question slot, keeping the cells and who picks. */
const clearQuestion = (s: LettersState) => ({
  locked: false,
  question: null,
  questionShown: false,
  answerShown: false,
  responder: null,
  tried: [false, false] as [boolean, boolean],
  lastJudgement: null,
  usedQuestionIds: s.question?.id ? [...new Set([...(s.usedQuestionIds ?? []), s.question.id])] : (s.usedQuestionIds ?? []),
});

export function reduceLetters(s: LettersState, a: LettersAction, ctx: LettersCtx): Result {
  const { now } = ctx;
  const rng = ctx.rng ?? Math.random;
  const log = (text: string) => [...s.history, { at: now, round: s.board, text }];
  const name = (id: string | null) => ctx.players.find((p) => p.id === id)?.name ?? null;
  const teamName = (t: TeamIndex) => ctx.teams?.[t].name ?? `الفريق ${t + 1}`;

  switch (a.type) {
    case "configure": {
      if (s.status !== "setup") return fail("يمكن تغيير الإعدادات قبل بدء اللعبة فقط.");
      const next = { ...s };
      if (a.totalBoards !== undefined) {
        if (!Number.isInteger(a.totalBoards) || a.totalBoards < 1 || a.totalBoards > 15) return fail("عدد اللوحات من 1 إلى 15.");
        next.totalBoards = a.totalBoards;
      }
      if (a.vertical !== undefined) {
        if (a.vertical !== 0 && a.vertical !== 1) return fail("اختر الفريق.");
        next.vertical = a.vertical;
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
      return { ok: true, state: { ...s, status: "playing", board: 1, stage: "pick", picker: null, cells: dealLetters(rng), briefing: true, history: [{ at: now, round: 1, text: "بدأت حروف: اللوحة 1" }] } };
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

  if (a.type === "rules") {
    if (a.show && s.stage !== "pick" && s.stage !== "board-done") return fail("اعرض القوانين بين الأسئلة.");
    return { ok: true, state: { ...s, briefing: !!a.show } };
  }
  // Shuffling the board and the timer are fine while the rules are up; play waits.
  if (s.briefing && a.type !== "shuffle" && a.type !== "timer") return fail("القوانين على الشاشة. ابدأ اللعب أولًا.");

  switch (a.type) {
    case "shuffle":
      if (s.cells.some((c) => c.owner !== null) || s.stage !== "pick") return fail("تغيير الحروف قبل أول خلية في اللوحة فقط.");
      return { ok: true, state: { ...s, cells: dealLetters(rng) } };
    case "pick": {
      // The letter can change until someone buzzes; the question never shows on the TV.
      if (s.stage !== "pick" && s.stage !== "ready" && s.stage !== "buzzing") return fail("اختيار الحرف بين الأسئلة فقط.");
      if (s.locked) return fail("الحرف ثابت بعد ما أحد ضغط. تقدر تغيّر السؤال بس.");
      const c = s.cells[a.cell];
      if (!Number.isInteger(a.cell) || !c) return fail("خلية غير معروفة.");
      if (c.owner !== null) return fail("هذه الخلية محجوزة.");
      const by = s.picker === null ? "المقدّم" : teamName(s.picker);
      return { ok: true, state: { ...s, stage: "ready", cell: a.cell, question: null, questionShown: false, answerShown: false, tried: [false, false], responder: null, history: log(`${by} اختار حرف «${c.letter}»`) } };
    }
    case "load": {
      // Also while someone answers: after both teams missed, a quick press mustn't keep the host from swapping.
      if (s.stage !== "ready" && s.stage !== "buzzing" && s.stage !== "answering") return fail("اختر الحرف أولًا.");
      const text = String(a.question?.text ?? "").trim();
      if (!text) return fail("اكتب السؤال.");
      // The buzzers open at once: the host reads the question out while they're open.
      // A swapped question starts hidden and fresh; the one it replaces counts as used.
      const swapped = !!s.question;
      const used = s.question?.id ? [...new Set([...(s.usedQuestionIds ?? []), s.question.id])] : (s.usedQuestionIds ?? []);
      return {
        ok: true,
        state: {
          ...s,
          stage: "buzzing",
          responder: null,
          // Swapped while someone was answering: his countdown ends with him.
          timer: s.stage === "answering" ? pauseTimer(s.timer, now) : s.timer,
          question: { id: a.question.id ?? null, text, answer: String(a.question.answer ?? "").trim(), notes: String(a.question.notes ?? "").trim() },
          questionShown: false,
          answerShown: false,
          usedQuestionIds: used,
          lastJudgement: swapped ? null : s.lastJudgement,
          tried: [false, false],
          history: swapped && s.locked ? log("تغيّر السؤال") : s.history,
        },
      };
    }
    case "show-question":
      if (!s.question) return fail("لا يوجد سؤال.");
      return { ok: true, state: { ...s, questionShown: true } };
    case "open-buzzers":
      // Loading opens them already; this is for games saved with a question loaded and closed buzzers.
      if (s.stage === "buzzing") return { ok: true, state: s };
      if (s.stage !== "ready" || !s.question) return fail("حمّل السؤال أولًا.");
      return { ok: true, state: { ...s, stage: "buzzing", tried: [false, false], responder: null } };
    case "buzz": {
      if (s.stage !== "buzzing") return fail("الأزرار مغلقة.");
      const team = lettersTeamOf(s, a.playerId);
      if (team === null) return fail("أنت لست في هذه اللعبة.");
      if (s.tried[team]) return fail("فريقك أجاب على هذا السؤال.");
      return { ok: true, state: { ...s, stage: "answering", locked: true, responder: { team, playerId: a.playerId }, history: log(`ضغط أولًا: ${name(a.playerId)}`) } };
    }
    case "set-responder":
      if (s.stage !== "buzzing") return fail("الأزرار ليست مفتوحة.");
      if (a.team !== 0 && a.team !== 1) return fail("اختر الفريق.");
      if (s.tried[a.team]) return fail("هذا الفريق أجاب على هذا السؤال.");
      return { ok: true, state: { ...s, stage: "answering", locked: true, responder: { team: a.team, playerId: null } } };
    case "judge": {
      if (s.stage !== "answering" || !s.responder || s.cell === null) return fail("لا يوجد فريق يجيب.");
      const team = s.responder.team;
      const judged = { team, correct: !!a.correct, at: now };
      const letter = s.cells[s.cell].letter;
      if (a.correct) {
        const cells = s.cells.map((c, i) => (i === s.cell ? { ...c, owner: team } : c));
        const path = winningPath(cells, team, team === s.vertical);
        const base = { ...s, cells, picker: team, answerShown: true, lastJudgement: judged, timer: pauseTimer(s.timer, now) };
        if (path) {
          const scores: [number, number] = [...s.scores];
          scores[team] += 1;
          return { ok: true, state: { ...base, scores, stage: "board-done", boardWinner: team, path, history: log(`«${letter}» لـ ${teamName(team)}، وفاز باللوحة ${s.board} (+1)`) } };
        }
        return { ok: true, state: { ...base, stage: "cell-done", history: log(`«${letter}» لـ ${teamName(team)}`) } };
      }
      const tried: [boolean, boolean] = [...s.tried];
      tried[team] = true;
      const opp = other(team);
      if (!tried[opp]) {
        // Wrong: the chance passes straight to the other team.
        return { ok: true, state: { ...s, tried, responder: { team: opp, playerId: null }, lastJudgement: judged, history: log(`إجابة خاطئة: ${teamName(team)}، الفرصة لـ ${teamName(opp)}`) } };
      }
      // Both missed: the letter stays in play and the buzzers open again for both teams.
      return { ok: true, state: { ...s, tried: [false, false], stage: "buzzing", responder: null, lastJudgement: judged, timer: pauseTimer(s.timer, now), history: log(`أخطأ الفريقان، «${letter}» مستمرة`) } };
    }
    case "reveal-answer":
      if (!s.question) return fail("لا يوجد سؤال.");
      return { ok: true, state: { ...s, answerShown: true } };
    case "close-cell":
      if (s.stage !== "ready" && s.stage !== "buzzing" && s.stage !== "answering") return fail("لا يوجد سؤال مفتوح.");
      return { ok: true, state: { ...s, stage: "cell-done", responder: null, timer: pauseTimer(s.timer, now), history: log("أُغلق السؤال بدون فائز") } };
    case "next-cell":
      if (s.stage !== "cell-done") return fail("أنهِ السؤال أولًا.");
      return { ok: true, state: { ...s, ...clearQuestion(s), stage: "pick", cell: null, timer: resetTimer(s.timer) } };
    case "next-board": {
      if (s.stage !== "board-done") return fail("اللوحة لم تنته.");
      const fresh = { ...clearQuestion(s), cell: null, boardWinner: null, path: [], picker: null, timer: resetTimer(s.timer) };
      if (s.board >= s.totalBoards) return { ok: true, state: { ...s, ...fresh, status: "finished", history: log("انتهت اللوحات") } };
      return { ok: true, state: { ...s, ...fresh, board: s.board + 1, stage: "pick", cells: dealLetters(rng), history: log(`اللوحة ${s.board + 1}`) } };
    }
    case "timer":
      if (a.op === "start") return { ok: true, state: { ...s, timer: startTimer(s.timer, now) } };
      if (a.op === "pause") return { ok: true, state: { ...s, timer: pauseTimer(s.timer, now) } };
      if (a.sec !== undefined && (a.sec < 1 || a.sec > 600)) return fail("الوقت من 1 إلى 600 ثانية.");
      return { ok: true, state: { ...s, timer: resetTimer(s.timer, a.sec) } };
  }
  return fail("طلب غير معروف.");
}

/** What the TV may see: no question before it is shown, no answer before it is revealed, no notes. */
export function lettersPublic(s: LettersState, players: Player[]): LettersPublic {
  return {
    status: s.status,
    briefing: s.status === "playing" && !!s.briefing,
    totalBoards: s.totalBoards,
    board: s.board,
    scores: s.scores,
    vertical: s.vertical,
    stage: s.stage,
    cells: s.cells,
    picker: s.picker,
    cell: s.cell,
    // حروف never shows the question on the TV: the host reads it out.
    question: null,
    answer: s.answerShown && s.question ? s.question.answer : null,
    responder: s.responder ? { team: s.responder.team, playerName: players.find((p) => p.id === s.responder!.playerId)?.name ?? null } : null,
    tried: s.tried,
    lastJudgement: s.lastJudgement,
    boardWinner: s.boardWinner,
    path: s.path,
    timer: s.timer,
  };
}
