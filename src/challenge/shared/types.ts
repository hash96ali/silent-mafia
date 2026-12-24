/**
 * Challenge games: data shared by the server and the host, display and
 * buzzer pages. Each game's own state lives in its feature folder.
 */
import type { FootballPublic } from "../features/football/public";
import type { FootballAction, FootballState } from "../features/football/types";
import type { LettersAction, LettersPublic, LettersState } from "../features/letters/types";
import type { SinJeemAction, SinJeemPublic, SinJeemState } from "../features/sin-jeem/types";
import type { PossessionAction, PossessionPublic, PossessionState } from "../features/possession/types";
import type { Top10Action, Top10Public, Top10State } from "../features/top10/types";

export type TeamIndex = 0 | 1;

export type Team = { name: string; color: string };

export type Player = { id: string; name: string; team: TeamIndex };

export type GameId = "football" | "letters" | "sinJeem" | "top10" | "possession";

export type GameStatus = "setup" | "playing" | "paused" | "finished";

/** Server-owned countdown. Running when `startedAt` is set. */
export type Timer = { durationMs: number; startedAt: number | null; remainingMs: number };

export type HistoryEntry = { at: number; round: number; text: string };

/** How hard a bank question is. ٩٠+ plays one level per match, picked before it starts. */
export type Level = "easy" | "medium" | "hard" | "insane";
export const LEVELS: Level[] = ["easy", "medium", "hard", "insane"];
export const LEVEL_NAMES: Record<Level, string> = { easy: "سهل", medium: "متوسط", hard: "صعب", insane: "فل حنكه" };
/** Round types drawn from every level, whatever the match's level: «بنك» mixes easy and hard by luck. */
export const MIXED_LEVEL_SUBS: readonly string[] = ["bank"];
/** Round types whose «فل حنكه» takes only questions marked «فل حنكه», never ones with no level (asked 2026-12-24). */
export const STRICT_INSANE_SUBS: readonly string[] = ["acting", "password"];
/** A question fits a match's level when they match, when either has no level yet (see STRICT_INSANE_SUBS), or when its round mixes levels. */
export const fitsLevel = (q: { level?: Level; sub?: string | null }, level: Level | undefined): boolean =>
  !level || q.level === level || (!q.level && !(level === "insane" && !!q.sub && STRICT_INSANE_SUBS.includes(q.sub))) || (!!q.sub && MIXED_LEVEL_SUBS.includes(q.sub));

/** A question in the shared bank, always tied to one game (and subcategory). */
export type Question = {
  id: string;
  game: GameId;
  sub: string | null;
  text: string;
  answer: string;
  hint: string;
  notes: string;
  /** Clues (من اللاعب؟), career stages (مسيرة لاعب) or توب 10's ten answers (rank 1 first), in order. */
  items?: string[];
  /** An uploaded image or audio clip (its media id). */
  media?: string | null;
  /** One image per item, same order as items (club logos for مسيرة لاعب). */
  itemMedia?: (string | null)[];
  /** Missing on questions not given a level yet: those are drawn at every level (but not at «فل حنكه» in STRICT_INSANE_SUBS). */
  level?: Level;
  createdAt: number;
  /** When a match last put it on the table (missing: never played). Draws prefer the ones played longest ago. */
  playedAt?: number;
  /** How many matches have put it on the table (missing on old ones: 1 if `playedAt` is set). */
  playCount?: number;
};

export type QuestionDraft = Pick<Question, "game" | "sub" | "text" | "answer" | "hint" | "notes"> & { id?: string; items?: string[]; media?: string | null; itemMedia?: (string | null)[]; level?: Level | null };

/** Game states, keyed by game. Games not built yet have no entry. */
export type GameStates = { sinJeem: SinJeemState; football: FootballState; letters: LettersState; top10: Top10State; possession: PossessionState };
export type BuiltGameId = keyof GameStates;
export type GameActions = { sinJeem: SinJeemAction; football: FootballAction; letters: LettersAction; top10: Top10Action; possession: PossessionAction };
export type GamePublics = { sinJeem: SinJeemPublic; football: FootballPublic; letters: LettersPublic; top10: Top10Public; possession: PossessionPublic };

