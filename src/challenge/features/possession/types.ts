import type { GameStatus, HistoryEntry, TeamIndex, Timer } from "../../shared/types";

/**
 * الاستحواذ (rules answered 2026-12-21):
 * - Two teams, up to 3 players each. Every player has one slot for a green mark.
 * - Players buzz from their phones; the first to buzz answers. A player who has a
 *   green mark can't buzz.
 * - A right answer gives the answerer a choice: put a mark on himself, or take a mark
 *   away from an opponent player he chooses (then he gets no mark himself).
 * - The buzzers are open from the moment a question is loaded, before it is on the TV:
 *   the host reads it out and shows it when he likes (asked 2026-12-24).
 * - A wrong answer passes the question to the other team: only its players (without a
 *   mark) can buzz, for 20 seconds. If they miss too, or nobody buzzes in time, the buzzers open to everyone without a mark, again
 *   and again, until someone answers right or the host cancels the question.
 * - The answer timer is for show: it stops at zero and the host judges.
 * - The first team whose players all have a green mark wins.
 * - Host tools for a cheating player (asked 2026-12-21): bar him from answering for one
 *   question, or take his mark away (nobody gets it).
 */
export type PossessionStage =
  | "load" //      no question yet
  | "ready" //     question loaded, buzzers closed (only in games saved before 2026-12-24)
  | "buzzing" //   buzzers open (who may buzz depends on `phase`)
  | "answering" // a player has the turn
  | "reward" //    right answer: mark himself or take one from the opponent
  | "done"; //     question over

/** open: everyone without a mark · steal: only `stealTeam` (after a wrong answer) · all: everyone again (they missed too, or ran out of time). */
export type PossessionPhase = "open" | "steal" | "all";

export const POSSESSION_TEAM_MAX = 3;
/** At most this many flags fly at once (both teams); then a right answer must take one down. */
export const POSSESSION_FLAG_CAP = 3;

/** Seconds the other team has the buzzers to itself after a wrong answer. */
export const POSSESSION_STEAL_SEC = 20;

export type PossessionQuestion = { id: string | null; text: string; answer: string; notes: string };

export type PossessionJudgement = { playerId: string; team: TeamIndex; correct: boolean; at: number };

/** What the right answer did: marked the answerer, or took the mark of `from`. */
export type PossessionClaim = { by: string; team: TeamIndex; kind: "self" | "pull"; from: string | null; at: number };

export type PossessionState = {
  status: GameStatus;
  /** Player ids per team taking part (1 to 3). */
  lineup: [string[], string[]];
  /** Players holding a green mark. */
  marks: string[];
  /** Green marks per team (follows `marks`). */
  scores: [number, number];
  /** Seconds on the answer timer. */
  answerSec: number;
  /** 1-based number of the question being played. */
  round: number;
  history: HistoryEntry[];
  /** The answer countdown; after a wrong answer, the other team's window. */
  timer: Timer;
  stage: PossessionStage;
  phase: PossessionPhase;
  stealTeam: TeamIndex | null;
  question: PossessionQuestion | null;
  questionShown: boolean;
  answerShown: boolean;
  responder: { playerId: string; team: TeamIndex } | null;
  lastJudgement: PossessionJudgement | null;
  lastClaim: PossessionClaim | null;
  winner: TeamIndex | null;
  usedQuestionIds: string[];
  /** The rules are on the TV; play waits until the host begins. */
  briefing?: boolean;
  /** Players barred from answering, each for one question (by round number). */
  bans?: { playerId: string; round: number }[];
};

export type PossessionAction =
  | { type: "configure"; lineup?: [string[], string[]]; answerSec?: number }
  | { type: "start" }
  | { type: "pause" }
  | { type: "resume" }
  | { type: "finish" }
  | { type: "load"; question: PossessionQuestion }
  | { type: "show-question" }
  /** For a game saved with a question loaded and the buzzers still closed. */
  | { type: "open-buzzers" }
  /** Sent by the server when the other team's window runs out. */
  | { type: "steal-over" }
  | { type: "buzz"; playerId: string }
  /** The host picks who buzzed first (a phone that isn't connected). */
  | { type: "set-responder"; playerId: string }
  | { type: "judge"; correct: boolean }
  | { type: "claim"; kind: "self" }
  | { type: "claim"; kind: "pull"; playerId: string }
  | { type: "reveal-answer" }
  | { type: "cancel-question" }
  | { type: "next-question" }
  | { type: "timer"; op: "start" | "pause" | "reset" }
  /** Cheating: bar the player from answering this question (the next one when none is open). */
  | { type: "ban"; playerId: string }
  | { type: "unban"; playerId: string }
  /** Cheating: take the player's mark away. */
  | { type: "strip"; playerId: string }
  /** Show or hide the rules on the TV. */
  | { type: "rules"; show: boolean };

export type PossessionSlot = { id: string; name: string; marked: boolean; banned: boolean };

export type PossessionPublic = {
  status: GameStatus;
  briefing: boolean;
  answerSec: number;
  round: number;
  scores: [number, number];
  /** The players per team, in lineup order, with their marks. */
  lineup: [PossessionSlot[], PossessionSlot[]];
  stage: PossessionStage;
  phase: PossessionPhase;
  stealTeam: TeamIndex | null;
  question: string | null;
  answer: string | null;
  responder: { playerId: string; team: TeamIndex; name: string } | null;
  lastJudgement: PossessionJudgement | null;
  lastClaim: PossessionClaim | null;
  winner: TeamIndex | null;
  timer: Timer;
};
