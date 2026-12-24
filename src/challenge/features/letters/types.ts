import type { GameStatus, HistoryEntry, TeamIndex, Timer } from "../../shared/types";

/**
 * حروف (rules answered 2026-12-20):
 * - A 5×5 board of hexagons, one letter in each. One team links the top edge to the
 *   bottom edge, the other links the right edge to the left edge.
 * - The host picks the first letter; after that, the team that answers right picks the next one.
 * - Players buzz from their phones; the first team to buzz answers. A wrong answer passes
 *   the chance to the other team. If both miss, the letter stays in play and the buzzers open
 *   again by themselves, until someone answers. The host may swap the question (never the letter).
 * - The buzzers are open from the moment a question is loaded, while the host reads it out; he
 *   never opens them himself (asked 2026-12-24).
 * - The host clicks every letter on the board; the picking team just says which one.
 * - The questions come from the bank, filed under their letter.
 * - Each board won is 1 point; the host sets how many boards.
 */
export type LettersStage =
  | "pick" //      choose the next cell
  | "ready" //     cell chosen, no question yet (or closed buzzers, in games saved before 2026-12-24)
  | "buzzing" //   buzzers open
  | "answering" // a team has the turn
  | "cell-done" // the question is over
  | "board-done"; // a team linked its edges

export type LetterCell = { letter: string; owner: TeamIndex | null };

export type LettersState = {
  status: GameStatus;
  totalBoards: number;
  /** Player ids per team taking part. */
  lineup: [string[], string[]];
  /** The team that links top to bottom; the other links right to left. */
  vertical: TeamIndex;
  /** 1-based number of the board being played. */
  board: number;
  /** Boards won. */
  scores: [number, number];
  history: HistoryEntry[];
  timer: Timer;
  stage: LettersStage;
  /** 25 cells, row by row from the top. */
  cells: LetterCell[];
  /** Who chooses the next cell; null means the host (the first cell of a board). */
  picker: TeamIndex | null;
  cell: number | null;
  /** Set once the buzzers opened on this cell: from then on the letter can't change, only the question. */
  locked?: boolean;
  question: { id: string | null; text: string; answer: string; notes: string } | null;
  questionShown: boolean;
  answerShown: boolean;
  responder: { team: TeamIndex; playerId: string | null } | null;
  tried: [boolean, boolean];
  lastJudgement: { team: TeamIndex; correct: boolean; at: number } | null;
  /** Set when a board is won: the winner and the cells of its winning chain. */
  boardWinner: TeamIndex | null;
  path: number[];
  usedQuestionIds: string[];
  /** The rules are on the TV; play waits until the host begins. */
  briefing?: boolean;
};

export type LettersAction =
  | { type: "configure"; totalBoards?: number; lineup?: [string[], string[]]; vertical?: TeamIndex }
  | { type: "start" }
  | { type: "pause" }
  | { type: "resume" }
  | { type: "finish" }
  | { type: "shuffle" }
  | { type: "pick"; cell: number }
  | { type: "load"; question: { id: string | null; text: string; answer: string; notes: string } }
  | { type: "show-question" }
  | { type: "open-buzzers" }
  | { type: "buzz"; playerId: string }
  | { type: "set-responder"; team: TeamIndex }
  | { type: "judge"; correct: boolean }
  | { type: "reveal-answer" }
  | { type: "close-cell" }
  | { type: "next-cell" }
  | { type: "next-board" }
  | { type: "timer"; op: "start" | "pause" | "reset"; sec?: number }
  /** Show or hide the rules on the TV. */
  | { type: "rules"; show: boolean };

export type LettersPublic = {
  status: GameStatus;
  briefing: boolean;
  totalBoards: number;
  board: number;
  scores: [number, number];
  vertical: TeamIndex;
  stage: LettersStage;
  cells: LetterCell[];
  picker: TeamIndex | null;
  cell: number | null;
  question: string | null;
  answer: string | null;
  responder: { team: TeamIndex; playerName: string | null } | null;
  tried: [boolean, boolean];
  lastJudgement: LettersState["lastJudgement"];
  boardWinner: TeamIndex | null;
  path: number[];
  timer: Timer;
};
