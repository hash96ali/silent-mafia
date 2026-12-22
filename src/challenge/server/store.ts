import { initFootball } from "../features/football/logic";
import { initLetters } from "../features/letters/logic";
import { initSinJeem } from "../features/sin-jeem/logic";
import { initPossession } from "../features/possession/logic";
import { initTop10 } from "../features/top10/logic";
import { LEVELS, type ChallengeSession, type GameId, type Question, type QuestionDraft } from "../shared/types";
import type { Persistence } from "./persistence";
import { newId } from "./session";
import { footballPlayedIds } from "../shared/played";

/**
 * Challenge sessions and the question bank live in memory. Every change is
 * also saved (to files or a database), so a refresh, a restart or Render's
 * free plan going to sleep keeps the game.
 */

const SESSION_TTL_MS = 14 * 24 * 60 * 60 * 1000;
const GAMES: GameId[] = ["football", "letters", "sinJeem", "top10", "possession"];
const SAVE_DELAY_MS = 200;
const MEDIA_ID = /^[a-f0-9]{24}$/;

/** Up to 15 items, with each item's image kept beside it while empty items are dropped. */
function cleanItems(items: unknown, media: unknown): { items: string[]; itemMedia: (string | null)[] } {
  const list = Array.isArray(items) ? items : [];
  const pics = Array.isArray(media) ? media : [];
  const kept = list
    .map((x, i) => ({ item: String(x ?? "").trim().slice(0, 300), pic: typeof pics[i] === "string" && MEDIA_ID.test(pics[i]) ? (pics[i] as string) : null }))
    .filter((p) => p.item)
    .slice(0, 15);
  return { items: kept.map((p) => p.item), itemMedia: kept.map((p) => p.pic) };
}

export type Store = Awaited<ReturnType<typeof openStore>>;

export async function openStore(persistence: Persistence, log: (msg: string) => void = console.error) {
  const sessions = new Map<string, ChallengeSession>();
  const saved = await persistence.load();

  // Load what was saved, dropping sessions untouched for two weeks.
  const now = Date.now();
  const expired: string[] = [];
  for (const s of saved.sessions) {
    if (now - s.updatedAt > SESSION_TTL_MS) {
      expired.push(s.code);
      continue;
    }
    // Sessions saved before a game existed get a fresh copy of it.
    s.games = { sinJeem: s.games?.sinJeem ?? initSinJeem(), football: s.games?.football ?? initFootball(), letters: s.games?.letters ?? initLetters(), top10: s.games?.top10 ?? initTop10(), possession: s.games?.possession ?? initPossession() };
    s.undo = { sinJeem: s.undo?.sinJeem ?? [], football: s.undo?.football ?? [], letters: s.undo?.letters ?? [], top10: s.undo?.top10 ?? [], possession: s.undo?.possession ?? [] };
    sessions.set(s.code, s);
  }
  let content: Question[] = saved.content;
  if (expired.length) await persistence.deleteSessions(expired);

  // Writes run one after another, so an older save never lands after a newer one.
  const dirty = new Set<string>();
  let contentDirty = false;
  let timer: NodeJS.Timeout | null = null;
  let chain: Promise<void> = Promise.resolve();

  function writeNow(): Promise<void> {
    if (timer) clearTimeout(timer);
    timer = null;
    const codes = [...dirty];
    const withContent = contentDirty;
    dirty.clear();
    contentDirty = false;
    if (!codes.length && !withContent) return chain;
    chain = chain.then(async () => {
      try {
        if (codes.length) {
          const changed = codes.map((c) => sessions.get(c)).filter((s): s is ChallengeSession => !!s);
          await persistence.writeSessions(changed, [...sessions.values()]);
        }
        if (withContent) await persistence.writeContent(content);
      } catch (err) {
        // Keep it in memory and try again with the next change.
        codes.forEach((c) => dirty.add(c));
        if (withContent) contentDirty = true;
        log(`challenge: saving failed: ${(err as Error).message}`);
      }
    });
    return chain;
  }

  function schedule(): void {
    timer ??= setTimeout(() => void writeNow(), SAVE_DELAY_MS);
  }

  return {
    get: (code: string) => sessions.get(code.toUpperCase()),
    has: (code: string) => sessions.has(code.toUpperCase()),
    put(s: ChallengeSession): void {
      // Questions this change put on the table are stamped as played, so later matches draw others first.
      const before = footballPlayedIds(sessions.get(s.code)?.games.football, content);
      const fresh = [...footballPlayedIds(s.games.football, content)].filter((id) => !before.has(id));
      if (fresh.length) {
        const at = Date.now();
        content = content.map((q) => (fresh.includes(q.id) ? { ...q, playedAt: at } : q));
        contentDirty = true;
      }
      sessions.set(s.code, s);
      dirty.add(s.code);
      schedule();
    },
    /** Saves everything pending now (shutdown, tests). */
    flush: () => writeNow(),
    content: () => content,
    saveQuestion(d: QuestionDraft): { ok: true; id: string } | { ok: false; error: string } {
      if (!GAMES.includes(d.game)) return { ok: false, error: "لعبة غير معروفة." };
      const text = String(d.text ?? "").trim();
      if (!text) return { ok: false, error: "اكتب السؤال." };
      const clean = {
        game: d.game,
        sub: d.sub ? String(d.sub) : null,
        text: text.slice(0, 1000),
        answer: String(d.answer ?? "").trim().slice(0, 500),
        hint: String(d.hint ?? "").trim().slice(0, 500),
        notes: String(d.notes ?? "").trim().slice(0, 1000),
        ...cleanItems(d.items, d.itemMedia),
        media: typeof d.media === "string" && /^[a-f0-9]{24}$/.test(d.media) ? d.media : null,
      };
      const level = d.level && LEVELS.includes(d.level) ? d.level : undefined;
      let id = d.id;
      if (id) {
        if (!content.some((q) => q.id === id)) return { ok: false, error: "السؤال غير موجود." };
        content = content.map((q) => {
          if (q.id !== id) return q;
          const { level: _old, ...rest } = q;
          return level ? { ...rest, ...clean, level } : { ...rest, ...clean };
        });
      } else {
        id = newId();
        content = [...content, { id, createdAt: Date.now(), ...clean, ...(level ? { level } : {}) }];
      }
      contentDirty = true;
      schedule();
      return { ok: true, id };
    },
    deleteQuestion(id: string): boolean {
      const before = content.length;
      content = content.filter((q) => q.id !== id);
      if (content.length === before) return false;
      contentDirty = true;
      schedule();
      return true;
    },
  };
}
