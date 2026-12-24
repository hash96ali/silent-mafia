import { randomBytes, randomInt } from "node:crypto";
import { footballDeadline, footballTeamOf, footballUndoable, initFootball, reduceFootball, resetFootball } from "../features/football/logic";
import { footballPublic } from "../features/football/public";
import type { FootballAction } from "../features/football/types";
import { initLetters, lettersPublic, lettersTeamOf, reduceLetters, resetLetters } from "../features/letters/logic";
import type { LettersAction } from "../features/letters/types";
import { initSinJeem, reduceSinJeem, resetSinJeem, sinJeemPublic, teamOf } from "../features/sin-jeem/logic";
import type { SinJeemAction } from "../features/sin-jeem/types";
import { initPossession, possessionPublic, possessionDeadline, possessionRestored, possessionTeamOf, possessionUndoable, reducePossession, resetPossession, canBuzz as possessionCanBuzz, isBanned as isPossessionBanned, scoresOf } from "../features/possession/logic";
import type { PossessionAction } from "../features/possession/types";
import { initTop10, reduceTop10, resetTop10, top10Deadline, top10Public, top10Restored, top10Undoable } from "../features/top10/logic";
import type { Top10Action } from "../features/top10/types";
import type {
  BuiltGameId,
  BuzzView,
  ChallengeSession,
  GameStatus,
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
    games: { sinJeem: initSinJeem(), football: initFootball(), letters: initLetters(), top10: initTop10(), possession: initPossession() },
    undo: { sinJeem: [], football: [], letters: [], top10: [], possession: [] },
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

/** Takes a player out of every game's lineup. توب 10 plays by team and has none. */
function dropFromLineups(s: ChallengeSession, playerId: string): ChallengeSession["games"] {
  const drop = (l: [string[], string[]]): [string[], string[]] => [l[0].filter((id) => id !== playerId), l[1].filter((id) => id !== playerId)];
  return {
    sinJeem: { ...s.games.sinJeem, lineup: drop(s.games.sinJeem.lineup) },
    football: { ...s.games.football, lineup: drop(s.games.football.lineup) },
    letters: { ...s.games.letters, lineup: drop(s.games.letters.lineup) },
    top10: s.games.top10,
    possession: (() => {
      const ps = s.games.possession;
      const lineup = drop(ps.lineup);
      const marks = ps.marks.filter((id) => id !== playerId);
      return { ...ps, lineup, marks, scores: scoresOf(lineup, marks) };
    })(),
  };
}

const BUILT: BuiltGameId[] = ["sinJeem", "football", "letters", "top10", "possession"];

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
      if (a.game !== null && !BUILT.includes(a.game)) return fail("لعبة غير معروفة.");
      return done({ ...s, activeGame: a.game });
    case "game:undo": {
      if (!BUILT.includes(a.game)) return fail("لعبة غير معروفة.");
      const stack = s.undo[a.game];
      if (!stack?.length) return fail("لا يوجد شيء للتراجع عنه.");
      const prev =
        a.game === "top10"
          ? top10Restored(s.undo.top10[s.undo.top10.length - 1], now)
          : a.game === "possession"
            ? possessionRestored(s.undo.possession[s.undo.possession.length - 1], now)
            : stack[stack.length - 1];
      return done({ ...s, games: { ...s.games, [a.game]: prev }, undo: { ...s.undo, [a.game]: stack.slice(0, -1) } });
    }
    case "game:reset": {
      // Resets only this game. Other games are never touched.
      if (a.game === "sinJeem") return done({ ...s, games: { ...s.games, sinJeem: resetSinJeem(s.games.sinJeem) }, undo: { ...s.undo, sinJeem: [] } });
      if (a.game === "football") return done({ ...s, games: { ...s.games, football: resetFootball(s.games.football) }, undo: { ...s.undo, football: [] } });
      if (a.game === "letters") return done({ ...s, games: { ...s.games, letters: resetLetters(s.games.letters) }, undo: { ...s.undo, letters: [] } });
      if (a.game === "top10") return done({ ...s, games: { ...s.games, top10: resetTop10(s.games.top10) }, undo: { ...s.undo, top10: [] } });
      if (a.game === "possession") return done({ ...s, games: { ...s.games, possession: resetPossession(s.games.possession) }, undo: { ...s.undo, possession: [] } });
      return fail("لعبة غير معروفة.");
    }
    case "game": {
      if (!a.action || typeof a.action !== "object") return fail("طلب غير صالح.");
      const ctx = { now, players: s.players, teams: s.teams };
      if (a.game === "sinJeem") {
        const prev = s.games.sinJeem;
        const res = reduceSinJeem(prev, a.action as SinJeemAction, ctx);
        if (!res.ok) return res;
        // Timer clicks aren't worth an undo step.
        const stack = a.action.type !== "timer" ? [...s.undo.sinJeem, prev].slice(-UNDO_LIMIT) : s.undo.sinJeem;
        return done({ ...s, games: { ...s.games, sinJeem: res.state }, undo: { ...s.undo, sinJeem: stack } });
      }
      if (a.game === "football") {
        const prev = s.games.football;
        const res = reduceFootball(prev, a.action as FootballAction, ctx);
        if (!res.ok) return res;
        const stack = footballUndoable(a.action as FootballAction) ? [...s.undo.football, prev].slice(-UNDO_LIMIT) : s.undo.football;
        return done({ ...s, games: { ...s.games, football: res.state }, undo: { ...s.undo, football: stack } });
      }
      if (a.game === "letters") {
        const prev = s.games.letters;
        const res = reduceLetters(prev, a.action as LettersAction, { ...ctx, rng: Math.random });
        if (!res.ok) return res;
        const stack = a.action.type !== "timer" ? [...s.undo.letters, prev].slice(-UNDO_LIMIT) : s.undo.letters;
        return done({ ...s, games: { ...s.games, letters: res.state }, undo: { ...s.undo, letters: stack } });
      }
      if (a.game === "top10") {
        const prev = s.games.top10;
        const res = reduceTop10(prev, a.action as Top10Action, ctx);
        if (!res.ok) return res;
        const stack = top10Undoable(a.action as Top10Action) ? [...s.undo.top10, prev].slice(-UNDO_LIMIT) : s.undo.top10;
        return done({ ...s, games: { ...s.games, top10: res.state }, undo: { ...s.undo, top10: stack } });
      }
      if (a.game === "possession") {
        const prev = s.games.possession;
        const res = reducePossession(prev, a.action as PossessionAction, ctx);
        if (!res.ok) return res;
        const stack = possessionUndoable(a.action as PossessionAction) ? [...s.undo.possession, prev].slice(-UNDO_LIMIT) : s.undo.possession;
        return done({ ...s, games: { ...s.games, possession: res.state }, undo: { ...s.undo, possession: stack } });
      }
      return fail("لعبة غير معروفة.");
    }
  }
}

