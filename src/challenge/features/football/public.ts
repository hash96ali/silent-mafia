import type { GameStatus, Level, Player, TeamIndex, Timer } from "../../shared/types";
import { actingTeam, bankTeam, bankTurns, subTotal } from "./logic";
import type { FootballState, Playback, SubId } from "./types";

/**
 * What the TV may see of معلومات كورة. Built on the server from the full
 * state: secrets (identities, answers, future clues, notes) are left out
 * until the host reveals them, so they never reach the audience's screen.
 */
export type FootballSubPublic =
  | { id: "habd"; round: number; total: number; stage: string; question: string | null; estimates: [number | null, number | null] | null; entered: [boolean, boolean]; answer: number | null; result: [number, number] | null }
  | { id: "acting"; turn: number; total: number; team: TeamIndex; stage: string; numbers: { num: number; used: boolean }[]; number: number | null; name: string | null; timer: Timer; result: TeamIndex | null }
  | { id: "password"; round: number; total: number; stage: string; turnTeam: TeamIndex; turns: number; name: string | null; image: string | null; timer: Timer; result: TeamIndex | null }
  | { id: "auction"; round: number; total: number; stage: string; question: string | null; winner: { team: TeamIndex; bid: number } | null; timer: Timer; result: TeamIndex | null }
  | { id: "commentator"; round: number; total: number; stage: string; media: string | null; playback: Playback; answer: string | null; result: TeamIndex | null }
  | { id: "bank"; turn: number; total: number; mode: "A" | "B"; team: TeamIndex; stage: string; balance: number; banks: [number, number]; player: string | null; asked: number; timer: Timer }
  | { id: "who"; round: number; total: number; stage: string; clues: string[]; lockUntil: [number | null, number | null]; wrong: [boolean, boolean]; answer: string | null; result: { team: TeamIndex; points: number } | null }
  | { id: "career"; round: number; total: number; stage: string; stages: string[]; logos: (string | null)[]; stageCount: number; answer: string | null; result: TeamIndex | null; points: number | null };

export type FootballPublic = {
  status: GameStatus;
  scores: [number, number];
  lineup: [string[], string[]];
  selected: { id: SubId; total: number }[];
  completed: SubId[];
  current: FootballSubPublic | null;
  /** The current round type's rules are showing. */
  briefing: boolean;
  lastAward: FootballState["lastAward"];
  /** Points per round type; shown on the final results. */
  bySub: Partial<Record<SubId, [number, number]>>;
  /** The match's level; the TV shows all four before the start so the players can choose. */
  level: Level | null;
};

export function footballPublic(s: FootballState, players: Player[]): FootballPublic {
  const name = (id: string) => players.find((p) => p.id === id)?.name ?? "";
  return {
    status: s.status,
    scores: s.scores,
    lineup: [s.lineup[0].map(name), s.lineup[1].map(name)],
    selected: s.selected.map((id) => ({ id, total: subTotal(s.subs, id) })),
    completed: s.completed,
    current: s.current ? subPublic(s, s.current, name) : null,
    briefing: !!s.briefing && !!s.current,
    lastAward: s.lastAward,
    bySub: s.bySub ?? {},
    level: s.level ?? null,
  };
}

function subPublic(s: FootballState, id: SubId, name: (id: string) => string): FootballSubPublic {
  const t = s.subs;
  switch (id) {
    case "habd": {
      const h = t.habd;
      return {
        id,
        round: h.round,
        total: h.total,
        stage: h.stage,
        question: h.questionShown ? (h.question?.text ?? null) : null,
        estimates: h.estimatesShown ? h.estimates : null,
        entered: [h.estimates[0] !== null, h.estimates[1] !== null],
        answer: h.stage === "revealed" ? (h.question?.answer ?? null) : null,
        result: h.result,
      };
    }
    case "acting": {
      const a = t.acting;
      return { id, turn: a.turn, total: a.total, team: actingTeam(a.turn), stage: a.stage, numbers: a.list.map((x) => ({ num: x.num, used: a.used.includes(x.num) })), number: a.current?.num ?? null, name: a.revealed ? (a.current?.name ?? null) : null, timer: a.timer, result: a.result };
    }
    case "password": {
      const p = t.password;
      return { id, round: p.round, total: p.total, stage: p.stage, turnTeam: p.turnTeam, turns: p.turns, name: p.shown ? (p.secret?.name ?? null) : null, image: p.shown ? (p.secret?.image ?? null) : null, timer: p.timer, result: p.result };
    }
    case "auction": {
      const a = t.auction;
      return { id, round: a.round, total: a.total, stage: a.stage, question: a.questionShown ? (a.question?.text ?? null) : null, winner: a.winner, timer: a.timer, result: a.result };
    }
    case "commentator": {
      const c = t.commentator;
      return { id, round: c.round, total: c.total, stage: c.stage, media: c.clip?.media ?? null, playback: c.playback, answer: c.answerShown ? (c.clip?.answer ?? null) : null, result: c.result };
    }
    case "bank": {
      const b = t.bank;
      const team = bankTeam(b.turnIndex);
      const player = s.lineup[team][b.playerIdx];
      return { id, turn: b.turnIndex + 1, total: bankTurns(b.mode), mode: b.mode, team, stage: b.stage, balance: b.balance, banks: b.banks, player: player ? name(player) : null, asked: b.asked ?? 0, timer: b.timer };
    }
    case "who": {
      const w = t.who;
      return { id, round: w.round, total: w.total, stage: w.stage, clues: w.item ? w.item.clues.slice(0, w.revealed) : [], lockUntil: w.lockUntil, wrong: w.pendingLock, answer: w.answerShown ? (w.item?.answer ?? null) : null, result: w.result };
    }
    case "career": {
      const c = t.career;
      return { id, round: c.round, total: c.total, stage: c.stage, stages: c.item ? c.item.stages.slice(0, c.revealed) : [], logos: c.item ? (c.item.logos ?? []).slice(0, c.revealed) : [], stageCount: c.item?.stages.length ?? 0, answer: c.answerShown ? (c.item?.answer ?? null) : null, result: c.result, points: c.points ?? null };
    }
  }
}
