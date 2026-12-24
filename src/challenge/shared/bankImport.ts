/**
 * Questions proposed by the research agent (.claude/agents/question-researcher.md):
 * checks each one against what the question bank form accepts, finds duplicates,
 * and turns it into the draft that `content:save` takes. Used by scripts/bank.ts.
 */
import { SUB_IDS, type SubId } from "../features/football/types";
import { ARABIC_LETTERS } from "../features/letters/logic";
import { LEVELS, type GameId, type Level, type Question, type QuestionDraft } from "./types";

/** One proposed question, as the agent writes it in its proposal file. */
export type Proposal = {
  game: GameId;
  /** ٩٠+: the round type. حروف: the letter. Other games: leave out. */
  sub?: string | null;
  /** ٩٠+ only, and required there. */
  level?: Level | null;
  /** The question. In named round types (the player is the answer) leave it out: the player's name is used. */
  text?: string;
  /** The answer. Named round types: the player's name. الهبد: a number. */
  answer?: string;
  /** من اللاعب؟: 5 clues, hardest first. مسيرة لاعب: clubs in order. توب 10: ten answers, rank 1 first. */
  items?: string[];
  hint?: string;
  /** What it is about (e.g. حيوانات). Named in the host's note, where draws read it to mix subjects. */
  category?: string;
  /** For the host only. */
  notes?: string;
  /** Other answers the host should accept. Added to the host's note. */
  accepted?: string[];
  /** Why the answer is right, short. Added to the host's note. */
  explanation?: string;
  /** Where the answer was checked (links). Kept in the proposal file only. */
  sources?: string[];
  /** Only questions the user approved are added. */
  approved?: boolean;
};

const GAMES: GameId[] = ["football", "letters", "sinJeem", "top10", "possession"];
/** Round types where the player is the answer (the bank keeps the name as the text too). */
export const NAMED_SUBS: SubId[] = ["acting", "password", "commentator", "who", "career"];

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const strs = (v: unknown) => (Array.isArray(v) ? v.map(str) : []);

/** Arabic text folded for comparing: no diacritics or tatweel, one alif/ya/ha form, no punctuation. */
export function fold(s: string): string {
  return s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** Does this answer start with the letter (or with it right after «ال»)? */
export function startsWithLetter(answer: string, letter: string): boolean {
  const a = fold(answer);
  const l = fold(letter);
  if (!a || !l) return false;
  return a.startsWith(l) || (a.startsWith("ال") && a.slice(2).startsWith(l));
}

/** A number the way الهبد needs it: digits only (commas, spaces and Arabic digits allowed). */
export function cleanNumber(v: string): string | null {
  const t = v
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[٬,\s]/g, "")
    .replace(/٫/g, ".");
  return t !== "" && Number.isFinite(Number(t)) ? String(Number(t)) : null;
}