/** True when the player is in the lineup of a game that has started and not finished. */
function playingIn(s: ChallengeSession, playerId: string): boolean {
  const live = (st: string) => st === "playing" || st === "paused";
  const sj = s.games.sinJeem;
  const fb = s.games.football;
  const lt = s.games.letters;
  const ps = s.games.possession;
  return (
    (live(ps.status) && possessionTeamOf(ps, playerId) !== null) ||
    (live(sj.status) && teamOf(sj, playerId) !== null) ||
    (live(fb.status) && footballTeamOf(fb, playerId) !== null) ||
    (live(lt.status) && lettersTeamOf(lt, playerId) !== null)
  );
}

/** A buzz from a player's phone, routed to the game on the TV. */
export function buzz(s: ChallengeSession, playerId: string, now: number): Result {
  if (s.activeGame === "sinJeem") return reduceSession(s, { type: "game", game: "sinJeem", action: { type: "buzz", playerId } }, now);
  if (s.activeGame === "letters") return reduceSession(s, { type: "game", game: "letters", action: { type: "buzz", playerId } }, now);
  if (s.activeGame === "possession") return reduceSession(s, { type: "game", game: "possession", action: { type: "buzz", playerId } }, now);
  return fail("لا توجد أسئلة مفتوحة الآن.");
}

