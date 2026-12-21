"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { BuzzRoster, BuzzView, TeamIndex } from "../../shared/types";
import { remaining } from "../../shared/timer";
import { call, clearBuzzPlayer, loadBuzzPlayer, saveBuzzPlayer, useBuzz, useNow } from "../client";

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
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-6 p-6" style={{ background: "#0a0907" }}>
      <h1 className="pt-8 text-center text-3xl font-black text-white">من أنت؟</h1>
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
                    className="rounded-full border-2 bg-white/[0.02] py-4 text-lg font-bold text-white transition-transform active:scale-95"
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

const GREEN = "#4ade80";
const MUTED = "#4a4238";
const BG = "#0a0907";

function Buzzer({ code, playerId, onSwitch }: { code: string; playerId: string; onSwitch: () => void }) {
  const { view, conn } = useBuzz(code, playerId);
  const [pressing, setPressing] = useState(false);
  const last = useRef<BuzzView["state"] | null>(null);
  // Server clock offset, measured once per update from the server (not on every re-render, which would freeze the clock).
  const serverNow = view?.serverNow;
  const offset = useMemo(() => (serverNow === undefined ? 0 : serverNow - Date.now()), [serverNow]);
  const timer = view?.state === "mine" ? (view.timer ?? null) : null;
  const now = useNow(!!timer && timer.startedAt !== null, offset);

  // Buzz the phone when it's your turn.
  useEffect(() => {
    if (view?.state === "mine" && last.current !== "mine") navigator.vibrate?.([200, 80, 200]);
    if (view?.state === "open" && last.current !== "open") navigator.vibrate?.(60);
    last.current = view?.state ?? null;
  }, [view?.state]);

  useEffect(() => {
    if (conn === "gone") onSwitch();
  }, [conn, onSwitch]);

  if (!view) return <main className="flex min-h-dvh items-center justify-center text-neutral-400" style={{ background: BG }}>جارٍ الاتصال…</main>;

  const team = view.team.color;
  const open = view.state === "open";
  const mine = view.state === "mine";
  const press = async () => {
    if (!open || pressing) return;
    setPressing(true);
    await call("buzz:press");
    setPressing(false);
  };

  const left = timer ? remaining(timer, now) : null;
  const secs = left === null ? null : Math.ceil(left / 1000);
  const frac = timer && left !== null ? left / timer.durationMs : 1;
  const ring = open ? team : mine ? GREEN : MUTED;
  const word = open ? "اضغط" : mine ? "دورك" : view.state === "locked" ? "مقفل" : "انتظر";
  const sub = open
    ? "الأسرع يجاوب"
    : mine
      ? "جاوب الحين"
      : view.state === "other" && view.responder
        ? `يجاوب الحين: ${view.responder}`
        : view.state === "locked"
          ? (view.note ?? "فريقك جاوب")
          : (view.note ?? (view.gameName ? "السؤال جاي" : "لا توجد لعبة على الشاشة"));
  const R = 46;
  const C = 2 * Math.PI * R;

  return (
    <main
      className="flex min-h-dvh flex-col items-center justify-between p-6 text-center select-none"
      style={{ background: `radial-gradient(70% 45% at 50% 52%, ${open || mine ? ring + "22" : "#1a160f"}, ${BG} 75%)` }}
    >
      <header className="w-full pt-2">
        <p className="text-3xl leading-tight font-black text-white">{view.me.name}</p>
        <p className="text-lg font-bold" style={{ color: team }}>
          {view.team.name}
        </p>
        {view.gameName && <p className="mt-1 text-xs text-neutral-500">{view.gameName}</p>}
      </header>

      <div className="flex flex-col items-center gap-6">
        <button
          type="button"
          onPointerDown={press}
          disabled={!open}
          aria-label="زر الإجابة"
          className={`relative flex aspect-square w-[76vw] max-w-sm items-center justify-center rounded-full transition-transform duration-150 active:scale-95 ${open ? "tv-pulse" : ""}`}
        >
          <svg viewBox="0 0 100 100" className="absolute inset-0 size-full -rotate-90" aria-hidden>
            <circle cx="50" cy="50" r={R} fill={open || mine ? `${ring}14` : "transparent"} stroke={mine && timer ? `${GREEN}33` : ring} strokeWidth="2.6" style={open || mine ? { filter: `drop-shadow(0 0 4px ${ring})` } : undefined} />
            {mine && timer && (
              <circle cx="50" cy="50" r={R} fill="none" stroke={GREEN} strokeWidth="2.6" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - frac)} style={{ transition: "stroke-dashoffset 0.25s linear", filter: `drop-shadow(0 0 4px ${GREEN})` }} />
            )}
          </svg>
          <span className="relative text-6xl font-black" style={open || mine ? { color: "#fff", textShadow: `0 0 24px ${ring}` } : { color: "#8c8072" }}>
            {word}
          </span>
        </button>
        <p className="min-h-8 text-xl font-black" style={{ color: open || mine ? ring : "#8c8072" }}>
          {sub}
          {secs !== null && (
            <>
              {" · "}
              <bdi className="tabular-nums">{secs}</bdi>
            </>
          )}
        </p>
      </div>

      <footer className="w-full">
        <p className="mb-2 min-h-5 text-sm text-neutral-400">{conn !== "live" ? "إعادة الاتصال…" : ""}</p>
        <button type="button" onClick={onSwitch} className="text-sm text-neutral-500 underline">
          لست {view.me.name}؟ غيّر الاسم
        </button>
      </footer>
    </main>
  );
}
