import type { FootballState } from "../features/football/types";
import type { GameStates, Question } from "./types";

/**
 * Questions remember when they were last played, so a later match draws ones
 * nobody has seen yet and only comes back to old ones once the bank runs dry
 * (the ones played longest ago first).
 */

/** Ids of every bank question a ٩٠+ match has put on the table so far. */
export function footballPlayedIds(s: FootballState | undefined, content: Question[]): Set<string> {
  const ids = new Set<string>();
  if (!s) return ids;
  for (const id of s.drawn ?? []) ids.add(id);
  for (const id of s.subs?.habd?.used ?? []) ids.add(id);
  for (const id of s.subs?.bank?.usedIds ?? []) ids.add(id);
  // بدون كلام keeps names, not ids: map the ones acted out back to their questions.
  const a = s.subs?.acting;
  if (a?.used?.length) {
    const names = new Set(a.list.filter((x) => a.used.includes(x.num)).map((x) => x.name));
    for (const q of content) if (q.game === "football" && q.sub === "acting" && names.has(q.answer || q.text)) ids.add(q.id);
  }
  return ids;
}

/** Never played first, then the longest ago; random order inside each group. */
export function freshFirst<T extends { playedAt?: number }>(list: T[], rng: () => number = Math.random): T[] {
  return list
    .map((q) => ({ q, r: rng() }))
    .sort((x, y) => (x.q.playedAt ?? 0) - (y.q.playedAt ?? 0) || x.r - y.r)
    .map((x) => x.q);
}

/** Ids of every bank question any game of a session has put on the table so far. */
export function playedIds(games: Partial<GameStates> | undefined, content: Question[]): Set<string> {
  const ids = footballPlayedIds(games?.football, content);
  for (const g of [games?.letters, games?.top10, games?.possession, games?.sinJeem]) {
    if (!g) continue;
    for (const id of g.usedQuestionIds ?? []) ids.add(id);
    if (g.question?.id) ids.add(g.question.id);
  }
  return ids;
}

/** Matches that have played it (old questions stamped before counting began count once). */
export function playCount(q: Pick<Question, "playedAt" | "playCount">): number {
  return q.playCount ?? (q.playedAt ? 1 : 0);
}

/** Played in an earlier match too, not only this one. */
export function isRepeat(q: Pick<Question, "playedAt" | "playCount">): boolean {
  return playCount(q) >= 2;
}
