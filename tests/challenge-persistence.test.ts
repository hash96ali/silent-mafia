import { newDb } from "pg-mem";
import type { Pool } from "pg";
import { describe, expect, it } from "vitest";
import { pgPersistence, type Persistence } from "@/challenge/server/persistence";
import { createSession } from "@/challenge/server/session";
import { openStore } from "@/challenge/server/store";

/** A fresh in-memory Postgres, shared by the "before" and "after restart" stores. */
function memoryPool(): Pool {
  // pg-mem only partly reads "CREATE TABLE IF NOT EXISTS" on an existing table; real Postgres is fine.
  const { Pool } = newDb({ noAstCoverageCheck: true }).adapters.createPg();
  return new Pool() as Pool;
}

describe("saving challenge games to Postgres (Neon)", () => {
  it("keeps sessions and the question bank across a restart", async () => {
    const pool = memoryPool();
    const store = await openStore(pgPersistence(pool));
    const s = createSession("NEON", Date.now());
    store.put(s);
    const res = store.saveQuestion({ game: "sinJeem", sub: null, text: "عاصمة اليابان؟", answer: "طوكيو", hint: "", notes: "" });
    expect(res.ok).toBe(true);
    await store.flush();

    // Changing the session again updates its row rather than adding one.
    store.put({ ...s, teams: [{ ...s.teams[0], name: "الصقور" }, s.teams[1]] });
    await store.flush();

    const after = await openStore(pgPersistence(pool));
    expect(after.get("NEON")?.hostToken).toBe(s.hostToken);
    expect(after.get("NEON")?.teams[0].name).toBe("الصقور");
    expect(after.content().map((q) => q.answer)).toEqual(["طوكيو"]);
    const rows = await pool.query("SELECT count(*)::int AS n FROM challenge_sessions");
    expect(rows.rows[0].n).toBe(1);
  });

  it("keeps each career stage's logo beside its stage when empty stages are dropped", async () => {
    const store = await openStore(pgPersistence(memoryPool()));
    const logo = "b".repeat(24);
    store.saveQuestion({ game: "football", sub: "career", text: "رونالدو", answer: "رونالدو", hint: "", notes: "", items: ["سبورتنغ", " ", "ريال مدريد"], itemMedia: [null, logo, logo] });
    const q = store.content()[0];
    expect(q.items).toEqual(["سبورتنغ", "ريال مدريد"]);
    expect(q.itemMedia).toEqual([null, logo]);
  });

  it("drops sessions untouched for two weeks", async () => {
    const pool = memoryPool();
    const store = await openStore(pgPersistence(pool));
    store.put({ ...createSession("OLDD", 0), updatedAt: Date.now() - 15 * 24 * 3600 * 1000 });
    store.put(createSession("NEWW", Date.now()));
    await store.flush();
    const after = await openStore(pgPersistence(pool));
    expect(after.has("OLDD")).toBe(false);
    expect(after.has("NEWW")).toBe(true);
  });

  it("keeps changes in memory and retries when saving fails", async () => {
    let failing = true;
    const written: string[] = [];
    const flaky: Persistence = {
      load: async () => ({ sessions: [], content: [] }),
      writeSessions: async (changed) => {
        if (failing) throw new Error("db asleep");
        written.push(...changed.map((s) => s.code));
      },
      deleteSessions: async () => {},
      writeContent: async () => {},
      writeMedia: async () => {},
      readMedia: async () => null,
    };
    const store = await openStore(flaky, () => {});
    store.put(createSession("RTRY", Date.now()));
    await store.flush();
    expect(written).toEqual([]);
    expect(store.has("RTRY")).toBe(true);
    failing = false;
    await store.flush();
    expect(written).toEqual(["RTRY"]);
  });
});

describe("media", () => {
  it("saves and reads uploads in Postgres", async () => {
    const db = newDb({ noAstCoverageCheck: true });
    const { Pool } = db.adapters.createPg();
    const p = pgPersistence(new Pool());
    await p.writeMedia("b".repeat(24), "audio/mpeg", Buffer.from([1, 2, 3]));
    const m = await p.readMedia("b".repeat(24));
    expect(m?.mime).toBe("audio/mpeg");
    expect([...(m?.data ?? [])]).toEqual([1, 2, 3]);
    expect(await p.readMedia("c".repeat(24))).toBeNull();
  });
});

describe("question levels", () => {
  it("keeps a valid level, drops an unknown one, and clears it on edit", async () => {
    const { noPersistence } = await import("@/challenge/server/persistence");
    const store = await openStore(noPersistence);
    const base = { game: "football" as const, sub: "habd", text: "كم؟", answer: "3", hint: "", notes: "" };
    const a = store.saveQuestion({ ...base, level: "insane" });
    const b = store.saveQuestion({ ...base, level: "nope" as never });
    if (!a.ok || !b.ok) throw new Error("save failed");
    expect(store.content().find((q) => q.id === a.id)?.level).toBe("insane");
    expect(store.content().find((q) => q.id === b.id)).not.toHaveProperty("level");
    store.saveQuestion({ ...base, id: a.id, level: null });
    expect(store.content().find((q) => q.id === a.id)).not.toHaveProperty("level");
  });
});
