import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { initSinJeem } from "../features/sin-jeem/logic";
import type { ChallengeSession, GameId, Question, QuestionDraft } from "../shared/types";
import { newId } from "./session";

/**
 * Challenge sessions and the question bank live in memory and are written
 * to JSON files in the data folder after every change, so a refresh or a
 * server restart keeps the game.
 */

const SESSION_TTL_MS = 14 * 24 * 60 * 60 * 1000;
const GAMES: GameId[] = ["football", "letters", "sinJeem", "top10", "possession"];

export type Store = ReturnType<typeof createStore>;

export function createStore(dir: string | null) {
  const sessions = new Map<string, ChallengeSession>();
  let content: Question[] = [];

  const file = (name: string) => (dir ? path.join(dir, name) : null);

  function readJson<T>(name: string): T | null {
    const f = file(name);
    if (!f) return null;
    try {
      return JSON.parse(readFileSync(f, "utf8")) as T;
    } catch {
      return null;
    }
  }

  function writeJson(name: string, data: unknown): void {
    const f = file(name);
    if (!f || !dir) return;
    mkdirSync(dir, { recursive: true });
    const tmp = `${f}.tmp`;
    writeFileSync(tmp, JSON.stringify(data));
    renameSync(tmp, f); // atomic: a crash never leaves half a file
  }

  // Load what was saved, dropping sessions untouched for two weeks.
  const now = Date.now();
  for (const s of readJson<ChallengeSession[]>("challenge-sessions.json") ?? []) {
    if (now - s.updatedAt > SESSION_TTL_MS) continue;
    // Sessions saved before a game existed get a fresh copy of it.
    s.games = { sinJeem: s.games?.sinJeem ?? initSinJeem() };
    s.undo = { sinJeem: s.undo?.sinJeem ?? [] };
    sessions.set(s.code, s);
  }
  content = readJson<Question[]>("challenge-content.json") ?? [];

  let pending: NodeJS.Timeout | null = null;
  function persistSessions(): void {
    if (pending) return;
    pending = setTimeout(() => {
      pending = null;
      writeJson("challenge-sessions.json", [...sessions.values()]);
    }, 200);
  }

  return {
    get: (code: string) => sessions.get(code.toUpperCase()),
    has: (code: string) => sessions.has(code.toUpperCase()),
    put(s: ChallengeSession): void {
      sessions.set(s.code, s);
      persistSessions();
    },
    /** Writes now (used on shutdown and in tests). */
    flush(): void {
      if (pending) clearTimeout(pending);
      pending = null;
      writeJson("challenge-sessions.json", [...sessions.values()]);
    },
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
      };
      if (d.id) {
        const i = content.findIndex((q) => q.id === d.id);
        if (i < 0) return { ok: false, error: "السؤال غير موجود." };
        content = content.map((q) => (q.id === d.id ? { ...q, ...clean } : q));
        writeJson("challenge-content.json", content);
        return { ok: true, id: d.id };
      }
      const q: Question = { id: newId(), createdAt: Date.now(), ...clean };
      content = [...content, q];
      writeJson("challenge-content.json", content);
      return { ok: true, id: q.id };
    },
    deleteQuestion(id: string): boolean {
      const before = content.length;
      content = content.filter((q) => q.id !== id);
      if (content.length === before) return false;
      writeJson("challenge-content.json", content);
      return true;
    },
  };
}
