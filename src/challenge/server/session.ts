import { randomBytes, randomInt } from "node:crypto";
import { initSinJeem, reduceSinJeem, resetSinJeem, sinJeemPublic, teamOf } from "../features/sin-jeem/logic";
import type {
  BuiltGameId,
  BuzzView,
  ChallengeSession,
  HostView,
  Player,
  PublicView,
  Question,
  SessionAction,
  TeamIndex,
} from "../shared/types";
import { GAME_NAMES, TEAM_COLORS } from "../shared/types";

/** Undo keeps this many earlier states per game. */
export const UNDO_LIMIT = 40;
const MAX_PLAYERS = 40;
const NAME_MAX = 30;

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ";

export function newCode(taken: (code: string) => boolean): string {
  for (;;) {
    let code = "";
    for (let i = 0; i < 4; i++) code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
    if (!taken(code)) return code;
  }
}

export const newId = () => randomBytes(6).toString("hex");

export function createSession(code: string, now: number): ChallengeSession {
  return {
    code,
    hostToken: randomBytes(18).toString("base64url"),
    createdAt: now,
    updatedAt: now,
    teams: [
      { name: "الفريق الأول", color: TEAM_COLORS[0] },
      { name: "الفريق الثاني", color: TEAM_COLORS[1] },
    ],
    players: [],
    activeGame: null,
    games: { sinJeem: initSinJeem() },
    undo: { sinJeem: [] },
  };
}

type Result = { ok: true; session: ChallengeSession } | { ok: false; error: string };
const fail = (error: string): Result => ({ ok: false, error });

function cleanName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const name = raw.replace(/\s+/g, " ").trim().slice(0, NAME_MAX);
  return name || null;
}

const isTeam = (t: unknown): t is TeamIndex => t === 0 || t === 1;

/** Takes a player out of every game's lineup. */
function dropFromLineups(s: ChallengeSession, playerId: string): ChallengeSession["games"] {
  const sj = s.games.sinJeem;
  return {
    sinJeem: { ...sj, lineup: [sj.lineup[0].filter((id) => id !== playerId), sj.lineup[1].filter((id) => id !== playerId)] },
  };
}

/** Applies one host action. Pure: returns a new session. */
export function reduceSession(s: ChallengeSession, a: SessionAction, now: number): Result {
  const done = (next: ChallengeSession): Result => ({ ok: true, session: { ...next, updatedAt: now } });

  switch (a.type) {
    case "team:rename": {
      const name = cleanName(a.name);
      if (!isTeam(a.team) || !name) return fail("اكتب اسم الفريق.");
      const teams: ChallengeSession["teams"] = [...s.teams];
      teams[a.team] = { ...teams[a.team], name };
      return done({ ...s, teams });
    }
    case "player:add": {
      const name = cleanName(a.name);
      if (!isTeam(a.team) || !name) return fail("اكتب اسم اللاعب.");
      if (s.players.length >= MAX_PLAYERS) return fail("وصلت للحد الأقصى من اللاعبين.");
      return done({ ...s, players: [...s.players, { id: newId(), name, team: a.team }] });
    }
    case "player:rename": {
      const name = cleanName(a.name);
      if (!name) return fail("اكتب اسم اللاعب.");
      if (!s.players.some((p) => p.id === a.playerId)) return fail("اللاعب غير موجود.");
      return done({ ...s, players: s.players.map((p) => (p.id === a.playerId ? { ...p, name } : p)) });
    }
    case "player:move": {
      if (!isTeam(a.team) || !s.players.some((p) => p.id === a.playerId)) return fail("اللاعب غير موجود.");
      if (playingIn(s, a.playerId)) return fail("اللاعب في لعبة جارية. أنهِ اللعبة أو أعد ضبطها أولًا.");
      const players = s.players.map((p) => (p.id === a.playerId ? { ...p, team: a.team } : p));
      return done({ ...s, players, games: dropFromLineups(s, a.playerId) });
    }
    case "player:remove": {
      if (!s.players.some((p) => p.id === a.playerId)) return fail("اللاعب غير موجود.");
      if (playingIn(s, a.playerId)) return fail("اللاعب في لعبة جارية. أنهِ اللعبة أو أعد ضبطها أولًا.");
      return done({ ...s, players: s.players.filter((p) => p.id !== a.playerId), games: dropFromLineups(s, a.playerId) });
    }
    case "display:show":
      if (a.game !== null && !(a.game in s.games)) return fail("لعبة غير معروفة.");
      return done({ ...s, activeGame: a.game });
    case "game:undo": {
      const stack = s.undo[a.game];
      if (!stack?.length) return fail("لا يوجد شيء للتراجع عنه.");
      const prev = stack[stack.length - 1];
      return done({ ...s, games: { ...s.games, [a.game]: prev }, undo: { ...s.undo, [a.game]: stack.slice(0, -1) } });
    }
    case "game:reset": {
      // Resets only this game. Other games are never touched.
      if (a.game !== "sinJeem") return fail("لعبة غير معروفة.");
      return done({ ...s, games: { ...s.games, sinJeem: resetSinJeem(s.games.sinJeem) }, undo: { ...s.undo, sinJeem: [] } });
    }
    case "game": {
      if (a.game !== "sinJeem") return fail("لعبة غير معروفة.");
      const prev = s.games.sinJeem;
      const res = reduceSinJeem(prev, a.action, { now, players: s.players, teams: s.teams });
      if (!res.ok) return res;
      // Timer clicks aren't worth an undo step.
      const undoable = a.action.type !== "timer";
      const stack = undoable ? [...s.undo.sinJeem, prev].slice(-UNDO_LIMIT) : s.undo.sinJeem;
      return done({ ...s, games: { ...s.games, sinJeem: res.state }, undo: { ...s.undo, sinJeem: stack } });
    }
  }
}

