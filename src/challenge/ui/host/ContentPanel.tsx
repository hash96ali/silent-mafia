"use client";

import {
  ImagePlus,
  Loader2,
  Pencil,
  Plus,
  Scissors,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useState } from "react";
import type { SubId } from "../../features/football/types";
import { SUB_NAMES } from "../../features/football/types";
import { ARABIC_LETTERS } from "../../features/letters/logic";
import type {
  GameId,
  HostView,
  Question,
  QuestionDraft,
} from "../../shared/types";
import { GAME_NAMES, LEVEL_NAMES, LEVELS, type Level } from "../../shared/types";
import {
  call,
  saveLogo,
  searchLogos,
  uploadMedia,
  type LogoHit,
} from "../client";
import { Btn, Card, ConfirmBtn, field, useErrors } from "../kit";
import { AudioTrimmer } from "./AudioTrimmer";

const GAMES = Object.keys(GAME_NAMES) as GameId[];
const empty = (game: GameId, sub: string | null = null): QuestionDraft => ({
  game,
  sub,
  text: "",
  answer: "",
  hint: "",
  notes: "",
  items: sub === "career" ? ["", ""] : game === "top10" ? Array(10).fill("") : [],
  media: null,
  itemMedia: [],
});

/** Football subcategories whose items come from the bank. */
const FB_SUBS: SubId[] = [
  "habd",
  "acting",
  "password",
  "auction",
  "commentator",
  "bank",
  "who",
  "career",
];
/** Where the item is a player to guess, the player's name is the item. */
const NAMED: SubId[] = ["acting", "password", "commentator", "who", "career"];

