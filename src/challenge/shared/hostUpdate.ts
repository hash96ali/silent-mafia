import type { HostUpdate, HostView, Question } from "./types";

/**
 * The question bank is by far the heaviest part of the host's view, so it is
 * sent whole only when the host joins. After that each update carries just the
 * questions that changed (often none), which keeps the control screen as quick
 * as the TV.
 */

/** What changed between two versions of the bank. Questions are never edited in place, so an unchanged one is the same object. */
export function bankChanges(before: Question[], after: Question[]): { set: Question[]; removed: string[] } | undefined {
  if (before === after) return undefined;
  const old = new Map(before.map((q) => [q.id, q]));
  const set = after.filter((q) => old.get(q.id) !== q);
  for (const q of after) old.delete(q.id);
  return set.length || old.size ? { set, removed: [...old.keys()] } : undefined;
}

/** The update for a host that already has `sent` (null: nothing yet, so the whole bank goes). */
export function toHostUpdate(view: HostView, sent: Question[] | null): HostUpdate {
  if (!sent) return view;
  const { content, ...rest } = view;
  const bank = bankChanges(sent, content);
  return bank ? { ...rest, bank } : rest;
}

/** The host's full view after an update. Null only if changes arrive before any bank did. */
export function applyHostUpdate(prev: HostView | null, u: HostUpdate): HostView | null {
  const { content, bank, ...rest } = u;
  if (content) return { ...rest, content };
  if (!prev) return null;
  if (!bank) return { ...rest, content: prev.content };
  const set = new Map(bank.set.map((q) => [q.id, q]));
  const removed = new Set(bank.removed);
  const next = prev.content.filter((q) => !removed.has(q.id)).map((q) => set.get(q.id) ?? q);
  const known = new Set(prev.content.map((q) => q.id));
  return { ...rest, content: [...next, ...bank.set.filter((q) => !known.has(q.id))] };
}
