import type { FootballState } from "../features/football/types";
import type { Question } from "./types";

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