/** The question bank: questions belong to one game and never mix. */
export function ContentPanel({ view }: { view: HostView }) {
  const [game, setGame] = useState<GameId>("sinJeem");
  const [fbSub, setFbSub] = useState<SubId>("habd");
  const [letter, setLetter] = useState<string>(ARABIC_LETTERS[0]);
  const [draft, setDraft] = useState<QuestionDraft>(empty("sinJeem"));
  const [uploading, setUploading] = useState(false);
  /** A commentator clip being trimmed before upload (a picked file, or a saved clip's url). */
  const [trim, setTrim] = useState<{ source: Blob | string; name: string } | null>(null);
  const { report, toast } = useErrors();
  const football = game === "football";
  const letters = game === "letters";
  const top10 = game === "top10";
  const sub = football ? fbSub : letters ? letter : null;
  const named = football && NAMED.includes(fbSub);
  const list = view.content.filter(
    (q) => q.game === game && (!football || q.sub === fbSub) && (!letters || q.sub === letter),
  );
  const items = draft.items ?? [];

  async function save() {
    const d = { ...draft, game, sub, text: named ? draft.answer : draft.text };
    const res = await call<{ id: string }>("content:save", d);
    report(res);
    if (res.ok) {
      setDraft({ ...empty(game, sub), level: draft.level });
      setTrim(null);
    }
  }

  async function upload(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    const res = await uploadMedia(file);
    setUploading(false);
    if (!res.ok) return report(res);
    setDraft((d) => ({ ...d, media: res.id }));
  }

  const edit = (q: Question) => {
    if (q.game === "letters" && q.sub) setLetter(q.sub);
    setDraft({
      id: q.id,
      game: q.game,
      sub: q.sub,
      text: q.text,
      answer: q.answer,
      hint: q.hint,
      notes: q.notes,
      items: q.game === "top10" ? Array.from({ length: 10 }, (_, i) => q.items?.[i] ?? "") : (q.items ?? []),
      media: q.media ?? null,
      itemMedia: q.itemMedia ?? [],
      level: q.level ?? null,
    });
  };
  const pics = draft.itemMedia ?? [];
  const [stageBusy, setStageBusy] = useState<number | null>(null);
  const [finding, setFinding] = useState<number | null>(null);
  async function uploadLogo(i: number, file: File | undefined) {
    if (!file) return;
    setStageBusy(i);
    const res = await uploadMedia(file);
    setStageBusy(null);
    if (!res.ok) return report(res);
    setLogo(i, res.id);
  }
  async function pickLogo(i: number, hit: LogoHit) {
    setStageBusy(i);
    const res = await saveLogo(hit.badge);
    setStageBusy(null);
    if (!res.ok) return report(res);
    setLogo(i, res.id);
    setFinding(null);
  }
  function setLogo(i: number, id: string) {
    setDraft((d) => {
      const next = [...(d.itemMedia ?? [])];
      while (next.length <= i) next.push(null);
      next[i] = id;
      return { ...d, itemMedia: next };
    });
  }
  const setStage = (i: number, v: string) =>
    setDraft((d) => ({
      ...d,
      items: (d.items ?? []).map((x, j) => (j === i ? v : x)),
    }));
  const dropStage = (i: number) =>
    setDraft((d) => ({
      ...d,
      items: (d.items ?? []).filter((_, j) => j !== i),
      itemMedia: (d.itemMedia ?? []).filter((_, j) => j !== i),
    }));
  const canSave =
    !uploading &&
    stageBusy === null &&
    (named ? !!draft.answer.trim() : !!draft.text.trim()) &&
    (!football ||
      fbSub !== "habd" ||
      (draft.answer.trim() !== "" && Number.isFinite(Number(draft.answer)))) &&
    (!football ||
      fbSub !== "who" ||
      (items.length === 5 && items.every((x) => x.trim()))) &&
    (!football ||
      fbSub !== "career" ||
      items.filter((x) => x.trim()).length >= 2) &&
    (!football || fbSub !== "commentator" || !!draft.media) &&
    (!top10 || (items.length === 10 && items.every((x) => x.trim())));

  return (
    <div className="grid gap-4 lg:grid-cols-[380px_1fr]">
      <Card title={draft.id ? "تعديل سؤال" : "سؤال جديد"}>
        <div className="flex flex-col gap-3">
          <Labeled label="اللعبة">
            <select
              className={field}
              value={game}
              onChange={(e) => {
                const g = e.target.value as GameId;
                setGame(g);
                setDraft(empty(g, g === "football" ? fbSub : g === "letters" ? letter : null));
              }}
            >
              {GAMES.map((g) => (
                <option key={g} value={g}>
                  {GAME_NAMES[g]}
                </option>
              ))}
            </select>
          </Labeled>
          {football && (
            <Labeled label="الفئة">
              <select
                className={field}
                value={fbSub}
                onChange={(e) => {
                  const s = e.target.value as SubId;
                  setFbSub(s);
                  setDraft(empty(game, s));
                }}
              >
                {FB_SUBS.map((s) => (
                  <option key={s} value={s}>
                    {SUB_NAMES[s]}
                  </option>
                ))}
              </select>
            </Labeled>
          )}
          {letters && (
            <div className="flex flex-col gap-1">
              <span className="text-xs text-neutral-400">الحرف</span>
              <div className="grid grid-cols-7 gap-1.5">
                {ARABIC_LETTERS.map((l) => (
                  <button
                    key={l}
                    type="button"
                    onClick={() => {
                      setLetter(l);
                      setDraft((d) => ({ ...d, sub: l }));
                    }}
                    className={`rounded-lg border py-1.5 text-lg font-black transition ${l === letter ? "border-fuchsia-400 bg-fuchsia-500/25 text-white" : "border-white/10 bg-black/30 text-neutral-300 hover:border-fuchsia-400/50"}`}
                  >
                    {l}
                    <span className="block text-[10px] font-normal text-neutral-500">{view.content.filter((q) => q.game === "letters" && q.sub === l).length}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          {!named && (
            <Labeled label="السؤال">
              <textarea
                className={`${field} min-h-24`}
                value={draft.text}
                onChange={(e) => setDraft({ ...draft, text: e.target.value })}
              />
            </Labeled>
          )}
          {top10 && (
            <Labeled label="العشر إجابات بالترتيب (الأبعد نقاطها أكثر)">
              <div className="flex flex-col gap-2">
                {Array.from({ length: 10 }, (_, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <span className="w-14 shrink-0 text-xs font-bold text-neutral-400">
                      رقم <bdi>{i + 1}</bdi>
                    </span>
                    <input
                      className={field}
                      placeholder={i === 0 ? "نقطة" : i === 1 ? "نقطتين" : `${i + 1} نقاط`}
                      value={items[i] ?? ""}
                      onChange={(e) => setStage(i, e.target.value)}
                    />
                  </div>
                ))}
              </div>
            </Labeled>
          )}
          {!(football && fbSub === "auction") && !top10 && (
            <Labeled
              label={
                named
                  ? "اسم اللاعب"
                  : football && fbSub === "habd"
                    ? "الجواب الصحيح (رقم)"
                    : "الإجابة الصحيحة"
              }
            >
              <input
                className={field}
                inputMode={football && fbSub === "habd" ? "decimal" : undefined}
                value={draft.answer}
                onChange={(e) => setDraft({ ...draft, answer: e.target.value })}
              />
            </Labeled>
          )}
          {football && fbSub === "who" && (
            <Labeled label="5 تلميحات (الأول الأصعب)">
              <div className="flex flex-col gap-2">
                {[0, 1, 2, 3, 4].map((i) => (
                  <input
                    key={i}
                    className={field}
                    placeholder={`التلميح ${i + 1} = ${5 - i} نقاط`}
                    value={items[i] ?? ""}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        items: [0, 1, 2, 3, 4].map((j) =>
                          j === i ? e.target.value : (items[j] ?? ""),
                        ),
                      })
                    }
                  />
                ))}
              </div>
            </Labeled>
          )}
          {football && fbSub === "career" && (
            <Labeled label="المحطات بالترتيب، وشعار كل نادي (اختياري)">
              <div className="flex flex-col gap-2">
                {items.map((st, i) => (
                  <div key={i} className="flex flex-col gap-2">
                    <div className="flex items-center gap-2">
                      <span className="w-5 text-center text-xs font-bold text-neutral-500">
                        {i + 1}
                      </span>
                      <label
                        className="relative flex size-10 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-lg border border-dashed border-white/20 bg-black/20 hover:border-[var(--acc-2,#fbbf24)]"
                        title="شعار النادي"
                      >
                        {pics[i] ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={`/challenge-media/${pics[i]}`}
                            alt=""
                            className="size-full object-contain p-0.5"
                          />
                        ) : (
                          <ImagePlus
                            className={`size-4 text-neutral-400 ${stageBusy === i ? "animate-pulse" : ""}`}
                          />
                        )}
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => (
                            void uploadLogo(i, e.target.files?.[0]),
                            (e.target.value = "")
                          )}
                        />
                      </label>
                      <input
                        className={field}
                        placeholder={
                          i === 0 ? "مثلاً: سبورتنغ لشبونة (2002)" : "النادي"
                        }
                        value={st}
                        onChange={(e) => setStage(i, e.target.value)}
                      />
                      <button
                        type="button"
                        className={`flex shrink-0 items-center gap-1 rounded-lg border px-2 py-2 text-xs font-bold ${finding === i ? "border-[#2f6bff] bg-[#2f6bff]/20 text-white" : "border-white/10 text-blue-200 hover:bg-white/5"}`}
                        onClick={() => setFinding(finding === i ? null : i)}
                        title="دوّر الشعار"
                      >
                        <Search className="size-3.5" /> الشعار
                      </button>
                      {items.length > 2 && (
                        <button
                          type="button"
                          className="text-neutral-500 hover:text-rose-400"
                          onClick={() => dropStage(i)}
                          title="احذف المحطة"
                        >
                          <X className="size-4" />
                        </button>
                      )}
                    </div>
                    {finding === i && (
                      <LogoFinder
                        initial={st}
                        busy={stageBusy === i}
                        onPick={(h) => void pickLogo(i, h)}
                      />
                    )}
                  </div>
                ))}
                {items.length < 15 && (
                  <Btn
                    onClick={() =>
                      setDraft({ ...draft, items: [...items, ""] })
                    }
                  >
                    <Plus className="size-4" /> أضف محطة
                  </Btn>
                )}
              </div>
            </Labeled>
          )}
          {football && (fbSub === "password" || fbSub === "commentator") && (
            <Labeled
              label={fbSub === "password" ? "صورة اللاعب" : "مقطع صوت المعلق"}
            >
              <input
                type="file"
                accept={fbSub === "password" ? "image/*" : "audio/*"}
                className="text-sm text-neutral-300"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (!f) return;
                  // Commentator clips open in the trimmer first; the cut part is what gets uploaded.
                  if (fbSub === "commentator") setTrim({ source: f, name: f.name });
                  else void upload(f);
                }}
              />
              <span className="text-xs text-neutral-500">
                {uploading
                  ? "جارٍ الرفع…"
                  : draft.media
                    ? "تم الرفع ✓"
                    : trim
                      ? "قص المقطع ثم اضغط «قص واستخدم»"
                      : fbSub === "commentator"
                      ? "مطلوب"
                      : "اختياري"}
              </span>
            </Labeled>
          )}
          {football && fbSub === "commentator" && trim && (
            <AudioTrimmer
              key={typeof trim.source === "string" ? trim.source : trim.name}
              source={trim.source}
              name={trim.name}
              onCancel={() => setTrim(null)}
              onDone={(f) => {
                setTrim(null);
                void upload(f);
              }}
            />
          )}
          {football && fbSub === "commentator" && !trim && draft.media && (
            <div className="flex flex-wrap items-center gap-2">
              <audio controls src={`/challenge-media/${draft.media}`} className="h-10 max-w-full" />
              <Btn onClick={() => setTrim({ source: `/challenge-media/${draft.media}`, name: draft.answer || "المقطع" })}>
                <Scissors className="size-4" /> قص المقطع
              </Btn>
            </div>
          )}
          {!football && !top10 && (
            <Labeled label="تلميح (اختياري)">
              <input
                className={field}
                value={draft.hint}
                onChange={(e) => setDraft({ ...draft, hint: e.target.value })}
              />
            </Labeled>
          )}
          {football && (
            <Labeled label="المستوى">
              <select
                className={field}
                value={draft.level ?? ""}
                onChange={(e) =>
                  setDraft({ ...draft, level: (e.target.value || null) as Level | null })
                }
              >
                <option value="">بدون مستوى (ينسحب في كل المستويات)</option>
                {LEVELS.map((lv) => (
                  <option key={lv} value={lv}>
                    {LEVEL_NAMES[lv]}
                  </option>
                ))}
              </select>
            </Labeled>
          )}
          <Labeled label="ملاحظة للمقدّم فقط (اختياري)">
            <input
              className={field}
              value={draft.notes}
              onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
            />
          </Labeled>
          <div className="flex gap-2">
            <Btn
              tone="primary"
              className="flex-1"
              onClick={save}
              disabled={!canSave}
            >
              {draft.id ? "احفظ التعديل" : "أضف"}
            </Btn>
            {draft.id && (
              <Btn onClick={() => setDraft(empty(game, sub))}>إلغاء</Btn>
            )}
          </div>
        </div>
      </Card>

      <Card
        title={
          football
            ? `${GAME_NAMES[game]} · ${SUB_NAMES[fbSub]}`
            : letters
              ? `${GAME_NAMES[game]} · حرف «${letter}»`
              : `أسئلة ${GAME_NAMES[game]}`
        }
        aside={
          <span className="text-sm text-neutral-400">{list.length} سؤال</span>
        }
      >
        <ul className="flex flex-col gap-2">
          {list.map((q) => (
            <li
              key={q.id}
              className="flex items-start gap-3 rounded-xl border border-white/5 bg-black/20 p-3"
            >
              <div className="min-w-0 flex-1">
                <p className="font-bold text-white">
                  {q.level && (
                    <span className="me-2 rounded-full bg-white/10 px-2 py-0.5 text-xs text-neutral-300">
                      {LEVEL_NAMES[q.level]}
                    </span>
                  )}
                  {q.text}
                </p>
                {q.answer && q.answer !== q.text && (
                  <p className="mt-1 text-sm text-emerald-300">{q.answer}</p>
                )}
                {!!q.items?.length && (
                  <p className="mt-1 text-xs text-neutral-400">
                    {q.game === "top10" ? q.items.map((x, i) => `${i + 1}. ${x}`).join("  ·  ") : q.items.join(" ← ")}
                  </p>
                )}
                {q.media && (
                  <p className="mt-1 text-xs text-neutral-400">
                    {q.sub === "commentator" ? "🔊 مقطع صوت" : "🖼 صورة"}
                  </p>
                )}
                {q.notes && (
                  <p className="mt-1 text-xs text-neutral-500">
                    ملاحظة: {q.notes}
                  </p>
                )}
              </div>
              <Btn title="تعديل" onClick={() => edit(q)}>
                <Pencil className="size-4" />
              </Btn>
              <ConfirmBtn
                ask="حذف هذا السؤال؟"
                title="حذف"
                onConfirm={async () =>
                  report(await call("content:delete", q.id))
                }
              >
                <Trash2 className="size-4" />
              </ConfirmBtn>
            </li>
          ))}
          {list.length === 0 && (
            <li className="py-6 text-center text-neutral-500">
              لا توجد أسئلة لهذه اللعبة بعد.
            </li>
          )}
        </ul>
      </Card>
      {toast}
    </div>
  );
}

