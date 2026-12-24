import { describe, expect, it } from "vitest";
import { toDraft } from "@/challenge/shared/bankImport";
import { categoryOf, mixedDraw } from "@/challenge/shared/category";
import type { Question } from "@/challenge/shared/types";

const make = (id: string, category: string, playedAt?: number): Question => ({ id, game: "possession", sub: null, text: id, answer: "ج", hint: "", notes: `الفئة: ${category} · الصعوبة: سهل`, createdAt: 0, ...(playedAt ? { playedAt } : {}) });

describe("question subjects", () => {
  it("reads the subject from the host's note, else from the wording", () => {
    expect(categoryOf(make("x", "أكل ولغة ومنوعات"))).toBe("أكل ولغة ومنوعات");
    expect(categoryOf({ text: "أطول 10 أنهار في العالم", notes: "" })).toBe("جغرافيا");
    expect(categoryOf({ text: "الهدافون التاريخيون لليفربول", notes: "الصعوبة: صعب" })).toBe("رياضة");
    expect(categoryOf({ text: "أكثر 10 دول في العالم إنتاجًا للأرز", notes: "" })).toBe("أكل");
    expect(categoryOf({ text: "شي غريب", notes: "" })).toBe("منوعات");
  });

  it("keeps a proposal's subject in the note", () => {
    const p = { game: "top10" as const, text: "أسرع 10 حيوانات", items: Array.from({ length: 10 }, (_, i) => `ح${i}`), category: "حيوانات", notes: "تنبيه" };
    expect(toDraft(p).notes).toBe("الفئة: حيوانات · تنبيه");
    expect(toDraft({ ...p, notes: "الفئة: أكل" }).notes).toBe("الفئة: أكل");
  });

  it("never draws the same subject twice in a row while others are left, however big it is", () => {
    const sizes = { جغرافيا: 60, تاريخ: 20, أكل: 20, علوم: 20 };
    let bank = Object.entries(sizes).flatMap(([c, n]) => Array.from({ length: n }, (_, i) => make(`${c}${i}`, c)));
    const drawn: string[] = [];
    for (let i = 1; i <= 40; i++) {
      const q = mixedDraw(bank.filter((x) => !x.playedAt), bank)!;
      drawn.push(categoryOf(q));
      bank = bank.map((x) => (x.id === q.id ? { ...x, playedAt: i } : x));
    }
    for (let i = 2; i < drawn.length; i++) expect(new Set(drawn.slice(i - 1, i + 1)).size).toBe(2);
    expect(drawn.filter((c) => c === "جغرافيا").length).toBeLessThan(21);
  });

  it("still prefers questions no match has played over a new subject", () => {
    const bank = [make("a", "أكل", 5), make("b", "أكل"), make("c", "تاريخ", 1)];
    expect(mixedDraw(bank, bank)?.id).toBe("b");
    expect(mixedDraw([bank[0], bank[2]], bank)?.id).toBe("c");
    expect(mixedDraw([], bank)).toBeUndefined();
  });
});
