import { RotateCcw } from "lucide-react";
import { isRepeat, playCount } from "../shared/played";
import type { Question } from "../shared/types";

/**
 * Tells the host the question(s) now on the table were played in an earlier match
 * (draws only come back to those once the bank has none left). No question text, so
 * it never spoils a secret answer (بدون كلام) on the host screen.
 */
export function RepeatNotice({ content, ids }: { content: Question[]; ids: (string | null | undefined)[] }) {
  const want = new Set(ids.filter((x): x is string => !!x));
  const reps = content.filter((q) => want.has(q.id) && isRepeat(q));
  if (!reps.length) return null;
  const before = Math.max(...reps.map((q) => playCount(q) - 1));
  return (
    <p className="mt-2 flex items-center gap-2 rounded-lg border border-amber-400/50 bg-amber-400/10 px-3 py-1.5 text-sm font-bold text-amber-300">
      <RotateCcw className="size-4 shrink-0" />
      {reps.length === 1 && want.size === 1
        ? "سؤال معاد: انلعب في مباراة قبل"
        : `${reps.length} من الأسئلة الحالية معادة: انلعبت في مباراة قبل`}
      {before > 1 && <span className="font-normal text-amber-200/80">({before} مرات)</span>}
    </p>
  );
}

/** The question(s) a ٩٠+ match put on the table last: the newest stamp among this match's ids. */
export function newestPlayed(content: Question[], ids: Set<string>): string[] {
  const mine = content.filter((q) => ids.has(q.id) && q.playedAt);
  if (!mine.length) return [];
  const top = Math.max(...mine.map((q) => q.playedAt ?? 0));
  return mine.filter((q) => q.playedAt === top).map((q) => q.id);
}