/** Why the bank would refuse this question (the same checks as the host's question form). Empty when fine. */
export function problems(p: Proposal): string[] {
  const out: string[] = [];
  if (!GAMES.includes(p.game)) return [`لعبة غير معروفة: ${String(p.game)}`];
  const sub = str(p.sub);
  const text = str(p.text);
  const answer = str(p.answer);
  const items = strs(p.items);
  if (p.level != null && !LEVELS.includes(p.level)) out.push(`مستوى غير معروف: ${String(p.level)}`);
  if (p.game === "football") {
    if (!SUB_IDS.includes(sub as SubId)) return [`فئة ٩٠+ غير معروفة: ${sub || "(فاضية)"}`];
    if (!p.level) out.push("أسئلة ٩٠+ تحتاج مستوى (easy / medium / hard / insane).");
    const named = NAMED_SUBS.includes(sub as SubId);
    if (named && !answer) out.push("اكتب اسم اللاعب في answer.");
    if (!named && !text) out.push("اكتب السؤال.");
    if (sub === "habd" && cleanNumber(answer) === null) out.push("جواب الهبد لازم يكون رقم.");
    if (sub === "bank" && !answer) out.push("اكتب الجواب.");
    if (sub === "auction" && !(p.accepted?.length || str(p.notes))) out.push("المزاد يحتاج قائمة الإجابات المقبولة (accepted).");
    if (sub === "who" && (items.length !== 5 || items.some((x) => !x))) out.push("من اللاعب؟ يحتاج 5 تلميحات بالضبط.");
    if (sub === "career" && items.filter(Boolean).length < 2) out.push("مسيرة لاعب تحتاج محطتين على الأقل.");
    if (sub === "commentator") out.push("صوت معلق يحتاج مقطع صوت: يضاف يدويًا من لوحة الأسئلة.");
  } else {
    if (p.level) out.push("المستوى لأسئلة ٩٠+ فقط.");
    if (!text) out.push("اكتب السؤال.");
    if (p.game !== "top10" && !answer) out.push("اكتب الجواب.");
    if (p.game === "letters") {
      if (!ARABIC_LETTERS.includes(sub)) out.push(`حرف غير معروف: ${sub || "(فاضي)"}`);
      else if (answer && !startsWithLetter(answer, sub)) out.push(`الجواب «${answer}» ما يبدأ بحرف «${sub}».`);
    } else if (sub) out.push("هذه اللعبة ما لها فئة (sub).");
    if (p.game === "top10" && (items.length !== 10 || items.some((x) => !x))) out.push("توب 10 يحتاج 10 إجابات بالضبط.");
  }
  return out;
}

/** The draft `content:save` takes. Accepted answers and the explanation go in the host's note. */
export function toDraft(p: Proposal): QuestionDraft {
  const sub = str(p.sub) || null;
  const named = p.game === "football" && NAMED_SUBS.includes(sub as SubId);
  let answer = str(p.answer);
  if (p.game === "football" && sub === "habd") answer = cleanNumber(answer) ?? answer;
  const accepted = strs(p.accepted).filter(Boolean);
  const category = str(p.category);
  const notes = [
    category && (p.game === "top10" || p.game === "possession") && !/الفئة:/.test(str(p.notes)) ? `الفئة: ${category}` : "",
    str(p.notes),
    accepted.length ? (sub === "auction" ? `الإجابات (${accepted.length}): ${accepted.join("، ")}` : `يقبل أيضًا: ${accepted.join("، ")}`) : "",
    str(p.explanation),
  ]
    .filter(Boolean)
    .join(" · ")
    .slice(0, 1000);
  const items = strs(p.items).filter(Boolean);
  return {
    game: p.game,
    sub,
    text: named ? answer : str(p.text),
    answer,
    hint: str(p.hint),
    notes,
    items,
    media: null,
    itemMedia: [],
    level: p.game === "football" ? (p.level ?? null) : null,
  };
}

type Keyed = Pick<Question, "game" | "sub" | "text" | "answer">;
/** What makes two questions the same: same game and round type/letter, and the same question (or the same player). */
export function dupKey(q: Keyed): string {
  const named = q.game === "football" && NAMED_SUBS.includes(q.sub as SubId);
  return `${q.game}|${q.sub ?? ""}|${fold(named ? q.answer || q.text : q.text)}`;
}

export type Checked = { index: number; proposal: Proposal; problems: string[]; duplicate: "bank" | "file" | null };

/** Checks every proposal, and marks the ones already in the bank or repeated earlier in the file. */
export function checkAll(list: Proposal[], bank: Keyed[]): Checked[] {
  const seen = new Set(bank.map(dupKey));
  const inFile = new Set<string>();
  return list.map((proposal, index) => {
    const probs = problems(proposal);
    let duplicate: Checked["duplicate"] = null;
    if (!probs.length) {
      const key = dupKey(toDraft(proposal));
      if (seen.has(key)) duplicate = "bank";
      else if (inFile.has(key)) duplicate = "file";
      inFile.add(key);
    }
    return { index, proposal, problems: probs, duplicate };
  });
}