/** True when the player is in the lineup of a game that has started and not finished. */
function playingIn(s: ChallengeSession, playerId: string): boolean {
  const sj = s.games.sinJeem;
  const live = sj.status === "playing" || sj.status === "paused";
  return live && teamOf(sj, playerId) !== null;
}

/** A buzz from a player's phone, routed to the game on the TV. */
export function buzz(s: ChallengeSession, playerId: string, now: number): Result {
  if (s.activeGame !== "sinJeem") return fail("لا توجد أسئلة مفتوحة الآن.");
  return reduceSession(s, { type: "game", game: "sinJeem", action: { type: "buzz", playerId } }, now);
}

export function hostView(s: ChallengeSession, content: Question[], now: number): HostView {
  return {
    code: s.code,
    teams: s.teams,
    players: s.players,
    activeGame: s.activeGame,
    games: s.games,
    undoCount: { sinJeem: s.undo.sinJeem.length },
    content,
    serverNow: now,
  };
}

export function publicView(s: ChallengeSession, now: number): PublicView {
  const game: PublicView["game"] = s.activeGame === "sinJeem" ? { id: "sinJeem", state: sinJeemPublic(s.games.sinJeem, s.players) } : null;
  return { code: s.code, teams: s.teams, activeGame: s.activeGame, game, serverNow: now };
}

export function buzzView(s: ChallengeSession, player: Player, now: number): BuzzView {
  let state: BuzzView["state"] = "idle";
  let responder: string | null = null;
  if (s.activeGame === "sinJeem") {
    const sj = s.games.sinJeem;
    const myTeam = teamOf(sj, player.id);
    if (sj.status === "playing" && myTeam !== null) {
      if (sj.stage === "buzzing") state = sj.tried[myTeam] ? "locked" : "open";
      else if (sj.stage === "answering" && sj.responder) {
        state = sj.responder.playerId === player.id ? "mine" : "other";
        responder = s.players.find((p) => p.id === sj.responder!.playerId)?.name ?? s.teams[sj.responder.team].name;
      }
    }
  }
  return {
    code: s.code,
    me: player,
    team: s.teams[player.team],
    state,
    responder,
    gameName: s.activeGame ? GAME_NAMES[s.activeGame] : null,
    serverNow: now,
  };
}
