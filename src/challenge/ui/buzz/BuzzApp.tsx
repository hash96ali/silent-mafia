"use client";

import { useEffect, useRef, useState } from "react";
import type { BuzzRoster, BuzzView, TeamIndex } from "../../shared/types";
import { call, clearBuzzPlayer, loadBuzzPlayer, saveBuzzPlayer, useBuzz } from "../client";

/** A player's phone: pick your name once, then one big answer button. */
export function BuzzApp({ code }: { code: string }) {
  const [playerId, setPlayerId] = useState<string | null | undefined>(undefined);
  useEffect(() => setPlayerId(loadBuzzPlayer(code)), [code]);

  if (playerId === undefined) return null;
  if (!playerId)
    return (
      <PickName
        code={code}
        onPick={(id) => {
          saveBuzzPlayer(code, id);
          setPlayerId(id);
        }}
      />
    );
  return (
    <Buzzer
      code={code}
      playerId={playerId}
      onSwitch={() => {
        clearBuzzPlayer(code);
        setPlayerId(null);
      }}
    />
  );
}

function PickName({ code, onPick }: { code: string; onPick: (id: string) => void }) {
  const [roster, setRoster] = useState<BuzzRoster | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    void call<BuzzRoster>("buzz:roster", { code }).then((r) => (r.ok ? setRoster(r.data) : setError(r.error)));
  }, [code]);

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-5 bg-[#07070c] p-5">
      <h1 className="pt-6 text-center text-2xl font-black text-white">من أنت؟</h1>
      {error && <p className="text-center text-rose-400">{error}</p>}
      {!roster && !error && <p className="text-center text-neutral-500">جارٍ التحميل…</p>}
      {roster &&
        ([0, 1] as TeamIndex[]).map((t) => (
          <section key={t}>
            <h2 className="mb-2 font-bold" style={{ color: roster.teams[t].color }}>
              {roster.teams[t].name}
            </h2>
            <div className="grid grid-cols-2 gap-2">
              {roster.players
                .filter((p) => p.team === t)
                .map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onPick(p.id)}
                    className="rounded-xl border-2 bg-white/[0.03] py-4 text-lg font-bold text-white active:scale-95"
                    style={{ borderColor: `${roster.teams[t].color}66` }}
                  >
                    {p.name}
                  </button>
                ))}
            </div>
          </section>
        ))}
      {roster && roster.players.length === 0 && <p className="text-center text-neutral-400">المقدّم لم يضف اللاعبين بعد. حدّث الصفحة بعد قليل.</p>}
    </main>
  );
}

const LABELS: Record<BuzzView["state"], string> = {
  idle: "انتظر السؤال",
  open: "اضغط!",
  mine: "دورك! جاوب",
  other: "سبقك",
  locked: "فريقك جاوب",
};

function Buzzer({ code, playerId, onSwitch }: { code: string; playerId: string; onSwitch: () => void }) {
  const { view, conn } = useBuzz(code, playerId);
  const [pressing, setPressing] = useState(false);
  const last = useRef<BuzzView["state"] | null>(null);

  // Buzz the phone when it's your turn.
  useEffect(() => {
    if (view?.state === "mine" && last.current !== "mine") navigator.vibrate?.([200, 80, 200]);
    if (view?.state === "open" && last.current !== "open") navigator.vibrate?.(60);
    last.current = view?.state ?? null;
  }, [view?.state]);

  useEffect(() => {
    if (conn === "gone") onSwitch();
  }, [conn, onSwitch]);

  if (!view) return <main className="flex min-h-dvh items-center justify-center bg-[#07070c] text-neutral-400">جارٍ الاتصال…</main>;

  const color = view.team.color;
  const open = view.state === "open";
  const press = async () => {
    if (!open || pressing) return;
    setPressing(true);
    await call("buzz:press");
    setPressing(false);
  };

  return (
    <main className="flex min-h-dvh flex-col items-center justify-between bg-[#07070c] p-5 text-center select-none" style={{ background: `radial-gradient(80% 50% at 50% 100%, ${color}33, #07070c)` }}>
      <header className="w-full">
        <p className="text-2xl font-black text-white">{view.me.name}</p>
        <p className="font-bold" style={{ color }}>
          {view.team.name}
        </p>
        <p className="mt-1 text-xs text-neutral-500">{view.gameName ?? "لا توجد لعبة على الشاشة"}</p>
      </header>

      <button
        type="button"
        onPointerDown={press}
        disabled={!open}
        aria-label="زر الإجابة"
        className={`flex aspect-square w-[78vw] max-w-sm items-center justify-center rounded-full border-8 text-4xl font-black transition active:scale-95 ${open ? "tv-pulse text-black" : "text-white/80"}`}
        style={{
          background: open ? color : view.state === "mine" ? "#10b981" : "#1c1c24",
          borderColor: open ? "#ffffff88" : view.state === "mine" ? "#6ee7b7" : "#2a2a33",
          boxShadow: open ? `0 0 80px ${color}` : view.state === "mine" ? "0 0 80px #10b981" : "none",
        }}
      >
        {LABELS[view.state]}
      </button>

      <footer className="w-full">
        <p className="mb-3 min-h-6 text-neutral-300">{view.state === "other" && view.responder ? `يجيب الآن: ${view.responder}` : conn !== "live" ? "إعادة الاتصال…" : ""}</p>
        <button type="button" onClick={onSwitch} className="text-sm text-neutral-500 underline">
          لست {view.me.name}؟ غيّر الاسم
        </button>
      </footer>
    </main>
  );
}