/** Search TheSportsDB for a club badge and pick one. */
function LogoFinder({
  initial,
  busy,
  onPick,
}: {
  initial: string;
  busy: boolean;
  onPick: (h: LogoHit) => void;
}) {
  const [q, setQ] = useState(initial);
  const [hits, setHits] = useState<LogoHit[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  async function find(e?: React.FormEvent) {
    e?.preventDefault();
    if (!q.trim()) return;
    setLoading(true);
    setError(null);
    const res = await searchLogos(q);
    setLoading(false);
    if (!res.ok) return setError(res.error);
    setHits(res.hits);
  }
  return (
    <div className="ms-7 rounded-xl border border-[#2f6bff]/30 bg-[#0a1840] p-3">
      <form className="flex gap-2" onSubmit={find}>
        <input
          className={field}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="اسم النادي (عربي أو إنجليزي)"
          autoFocus
        />
        <Btn type="submit" tone="primary" disabled={loading || !q.trim()}>
          {loading ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Search className="size-4" />
          )}{" "}
          دوّر
        </Btn>
      </form>
      {error && <p className="mt-2 text-sm text-rose-300">{error}</p>}
      {hits && !hits.length && (
        <p className="mt-2 text-sm text-amber-300">
          ما لقيت شي. جرّب الاسم بالإنجليزي، أو ارفع الشعار بنفسك من المربع.
        </p>
      )}
      {hits && hits.length > 0 && (
        <div className="mt-3 grid grid-cols-4 gap-2">
          {hits.map((h) => (
            <button
              key={h.badge}
              type="button"
              disabled={busy}
              onClick={() => onPick(h)}
              className="flex flex-col items-center gap-1 rounded-lg border border-white/10 bg-white/5 p-2 text-center hover:border-[#2f6bff] hover:bg-[#2f6bff]/15 disabled:opacity-50"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`${h.badge}/small`}
                alt=""
                className="size-14 object-contain"
                referrerPolicy="no-referrer"
              />
              <span className="text-xs leading-tight font-bold text-white">
                {h.name}
              </span>
              <span className="text-[10px] text-neutral-400">{h.country}</span>
            </button>
          ))}
        </div>
      )}
      <p className="mt-2 text-[10px] text-neutral-500">
        الشعارات من TheSportsDB (مجاني). الشعار اللي تختاره ينحفظ عندنا.
      </p>
    </div>
  );
}

function Labeled({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-xs text-neutral-400">{label}</span>
      {children}
    </label>
  );
}
