import { describe, expect, it } from "vitest";
import { checkAll, cleanNumber, fold, problems, startsWithLetter, toDraft, type Proposal } from "@/challenge/shared/bankImport";

const ten = Array.from({ length: 10 }, (_, i) => `جواب ${i + 1}`);

describe("أسئلة وكيل البحث", () => {
  it("accepts a good question for every game the agent can fill", () => {
    const ok: Proposal[] = [
      { game: "football", sub: "habd", level: "easy", text: "كم هدف؟", answer: "1,234" },
      { game: "football", sub: "acting", level: "medium", answer: "رونالدينيو" },
      { game: "football", sub: "password", level: "hard", answer: "مودريتش" },
      { game: "football", sub: "auction", level: "easy", text: "اذكر أندية الدوري", accepted: ["الهلال", "النصر"] },
      { game: "football", sub: "bank", level: "insane", text: "سؤال؟", answer: "جواب" },
      { game: "football", sub: "who", level: "hard", answer: "تشافي", items: ["1", "2", "3", "4", "5"] },
      { game: "football", sub: "career", level: "medium", answer: "إيتو", items: ["برشلونة", "إنتر"] },
      { game: "letters", sub: "ب", text: "دولة؟", answer: "البرازيل" },
      { game: "sinJeem", text: "سؤال؟", answer: "جواب" },
      { game: "possession", text: "سؤال؟", answer: "جواب" },
      { game: "top10", text: "أكثر الهدافين", items: ten },
    ];
    for (const p of ok) expect(problems(p), JSON.stringify(p)).toEqual([]);
  });

  it("refuses what the host's form refuses", () => {
    expect(problems({ game: "football", sub: "habd", level: "easy", text: "كم؟", answer: "كثير" })).toContain("جواب الهبد لازم يكون رقم.");
    expect(problems({ game: "football", sub: "who", level: "easy", answer: "س", items: ["1", "2", "3", "4"] })).toContain("من اللاعب؟ يحتاج 5 تلميحات بالضبط.");
    expect(problems({ game: "football", sub: "career", level: "easy", answer: "س", items: ["نادي"] })).toContain("مسيرة لاعب تحتاج محطتين على الأقل.");
    expect(problems({ game: "top10", text: "موضوع", items: ten.slice(0, 9) })).toContain("توب 10 يحتاج 10 إجابات بالضبط.");
    expect(problems({ game: "football", sub: "commentator", level: "easy", answer: "هدف" })[0]).toMatch(/مقطع صوت/);
    expect(problems({ game: "football", sub: "general", level: "easy", text: "س", answer: "ج" })[0]).toMatch(/فئة ٩٠\+ غير معروفة/);
  });

  it("needs a level in ٩٠+ and none elsewhere", () => {
    expect(problems({ game: "football", sub: "bank", text: "س", answer: "ج" })[0]).toMatch(/تحتاج مستوى/);
    expect(problems({ game: "sinJeem", level: "easy", text: "س", answer: "ج" })).toContain("المستوى لأسئلة ٩٠+ فقط.");
    expect(problems({ game: "football", sub: "bank", level: "legend" as never, text: "س", answer: "ج" })[0]).toMatch(/مستوى غير معروف/);
  });

  it("checks حروف answers start with the letter, with or without «ال»", () => {
    expect(startsWithLetter("البرازيل", "ب")).toBe(true);
    expect(startsWithLetter("أرجنتين", "ا")).toBe(true);
    expect(startsWithLetter("مصر", "ب")).toBe(false);
    expect(problems({ game: "letters", sub: "ب", text: "دولة؟", answer: "مصر" })[0]).toMatch(/ما يبدأ بحرف/);
    expect(problems({ game: "letters", sub: "Z", text: "س", answer: "ج" })[0]).toMatch(/حرف غير معروف/);
  });

  it("reads numbers written the Arabic way", () => {
    expect(cleanNumber("٨٨٬٩٦٦")).toBe("88966");
    expect(cleanNumber("1,234")).toBe("1234");
    expect(cleanNumber("2.5")).toBe("2.5");
    expect(cleanNumber("حوالي ٥")).toBeNull();
  });

  it("turns a proposal into the draft the bank saves", () => {
    expect(toDraft({ game: "football", sub: "who", level: "hard", answer: "تشافي", items: ["1", "2", "3", "4", "5"], sources: ["https://x"] })).toMatchObject({
      text: "تشافي",
      answer: "تشافي",
      items: ["1", "2", "3", "4", "5"],
      level: "hard",
    });
    expect(toDraft({ game: "football", sub: "habd", level: "easy", text: "كم؟", answer: "٨٨٬٩٦٦" }).answer).toBe("88966");
    expect(toDraft({ game: "football", sub: "auction", level: "easy", text: "اذكر", accepted: ["أ", "ب"] }).notes).toBe("الإجابات (2): أ، ب");
    const d = toDraft({ game: "sinJeem", text: "عاصمة؟", answer: "الرياض", accepted: ["رياض"], explanation: "العاصمة منذ 1932", notes: "سهل" });
    expect(d.notes).toBe("سهل · يقبل أيضًا: رياض · العاصمة منذ 1932");
    expect(d.level).toBeNull();
    expect(d).not.toHaveProperty("sources");
  });

  it("finds questions already in the bank or repeated in the file, ignoring spelling", () => {
    const bank = [{ game: "football" as const, sub: "habd", text: "كم مباراة لعبها ليونيل ميسي مع برشلونة؟", answer: "778" }];
    const list: Proposal[] = [
      { game: "football", sub: "habd", level: "easy", text: "كم مباراة لعبها ليونيل ميسي مع برشلونة", answer: "778" },
      { game: "football", sub: "acting", level: "easy", answer: "أحمد" },
      { game: "football", sub: "acting", level: "hard", answer: "احمد" },
      { game: "football", sub: "password", level: "hard", answer: "احمد" },
      { game: "sinJeem", text: "" },
    ];
    expect(checkAll(list, bank).map((c) => [c.duplicate, c.problems.length > 0])).toEqual([
      ["bank", false],
      [null, false],
      ["file", false],
      [null, false],
      [null, true],
    ]);
    expect(fold("كُرَةُ  القَدَمِ!")).toBe("كره القدم");
  });
});
