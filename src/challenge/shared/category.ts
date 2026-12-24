import { freshFirst } from "./played";
import type { Question } from "./types";

/**
 * What a question is about, so draws can mix subjects instead of running four
 * geography questions in a row. The host's note names it («الفئة: أكل»); توب 10
 * questions added before that was written are recognised by their wording.
 */

const GUESSES: [string, RegExp][] = [
  ["رياضة", /هداف|لاعب|صفقات انتقال|الأندية|أندية|منتخب|الدوري|دوري|الكرة الذهبية|الحراس|أولمبي|أولمبياد|NBA|الديكاثلون|الشطرنج|ألعاب آسيوية/],
  ["أفلام وألعاب", /فيلم|أفلام|ديزني|بيكسار|بوكيمون|نتفليكس|أجهزة ألعاب|سلسلة «فاست/],
  ["دين وثقافة إسلامية", /سور|الأئمة|أئمة|النبي|جزء عمّ/],
  ["تاريخ", /خلفاء|سلاطين|أباطرة|رؤساء|ملوك|رواد/],
  ["أكل", /أرز|قمح|تمور|أكلات|فواكه|خضار/],
  ["علوم وطبيعة", /أقمار|عناصر|الألكانات|موس|أعداد أولية|قوى العدد/],
  ["لغات وحروف", /لغات|حروف|الأشهر|الأبراج|الأعداد|الأبجدية|أبجد/],
  ["فلوس وشركات", /علامات تجارية|شركات|اقتصادات|نفط|للغاز|أندرويد|وحدات تخزين/],
  ["جغرافيا", /دول|قمم|أنهار|بحيرات|جزر|ولايات|مدن|مناطق|مطارات|القارات/],
];

export function categoryOf(q: Pick<Question, "text" | "notes">): string {
  const named = /الفئة:\s*([^·\n]+)/.exec(q.notes ?? "")?.[1].trim();
  return named || (GUESSES.find(([, re]) => re.test(q.text))?.[0] ?? "منوعات");
}

/**
 * Picks the next question from `from`: only ones no match has played while any are
 * left, and never from the subjects played most recently (half of those still
 * available). The subject is picked first, so a big one doesn't come up more often.
 * `bank` is the game's whole bank, whose play times tell which subjects came last.
 */
export function mixedDraw(from: Question[], bank: Question[], rng: () => number = Math.random): Question | undefined {
  const unplayed = from.filter((q) => !q.playedAt);
  const pool = unplayed.length ? unplayed : from;
  if (!pool.length) return undefined;
  const last = new Map<string, number>();
  for (const q of bank) {
    const c = categoryOf(q);
    last.set(c, Math.max(last.get(c) ?? 0, q.playedAt ?? 0));
  }
  const available = [...new Set(pool.map(categoryOf))].sort((a, b) => (last.get(a) ?? 0) - (last.get(b) ?? 0));
  const rested = available.slice(0, Math.ceil(available.length / 2));
  const pick = rested[Math.floor(rng() * rested.length)];
  return freshFirst(pool.filter((q) => categoryOf(q) === pick), rng)[0];
}
