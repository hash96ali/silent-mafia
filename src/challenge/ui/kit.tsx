"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";
import { useState } from "react";
import { remaining } from "../shared/timer";
import type { Team, Timer } from "../shared/types";

type Tone = "primary" | "ghost" | "good" | "bad" | "team0" | "team1";

const TONES: Record<Tone, string> = {
  // Each game sets --acc-1/--acc-2/--acc-ink/--acc-glow for its own colours; gold when none is set.
  primary:
    "bg-gradient-to-b from-[var(--acc-1,#fcd34d)] to-[var(--acc-2,#f59e0b)] text-[var(--acc-ink,#000)] font-bold shadow-[0_0_20px_var(--acc-glow,rgb(251_191_36/0.35))]",
  ghost: "border border-white/10 bg-white/[0.04] text-neutral-100 hover:bg-white/[0.08]",
  good: "bg-gradient-to-b from-emerald-400 to-emerald-600 text-black font-bold",
  bad: "bg-gradient-to-b from-rose-500 to-rose-700 text-white font-bold",
  team0: "bg-sky-400 text-black font-bold",
  team1: "bg-orange-400 text-black font-bold",
};

export function Btn({ tone = "ghost", className = "", ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: Tone }) {
  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm transition active:scale-[0.97] disabled:pointer-events-none disabled:opacity-35 ${TONES[tone]} ${className}`}
      {...p}
    />
  );
}

export function Card({ title, aside, children, className = "" }: { title?: ReactNode; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-[var(--card-radius,1rem)] border border-[var(--card-border,rgb(255_255_255/0.1))] bg-[var(--card-bg,rgb(255_255_255/0.03))] p-4 ${className}`}>
      {(title || aside) && (
        <header className="mb-3 flex items-center justify-between gap-3">
          {title && <h2 className="font-bold text-white">{title}</h2>}
          {aside}
        </header>
      )}
      {children}
    </section>
  );
}

export const field =
  "w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2.5 text-white placeholder:text-neutral-600 focus:border-[var(--acc-2,#fbbf24)] focus:outline-none";

/** Asks first, then runs `onConfirm`. */
export function ConfirmBtn({ ask, onConfirm, children, ...p }: Parameters<typeof Btn>[0] & { ask: string; onConfirm: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Btn {...p} onClick={() => setOpen(true)}>
        {children}
      </Btn>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={() => setOpen(false)}>
          <div className="w-full max-w-sm rounded-2xl border border-white/10 bg-neutral-900 p-5" onClick={(e) => e.stopPropagation()}>
            <p className="mb-4 font-bold text-white">{ask}</p>
            <div className="flex gap-2">
              <Btn
                tone="bad"
                className="flex-1"
                onClick={() => {
                  setOpen(false);
                  onConfirm();
                }}
              >
                نعم
              </Btn>
              <Btn className="flex-1" onClick={() => setOpen(false)}>
                إلغاء
              </Btn>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export const secondsLeft = (t: Timer, now: number) => Math.ceil(remaining(t, now) / 1000);

export function fmtTime(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? `${m}:${String(s).padStart(2, "0")}` : String(s);
}

export function TeamDot({ team }: { team: Team }) {
  return <span className="inline-block size-3 shrink-0 rounded-full" style={{ background: team.color, boxShadow: `0 0 10px ${team.color}` }} />;
}

/** Shows the latest error from a host action for a few seconds. */
export function useErrors() {
  const [error, setError] = useState<string | null>(null);
  const report = (res: { ok: boolean; error?: string }) => {
    if (res.ok) return;
    setError(res.error ?? "حدث خطأ.");
    setTimeout(() => setError(null), 3500);
  };
  const toast = error ? (
    <div className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-xl bg-rose-600 px-4 py-2.5 font-bold text-white shadow-lg">{error}</div>
  ) : null;
  return { report, toast };
}