export type ChallengeSession = {
  code: string;
  hostToken: string;
  createdAt: number;
  updatedAt: number;
  teams: [Team, Team];
  players: Player[];
  activeGame: BuiltGameId | null;
  games: GameStates;
  /** Snapshots for undo, newest last, per game. Server only. */
  undo: { [G in BuiltGameId]: GameStates[G][] };
};

export type SessionAction =
  | { type: "team:rename"; team: TeamIndex; name: string }
  | { type: "player:add"; team: TeamIndex; name: string }
  | { type: "player:rename"; playerId: string; name: string }
  | { type: "player:move"; playerId: string; team: TeamIndex }
  | { type: "player:remove"; playerId: string }
  | { type: "display:show"; game: BuiltGameId | null }
  | { type: "game:undo"; game: BuiltGameId }
  | { type: "game:reset"; game: BuiltGameId }
  | { [G in BuiltGameId]: { type: "game"; game: G; action: GameActions[G] } }[BuiltGameId];

/** Everything the host may see. */
export type HostView = {
  code: string;
  teams: [Team, Team];
  players: Player[];
  activeGame: BuiltGameId | null;
  games: GameStates;
  undoCount: { [G in BuiltGameId]: number };
  content: Question[];
  serverNow: number;
};

/** What is sent to the host: the whole bank on joining, then only the questions that changed. */
export type HostUpdate = Omit<HostView, "content"> & { content?: Question[]; bank?: { set: Question[]; removed: string[] } };

/** What the TV may see. Built on the server; never holds secrets. */
export type PublicView = {
  code: string;
  teams: [Team, Team];
  activeGame: BuiltGameId | null;
  game: { [G in BuiltGameId]: { id: G; state: GamePublics[G] } }[BuiltGameId] | null;
  /** Each game's status, so the waiting screen can show which are played. */
  statuses?: Record<BuiltGameId, GameStatus>;
  serverNow: number;
};

export type BuzzRoster = { code: string; teams: [Team, Team]; players: Player[] };

/** What one player's phone sees. */
export type BuzzView = {
  code: string;
  me: Player;
  team: Team;
  /** What the button does right now. */
  state: "idle" | "open" | "mine" | "other" | "locked";
  /** Who got the turn, when someone did. */
  responder: string | null;
  /** Why the button is locked, when the game says (e.g. "عندك علم"). */
  note?: string | null;
  /** The answer countdown, while it is this player's turn and the game times answers. */
  timer?: Timer | null;
  gameName: string | null;
  serverNow: number;
};

export type Ack<T = undefined> = (res: { ok: true; data: T } | { ok: false; error: string }) => void;

export type ClientToServer = {
  "host:info": (ack: Ack<{ passwordRequired: boolean }>) => void;
  "host:create": (p: { password?: string }, ack: Ack<{ code: string; token: string }>) => void;
  "host:join": (p: { code: string; token: string }, ack: Ack) => void;
  "host:act": (action: SessionAction, ack: Ack) => void;
  "content:save": (q: QuestionDraft, ack: Ack<{ id: string }>) => void;
  "content:delete": (id: string, ack: Ack) => void;
  "display:join": (p: { code: string }, ack: Ack) => void;
  "buzz:roster": (p: { code: string }, ack: Ack<BuzzRoster>) => void;
  "buzz:join": (p: { code: string; playerId: string }, ack: Ack) => void;
  "buzz:press": (ack: Ack) => void;
};

export type ServerToClient = {
  "host:state": (v: HostUpdate) => void;
  "display:state": (v: PublicView) => void;
  "buzz:state": (v: BuzzView) => void;
  "session:gone": () => void;
};

export const GAME_NAMES: Record<GameId, string> = {
  football: "\u206690+\u2069",
  letters: "حروف",
  sinJeem: "سين جيم",
  top10: "توب 10",
  possession: "الاستحواذ",
};

export const TEAM_COLORS: [string, string] = ["#38bdf8", "#fb923c"];
