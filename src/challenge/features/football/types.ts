import type { GameStatus, HistoryEntry, Level, TeamIndex, Timer } from "../../shared/types";

/**
 * معلومات كورة: one game made of up to 8 subcategories. The selected ones
 * share this session, its lineup (2 players per team) and its scoreboard,
 * but each keeps its own mechanics, rounds and internal scoring.
 */
export type SubId = "habd" | "acting" | "password" | "auction" | "commentator" | "bank" | "who" | "career";

export const SUB_IDS: SubId[] = ["habd", "acting", "password", "auction", "commentator", "bank", "who", "career"];

export const SUB_NAMES: Record<SubId, string> = {
  habd: "الهبد",
  acting: "بدون كلام",
  password: "كلمة السر",
  auction: "المزاد",
  commentator: "صوت معلق",
  bank: "بنك",
  who: "من اللاعب؟",
  career: "مسيرة لاعب",
};

export type SubCtx = { now: number; rng: () => number; teamName: (t: TeamIndex) => string };

/** A subcategory step. `award` is Football Information points to add; `log` goes in the history. */
export type SubResult<S> = { ok: true; state: S; award?: [number, number]; log?: string } | { ok: false; error: string };

// ---------- الهبد ----------
export type HabdState = {
  round: number;
  total: number;
  done: boolean;
  stage: "pick" | "question" | "revealed";
  question: { id: string | null; text: string; answer: number; notes: string } | null;
  questionShown: boolean;
  estimates: [number | null, number | null];
  estimatesShown: boolean;
  /** Set when the answer is revealed. */
  result: [number, number] | null;
  /** Bank questions already played this match, so the next round pulls a new one. */
  used?: string[];
};
export type HabdAction =
  | { type: "load"; question: { id: string | null; text: string; answer: number; notes: string } }
  | { type: "show-question" }
  | { type: "estimate"; team: TeamIndex; value: number }
  | { type: "show-estimates" }
  | { type: "reveal-answer" }
  | { type: "next-round" };

// ---------- بدون كلام (was التمثيل) ----------
export type ActingState = {
  turn: number;
  total: number;
  done: boolean;
  /** Numbered identities (1 to 10) the draw picks from. */
  list: { num: number; name: string }[];
  used: number[];
  stage: "pick" | "ready" | "acting" | "steal" | "over";
  current: { num: number; name: string } | null;
  revealed: boolean;
  timer: Timer;
  /** Who scored this turn (null: nobody). */
  result: TeamIndex | null;
};
export type ActingAction =
  | { type: "set-list"; names: string[] }
  | { type: "draw" }
  /** The team chose this number out loud; the host taps it. */
  | { type: "pick"; num: number }
  | { type: "start" }
  | { type: "correct" }
  | { type: "fail" }
  | { type: "steal"; correct: boolean }
  | { type: "reveal" }
  | { type: "timer"; op: "start" | "pause" | "reset" }
  | { type: "next-turn" };

// ---------- كلمة السر ----------
export type PasswordState = {
  round: number;
  total: number;
  done: boolean;
  stage: "pick" | "ready" | "playing" | "over";
  secret: { id: string | null; name: string; image: string | null } | null;
  /** The audience sees the player only when the host shows it. */
  shown: boolean;
  turnTeam: TeamIndex;
  turns: number;
  timer: Timer;
  result: TeamIndex | null;
};
export type PasswordAction =
  | { type: "load"; secret: { id: string | null; name: string; image: string | null } }
  | { type: "start"; team: TeamIndex }
  | { type: "next-turn" }
  /** Sent by the server when a turn's 30 seconds run out; `turns` guards against a late or repeated call. */
  | { type: "time-up"; turns: number }
  | { type: "correct" }
  | { type: "end" }
  | { type: "show"; shown: boolean }
  | { type: "timer"; op: "start" | "pause" | "reset" }
  | { type: "next-round" };

// ---------- المزاد ----------
export type AuctionState = {
  round: number;
  total: number;
  done: boolean;
  /** bidding: the teams bid at the host's screen; the TV doesn't show the question yet. */
  stage: "pick" | "bidding" | "won" | "answering" | "over";
  question: { id: string | null; text: string; notes: string } | null;
  questionShown: boolean;
  winner: { team: TeamIndex; bid: number } | null;
  timer: Timer;
  result: TeamIndex | null;
};
export type AuctionAction =
  | { type: "load"; question: { id: string | null; text: string; notes: string } }
  | { type: "show-question" }
  /** The host enters the team that won the bidding and its number. */
  | { type: "set-winner"; team: TeamIndex; bid: number }
  | { type: "start-answering" }
  | { type: "judge"; made: boolean }
  | { type: "timer"; op: "start" | "pause" | "reset" }
  | { type: "next-round" };

// ---------- صوت معلق ----------
export type Playback = { playing: boolean; startedAt: number | null; offset: number; seq: number };
export type CommentatorState = {
  round: number;
  total: number;
  done: boolean;
  stage: "pick" | "ready" | "over";
  clip: { id: string | null; media: string; answer: string; notes: string } | null;
  playback: Playback;
  answerShown: boolean;
  result: TeamIndex | null;
};
export type CommentatorAction =
  | { type: "load"; clip: { id: string | null; media: string; answer: string; notes: string } }
  | { type: "play" }
  | { type: "pause" }
  | { type: "replay" }
  | { type: "reveal-answer" }
  | { type: "award"; team: TeamIndex | null }
  | { type: "next-round" };

