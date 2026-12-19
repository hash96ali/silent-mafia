"use client";

import { Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import type { GameId, HostView, Question, QuestionDraft } from "../../shared/types";
import { GAME_NAMES } from "../../shared/types";
import { call } from "../client";
import { Btn, Card, ConfirmBtn, field, useErrors } from "../kit";

const GAMES = Object.keys(GAME_NAMES) as GameId[];
const empty = (game: GameId): QuestionDraft => ({ game, sub: null, text: "", answer: "", hint: "", notes: "" });

/** The question bank: questions belong to one game and never mix. */
export function ContentPanel({ view }: { view: HostView }) {
  const [game, setGame] = useState<GameId>("sinJeem");
  const [draft, setDraft] = useState<QuestionDraft>(empty("sinJeem"));
  const { report, toast } = useErrors();
  const list = view.content.filter((q) => q.game === game);

  async function save() {
    const res = await call<{ id: string }>("content:save", { ...draft, game });
    report(res);
    if (res.ok) setDraft(empty(game));
  }

  const edit = (q: Question) => setDraft({ id: q.id, game: q.game, sub: q.sub, text: q.text, answer: q.answer, hint: q.hint, notes: q.notes });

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
                setDraft(empty(g));
              }}
            >
              {GAMES.map((g) => (
                <option key={g} value={g}>
                  {GAME_NAMES[g]}
                </option>
              ))}
            </select>
          </Labeled>
          <Labeled label="السؤال">
            <textarea className={`${field} min-h-24`} value={draft.text} onChange={(e) => setDraft({ ...draft, text: e.target.value })} />
          </Labeled>
          <Labeled label="الإجابة الصحيحة">
            <input className={field} value={draft.answer} onChange={(e) => setDraft({ ...draft, answer: e.target.value })} />
          </Labeled>
          <Labeled label="تلميح (اختياري)">
            <input className={field} value={draft.hint} onChange={(e) => setDraft({ ...draft, hint: e.target.value })} />
          </Labeled>
          <Labeled label="ملاحظة للمقدّم فقط (اختياري)">
            <input className={field} value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} />
          </Labeled>
          <div className="flex gap-2">
            <Btn tone="primary" className="flex-1" onClick={save} disabled={!draft.text.trim()}>
              {draft.id ? "احفظ التعديل" : "أضف السؤال"}
            </Btn>
            {draft.id && <Btn onClick={() => setDraft(empty(game))}>إلغاء</Btn>}
          </div>
        </div>
      </Card>

      <Card title={`أسئلة ${GAME_NAMES[game]}`} aside={<span className="text-sm text-neutral-400">{list.length} سؤال</span>}>
        <ul className="flex flex-col gap-2">
          {list.map((q) => (
            <li key={q.id} className="flex items-start gap-3 rounded-xl border border-white/5 bg-black/20 p-3">
              <div className="min-w-0 flex-1">
                <p className="font-bold text-white">{q.text}</p>
                <p className="mt-1 text-sm text-emerald-300">{q.answer || "—"}</p>
                {q.notes && <p className="mt-1 text-xs text-neutral-500">ملاحظة: {q.notes}</p>}
              </div>
              <Btn title="تعديل" onClick={() => edit(q)}>
                <Pencil className="size-4" />
              </Btn>
              <ConfirmBtn ask="حذف هذا السؤال؟" title="حذف" onConfirm={async () => report(await call("content:delete", q.id))}>
                <Trash2 className="size-4" />
              </ConfirmBtn>
            </li>
          ))}
          {list.length === 0 && <li className="py-6 text-center text-neutral-500">لا توجد أسئلة لهذه اللعبة بعد.</li>}
        </ul>
      </Card>
      {toast}
    </div>
  );
}

function Labeled({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-xs text-neutral-400">{label}</span>
      {children}
    </label>
  );
}
