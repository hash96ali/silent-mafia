import type { GameStatus, HistoryEntry, TeamIndex, Timer } from "../../shared/types";

/**
 * سين جيم: a question, the first team to buzz answers; a wrong answer passes
 * the chance to the other team. A round is one question.
 */
export type SinJeemStage =
  | "pick" //      no question loaded yet
  | "ready" //     question loaded (maybe not shown yet)
  | "buzzing" //   buzzers open, waiting for the first press
  | "answering" // a team has the turn
  | "done"; //     round over

export type SinJeemState = {
  status: GameStatus;
  totalRounds: number;
  points: number;
  /** Player ids per team taking part. */
  lineup: [string[], string[]];
  round: number;
  scores: [number, number];
  history: HistoryEntry[];
  timer: Timer;
  stage: SinJeemStage;
  question: { id: string | null; text: string; answer: string; notes: string } | null;
  questionShown: boolean;
  answerShown: boolean;
  responder: { team: TeamIndex; playerId: string | null } | null;
  /** Teams that already answered this question wrong. */
  tried: [boolean, boolean];
  /** Last judgement, for the display's correct/wrong effect. */
  lastJudgement: { team: TeamIndex; correct: boolean; at: number } | null;
  /** Team that scored this round (null: nobody). Set when the round is done. */
  roundWinner: TeamIndex | null;
  /** Bank questions already played, so the host doesn't repeat them. */
  usedQuestionIds: string[];
};

export type SinJeemAction =
  | { type: "configure"; totalRounds?: number; points?: number; lineup?: [string[], string[]] }
  | { type: "start" }
  | { type: "pause" }
  | { type: "resume" }
  | { type: "finish" }
  | { type: "load"; question: { id: string | null; text: string; answer: string; notes: string } }
  | { type: "show-question" }
  | { type: "open-buzzers" }
  | { type: "buzz"; playerId: string }
  | { type: "set-responder"; team: TeamIndex }
  | { type: "judge"; correct: boolean }
  | { type: "reveal-answer" }
  | { type: "close-round" }
  | { type: "next-round" }
  | { type: "timer"; op: "start" | "pause" | "reset"; sec?: number };

export type SinJeemPublic = {
  status: GameStatus;
  totalRounds: number;
  points: number;
  round: number;
  scores: [number, number];
  stage: SinJeemStage;
  /** Only once the host shows it. */
  question: string | null;
  /** Only once the host reveals it. */
  answer: string | null;
  responder: { team: TeamIndex; playerName: string | null } | null;
  tried: [boolean, boolean];
  lastJudgement: SinJeemState["lastJudgement"];
  roundWinner: TeamIndex | null;
  timer: Timer;
  winner: TeamIndex | "draw" | null;
};