// ---------- بنك ----------
export type BankMode = "A" | "B";
export type BankState = {
  mode: BankMode;
  turnSec: number;
  /** 0-based; team = turnIndex % 2. */
  turnIndex: number;
  done: boolean;
  stage: "ready" | "running" | "over";
  balance: number;
  banks: [number, number];
  /** Which of the team's two players answers next (0 or 1). */
  playerIdx: 0 | 1;
  question: { id: string | null; text: string; answer: string } | null;
  usedIds: string[];
  /** Questions answered this turn; a turn ends at BANK_QUESTIONS or when time runs out. */
  asked?: number;
  timer: Timer;
};
export type BankQuestion = { id: string | null; text: string; answer: string };
export type BankAction =
  | { type: "configure"; mode?: BankMode; turnSec?: number }
  /** `next` puts the next question from the bank in front of the host straight away. */
  | { type: "start-turn"; next?: BankQuestion }
  | { type: "ask"; question: BankQuestion }
  | { type: "correct"; next?: BankQuestion }
  | { type: "wrong"; next?: BankQuestion }
  | { type: "bank" }
  | { type: "end-turn" }
  | { type: "next-turn" };

// ---------- من اللاعب؟ ----------
export type WhoState = {
  round: number;
  total: number;
  done: boolean;
  stage: "pick" | "ready" | "playing" | "over";
  item: { id: string | null; clues: string[]; answer: string; notes: string } | null;
  /** Clues shown so far (1 to 5). */
  revealed: number;
  /** Guessed wrong on the current clue: locked from the next clue's reveal. */
  pendingLock: [boolean, boolean];
  lockUntil: [number | null, number | null];
  answerShown: boolean;
  result: { team: TeamIndex; points: number } | null;
};
export type WhoAction =
  | { type: "load"; item: { id: string | null; clues: string[]; answer: string; notes: string } }
  | { type: "start" }
  | { type: "next-clue" }
  | { type: "guess"; team: TeamIndex; correct: boolean }
  | { type: "end" }
  | { type: "reveal-answer" }
  | { type: "next-round" };

// ---------- مسيرة لاعب ----------
export type CareerState = {
  round: number;
  total: number;
  done: boolean;
  stage: "pick" | "ready" | "playing" | "over";
  /** logos[i] is the club logo (a media id) for stages[i], if one was uploaded. */
  item: { id: string | null; stages: string[]; logos?: (string | null)[]; answer: string; notes: string } | null;
  revealed: number;
  answerShown: boolean;
  result: TeamIndex | null;
  /** Points the winner got (2 before the last stage, 1 after). */
  points?: number;
};
export type CareerAction =
  | { type: "load"; item: { id: string | null; stages: string[]; logos?: (string | null)[]; answer: string; notes: string } }
  | { type: "start" }
  | { type: "next-stage" }
  | { type: "reveal-all" }
  | { type: "award"; team: TeamIndex | null }
  | { type: "reveal-answer" }
  | { type: "next-round" };

// ---------- The whole game ----------
export type SubStates = {
  habd: HabdState;
  acting: ActingState;
  password: PasswordState;
  auction: AuctionState;
  commentator: CommentatorState;
  bank: BankState;
  who: WhoState;
  career: CareerState;
};
export type SubActions = {
  habd: HabdAction;
  acting: ActingAction;
  password: PasswordAction;
  auction: AuctionAction;
  commentator: CommentatorAction;
  bank: BankAction;
  who: WhoAction;
  career: CareerAction;
};

export type FootballState = {
  status: GameStatus;
  /** 2 player ids per team. */
  lineup: [string[], string[]];
  selected: SubId[];
  current: SubId | null;
  completed: SubId[];
  /** The Football Information scoreboard. Internal scores (like Bank's) never go here. */
  scores: [number, number];
  history: HistoryEntry[];
  lastAward: { at: number; award: [number, number] } | null;
  /** Points won in each round type, for the final results. Missing in games saved before it existed. */
  bySub?: Partial<Record<SubId, [number, number]>>;
  /** The current round type's rules are on the TV; play waits until the host begins. */
  briefing?: boolean;
  /** Bank items already drawn this match, so random draws don't repeat. */
  drawn?: string[];
  /** The match's level, picked before it starts. Bank draws only take questions of this level (or with none); «بنك» itself mixes every level. */
  level?: Level;
  subs: SubStates;
};

export type FootballAction =
  | { type: "configure"; selected?: SubId[]; lineup?: [string[], string[]]; totals?: Partial<Record<SubId, number>>; level?: Level }
  | { type: "start" }
  | { type: "pause" }
  | { type: "resume" }
  | { type: "finish" }
  | { type: "open"; sub: SubId }
  | { type: "rules"; show: boolean }
  | { [K in SubId]: { type: "sub"; sub: K; action: SubActions[K] } }[SubId];
