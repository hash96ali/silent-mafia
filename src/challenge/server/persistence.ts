import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { Pool } from "pg";
import type { ChallengeSession, Question } from "../shared/types";

/**
 * Where challenge data is saved. Locally: JSON files in a folder. Online
 * (Render's free plan has no disk): a Postgres database such as Neon.
 */
export type Saved = { sessions: ChallengeSession[]; content: Question[] };

export interface Persistence {
  load(): Promise<Saved>;
  /** `changed` are the sessions that changed since the last write; `all` is every session. */
  writeSessions(changed: ChallengeSession[], all: ChallengeSession[]): Promise<void>;
  deleteSessions(codes: string[]): Promise<void>;
  writeContent(all: Question[]): Promise<void>;
  /** Uploaded images and audio clips. */
  writeMedia(id: string, mime: string, data: Buffer): Promise<void>;
  readMedia(id: string): Promise<{ mime: string; data: Buffer } | null>;
}

/** Nothing saved (tests). */
export const noPersistence: Persistence = {
  load: async () => ({ sessions: [], content: [] }),
  writeSessions: async () => {},
  deleteSessions: async () => {},
  writeContent: async () => {},
  writeMedia: async () => {},
  readMedia: async () => null,
};

export function filePersistence(dir: string): Persistence {
  const file = (name: string) => path.join(dir, name);
  const read = <T>(name: string): T | null => {
    try {
      return JSON.parse(readFileSync(file(name), "utf8")) as T;
    } catch {
      return null;
    }
  };
  const write = (name: string, data: unknown) => {
    mkdirSync(dir, { recursive: true });
    const tmp = `${file(name)}.tmp`;
    writeFileSync(tmp, JSON.stringify(data));
    renameSync(tmp, file(name)); // atomic: a crash never leaves half a file
  };
  return {
    load: async () => ({ sessions: read<ChallengeSession[]>("challenge-sessions.json") ?? [], content: read<Question[]>("challenge-content.json") ?? [] }),
    writeSessions: async (_changed, all) => write("challenge-sessions.json", all),
    deleteSessions: async () => {}, // the next full write leaves them out
    writeContent: async (all) => write("challenge-content.json", all),
    async writeMedia(id, mime, data) {
      mkdirSync(path.join(dir, "media"), { recursive: true });
      writeFileSync(path.join(dir, "media", id), data);
      writeFileSync(path.join(dir, "media", `${id}.type`), mime);
    },
    async readMedia(id) {
      try {
        return { data: readFileSync(path.join(dir, "media", id)), mime: readFileSync(path.join(dir, "media", `${id}.type`), "utf8") };
      } catch {
        return null;
      }
    },
  };
}

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS challenge_sessions (
    code text PRIMARY KEY,
    data jsonb NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE TABLE IF NOT EXISTS challenge_kv (
    key text PRIMARY KEY,
    value jsonb NOT NULL
  );
  CREATE TABLE IF NOT EXISTS challenge_media (
    id text PRIMARY KEY,
    mime text NOT NULL,
    data bytea NOT NULL
  );
`;

/** One row per session (so a move only rewrites that session), plus the question bank in one row. */
export function pgPersistence(pool: Pool): Persistence {
  let ready: Promise<unknown> | null = null;
  const init = () => (ready ??= pool.query(SCHEMA));
  return {
    async load() {
      await init();
      const s = await pool.query<{ data: ChallengeSession }>("SELECT data FROM challenge_sessions");
      const c = await pool.query<{ value: Question[] }>("SELECT value FROM challenge_kv WHERE key = 'content'");
      return { sessions: s.rows.map((r) => r.data), content: c.rows[0]?.value ?? [] };
    },
    async writeSessions(changed) {
      await init();
      for (const s of changed) {
        await pool.query(
          `INSERT INTO challenge_sessions (code, data, updated_at) VALUES ($1, $2, now())
           ON CONFLICT (code) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
          [s.code, JSON.stringify(s)],
        );
      }
    },
    async deleteSessions(codes) {
      await init();
      for (const code of codes) await pool.query("DELETE FROM challenge_sessions WHERE code = $1", [code]);
    },
    async writeContent(all) {
      await init();
      await pool.query(
        `INSERT INTO challenge_kv (key, value) VALUES ('content', $1)
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
        [JSON.stringify(all)],
      );
    },
    async writeMedia(id, mime, data) {
      await init();
      await pool.query("INSERT INTO challenge_media (id, mime, data) VALUES ($1, $2, $3) ON CONFLICT (id) DO NOTHING", [id, mime, data]);
    },
    async readMedia(id) {
      await init();
      const r = await pool.query<{ mime: string; data: Buffer }>("SELECT mime, data FROM challenge_media WHERE id = $1", [id]);
      return r.rows[0] ?? null;
    },
  };
}
