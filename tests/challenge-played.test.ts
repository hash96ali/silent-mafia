import { describe, expect, it } from "vitest";
import { noPersistence } from "@/challenge/server/persistence";
import { createSession } from "@/challenge/server/session";
import { openStore } from "@/challenge/server/store";
import { footballPlayedIds, freshFirst } from "@/challenge/shared/played";

describe("questions played in earlier matches", () => {
  it("orders never-played first, then the ones played longest ago", () => {
    const list = [{ id: "a", playedAt: 300 }, { id: "b" }, { id: "c", playedAt: 100 }, { id: "d" }];
    const out = freshFirst(list).map((q) => q.id);
    expect(out.slice(0, 2).sort()).toEqual(["b", "d"]);
    expect(out.slice(2)).toEqual(["c", "a"]);
  });

  it("stamps every question a ٩٠+ match puts on the table, once per match", async () => {
    const store = await openStore(noPersistence);
    const ids = ["habd", "who", "bank", "acting", "spare"].map((sub) => {
      const r = store.saveQuestion({ game: "football", sub, text: sub === "acting" ? "ميسي" : `q-${sub}`, answer: sub === "acting" ? "ميسي" : "1", hint: "", notes: "", level: "easy" });
      if (!r.ok) throw new Error(r.error);
      return r.id;
    });
    const [habd, who, bank, acting, spare] = ids;
    const s = createSession("PLAY", 0);
    store.put(s);
    expect(store.content().every((q) => q.playedAt === undefined)).toBe(true);

    const fb = structuredClone(s.games.football);
    fb.drawn = [who];
    fb.subs.habd.used = [habd];
    fb.subs.bank.usedIds = [bank];
    fb.subs.acting.list = [{ num: 1, name: "ميسي" }];
    fb.subs.acting.used = [1];
    expect([...footballPlayedIds(fb, store.content())].sort()).toEqual([habd, who, bank, acting].sort());

    store.put({ ...s, games: { ...s.games, football: fb } });
    const at = (id: string) => store.content().find((q) => q.id === id)?.playedAt;
    for (const id of [habd, who, bank, acting]) expect(at(id)).toBeTypeOf("number");
    expect(at(spare)).toBeUndefined();

    // Saving the same match again doesn't re-stamp, and editing a question keeps the stamp.
    const first = at(who);
    store.put({ ...s, games: { ...s.games, football: structuredClone(fb) } });
    expect(at(who)).toBe(first);
    store.saveQuestion({ id: who, game: "football", sub: "who", text: "q-who2", answer: "1", hint: "", notes: "", level: "easy" });
    expect(at(who)).toBe(first);
  });
});
