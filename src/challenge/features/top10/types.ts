import type { GameStatus, HistoryEntry, TeamIndex, Timer } from "../../shared/types";

/**
 * توب 10 (rules answered 2026-12-20):
 * - Two teams. Each question has ten ranked answers; an answer is worth its rank
 *   (rank 1 = 1 point … rank 10 = 10 points).
 * - The teams answer by turns, one answer per turn, right or wrong: after every answer
 *   the turn passes to the other team.
 * - A wrong answer (not among the ten) scores nothing and the turn passes at once.
 * - Each turn has a timer; when it runs out the turn counts as wrong and passes.
 * - The host ends each question (revealing whatever is left).
 * - Questions alternate who starts: team 1 starts the first, team 2 the second, and so on.
 * - The host sets how many questions; most points wins.
 */
export type Top10Stage =
  | "load" //    no question yet
  | "ready" //   question loaded, not on the TV yet
  | "playing" // question shown, a team has the turn
  | "done"; //   question over, every answer shown

export const TOP10_SIZE = 10;

export type Top10Question = { id: string | null; text: string; answers: string[]; notes: string };

export type Top10Judgement = { team: TeamIndex; correct: boolean; rank: number | null; timeout?: boolean; at: number };

export type Top10State = {
  status: GameStatus;
  totalQuestions: number;
  /** Seconds per turn. */
  turnSec: number;
  /** 1-based number of the question being played. */
  round: number;
  scores: [number, number];
  history: HistoryEntry[];
  timer: Timer;
  stage: Top10Stage;
  question: Top10Question | null;
  /** Per rank (index 0 = rank 1): which team found it. */
  found: (TeamIndex | null)[];
  /** Per rank: shown on the TV (found, or revealed when the question ended). */
  shown: boolean[];
  /** The team whose turn it is. */
  turn: TeamIndex;
  /** Counts turns, so a late time-up never hits a newer turn. */
  turns: number;
  lastJudgement: Top10Judgement | null;
  usedQuestionIds: string[];
  /** The rules are on the TV; play waits until the host begins. */
  briefing?: boolean;
};

export type Top10Action =
  | { type: "configure"; totalQuestions?: number; turnSec?: number }
  | { type: "start" }
  | { type: "pause" }
  | { type: "resume" }
  | { type: "finish" }
  | { type: "load"; question: Top10Question }
  | { type: "show-question" }
  | { type: "correct"; rank: number }
  | { type: "wrong" }
  | { type: "time-up"; turns: number }
  | { type: "end-question" }
  | { type: "next-question" }
  | { type: "timer"; op: "start" | "pause" | "reset" }
  /** Show or hide the rules on the TV. */
  | { type: "rules"; show: boolean };

export type Top10Public = {
  status: GameStatus;
  totalQuestions: number;
  round: number;
  scores: [number, number];
  stage: Top10Stage;
  question: string | null;
  /** Ten rows, rank 1 first; text only once shown. */
  answers: { rank: number; text: string | null; team: TeamIndex | null }[];
  turn: TeamIndex;
  lastJudgement: Top10Judgement | null;
  timer: Timer;
  turnSec: number;
  briefing: boolean;
};