export function hostView(s: ChallengeSession, content: Question[], now: number): HostView {
  return {
    code: s.code,
    teams: s.teams,
    players: s.players,
    activeGame: s.activeGame,
    games: s.games,
    undoCount: { sinJeem: s.undo.sinJeem.length, football: s.undo.football.length, letters: s.undo.letters.length, top10: s.undo.top10.length, possession: s.undo.possession.length },
    content,
    serverNow: now,
  };
}

export function publicView(s: ChallengeSession, now: number): PublicView {
  const game: PublicView["game"] =
    s.activeGame === "sinJeem"
      ? { id: "sinJeem", state: sinJeemPublic(s.games.sinJeem, s.players) }
      : s.activeGame === "football"
        ? { id: "football", state: footballPublic(s.games.football, s.players) }
        : s.activeGame === "letters"
          ? { id: "letters", state: lettersPublic(s.games.letters, s.players) }
          : s.activeGame === "top10"
            ? { id: "top10", state: top10Public(s.games.top10) }
            : s.activeGame === "possession"
              ? { id: "possession", state: possessionPublic(s.games.possession, s.players) }
              : null;
  const statuses = Object.fromEntries(Object.entries(s.games).map(([id, g]) => [id, g.status])) as Record<BuiltGameId, GameStatus>;
  return { code: s.code, teams: s.teams, activeGame: s.activeGame, game, statuses, serverNow: now };
}

export function buzzView(s: ChallengeSession, player: Player, now: number): BuzzView {
  let state: BuzzView["state"] = "idle";
  let responder: string | null = null;
  let note: string | null = null;
  let timer: BuzzView["timer"] = null;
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
  } else if (s.activeGame === "letters") {
    const lt = s.games.letters;
    const myTeam = lettersTeamOf(lt, player.id);
    if (lt.status === "playing" && myTeam !== null) {
      if (lt.stage === "buzzing") state = lt.tried[myTeam] ? "locked" : "open";
      else if (lt.stage === "answering" && lt.responder) {
        state = lt.responder.playerId === player.id || (lt.responder.playerId === null && lt.responder.team === myTeam) ? "mine" : "other";
        // The answer countdown, when the host has the timer running.
        if (state === "mine" && lt.timer.startedAt !== null) timer = lt.timer;
        responder = s.players.find((p) => p.id === lt.responder!.playerId)?.name ?? s.teams[lt.responder.team].name;
      }
    }
  } else if (s.activeGame === "possession") {
    const ps = s.games.possession;
    if (ps.status === "playing" && possessionTeamOf(ps, player.id) !== null) {
      if (ps.marks.includes(player.id)) note = "عندك علم";
      else if (isPossessionBanned(ps, player.id)) note = "ممنوع هالجولة";
      if (ps.stage === "buzzing" && !ps.briefing) {
        state = possessionCanBuzz(ps, player.id) ? "open" : "locked";
        if (state === "locked" && !note) note = "دور الفريق الثاني";
      } else if (ps.stage === "answering" && ps.responder) {
        state = ps.responder.playerId === player.id ? "mine" : "other";
        if (state === "mine") timer = ps.timer;
        responder = s.players.find((p) => p.id === ps.responder!.playerId)?.name ?? s.teams[ps.responder.team].name;
      }
    }
  }
  return {
    code: s.code,
    me: player,
    team: s.teams[player.team],
    state,
    responder,
    note,
    timer,
    gameName: s.activeGame ? GAME_NAMES[s.activeGame] : null,
    serverNow: now,
  };
}

/** When the server must next act on its own for this session (a timer that moves the game on), if ever. */
export function sessionDeadline(s: ChallengeSession): { at: number; action: SessionAction } | null {
  const f = footballDeadline(s.games.football);
  const t = top10Deadline(s.games.top10);
  const p = possessionDeadline(s.games.possession);
  const all: { at: number; action: SessionAction }[] = [];
  if (f) all.push({ at: f.at, action: { type: "game", game: "football", action: f.action } });
  if (t) all.push({ at: t.at, action: { type: "game", game: "top10", action: t.action } });
  if (p) all.push({ at: p.at, action: { type: "game", game: "possession", action: p.action } });
  return all.sort((a, b) => a.at - b.at)[0] ?? null;
}
