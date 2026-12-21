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
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-6 p-6" style={{ background: BG }}>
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

/** The podium's look: a game-show stand with a big plunger button on top. */
const BG = "linear-gradient(180deg, #1b0b2e 0%, #0b0614 60%, #000 100%)";
const LIGHTS = 10;
/** The plunger's colour per state: red to press, green when it's your turn, grey otherwise. */
const PLUNGER = {
  open: { top: "#fecaca", mid: "#ef4444", low: "#991b1b", glow: "#ef4444" },
  mine: { top: "#bbf7d0", mid: "#22c55e", low: "#166534", glow: "#22c55e" },
  off: { top: "#71717a", mid: "#3f3f46", low: "#18181b", glow: "transparent" },
};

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
  const live = open || mine;
  const press = async () => {
    if (!open || pressing) return;
    setPressing(true);
    await call("buzz:press");
    setPressing(false);
  };

  const left = timer ? remaining(timer, now) : null;
  const secs = left === null ? null : Math.ceil(left / 1000);
  const frac = timer && left !== null ? left / timer.durationMs : 1;
  const lit = mine && timer ? Math.ceil(frac * LIGHTS) : live ? LIGHTS : 0;
  const plunger = open ? PLUNGER.open : mine ? PLUNGER.mine : PLUNGER.off;
  const accent = open ? "#fb923c" : mine ? "#4ade80" : "#6b5f7a";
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

  return (
    <main className="flex min-h-dvh flex-col items-center justify-between overflow-hidden p-6 text-center select-none" style={{ background: BG }}>
      <header className="w-full pt-2">
        <p className="text-3xl leading-tight font-black text-white">{view.me.name}</p>
        <p className="text-lg font-bold" style={{ color: team, textShadow: `0 0 12px ${team}88` }}>
          {view.team.name}
        </p>
        {view.gameName && <p className="mt-1 text-xs text-neutral-500">{view.gameName}</p>}
      </header>

      <button type="button" onPointerDown={press} disabled={!open} aria-label="زر الإجابة" className="bz-stand flex w-[80vw] max-w-sm flex-col items-center">
        {/* The plunger: sinks into the collar when pressed. */}
        <span
          className={`bz-plunger relative z-[2] block h-[32vw] max-h-[150px] w-[62vw] max-w-[290px] ${open ? "bz-ready" : ""}`}
          style={{
            borderRadius: "999px 999px 22px 22px",
            background: `radial-gradient(circle at 50% 25%, ${plunger.top}, ${plunger.mid} 42%, ${plunger.low} 92%)`,
            boxShadow: `inset 0 -14px 20px rgb(0 0 0 / 0.45), inset 0 10px 16px rgb(255 255 255 / ${live ? 0.4 : 0.12}), 0 0 ${live ? 56 : 0}px ${plunger.glow}`,
          }}
        >
          <span className="absolute inset-x-[22%] top-[9%] h-[26%] rounded-full" style={{ background: `linear-gradient(180deg, rgb(255 255 255 / ${live ? 0.65 : 0.18}), transparent)` }} />
        </span>
        <span className="z-[1] -mt-1.5 block h-6 w-[72vw] max-w-[330px] rounded-lg" style={{ background: "linear-gradient(180deg, #e5e7eb, #6b7280)", boxShadow: "0 6px 10px rgb(0 0 0 / 0.6)" }} />
        {/* The stand's front: lights, the word, and the countdown lights. */}
        <span
          className="mt-1 flex w-full flex-col items-center justify-center gap-3 rounded-[10px_10px_24px_24px] border-[3px] px-4 py-7"
          style={{ borderColor: accent, background: "linear-gradient(180deg, #2d1b4e, #140a24)", boxShadow: live ? `0 0 34px ${accent}77, inset 0 0 30px ${accent}22` : "none" }}
        >
          <Lights lit={lit} blink={open} />
          <span className="text-6xl leading-none font-black" style={{ color: live ? "#fff" : "#8b7f99", textShadow: live ? `0 0 22px ${accent}` : "none" }}>
            {secs !== null ? <bdi className="tabular-nums">{secs}</bdi> : word}
          </span>
          <Lights lit={lit} blink={open} />
        </span>
      </button>

      <p className="min-h-8 text-xl font-black" style={{ color: live ? accent : "#8b7f99" }}>
        {sub}
      </p>

      <footer className="w-full">
        <p className="mb-2 min-h-5 text-sm text-neutral-400">{conn !== "live" ? "إعادة الاتصال…" : ""}</p>
        <button type="button" onClick={onSwitch} className="text-sm text-neutral-500 underline">
          لست {view.me.name}؟ غيّر الاسم
        </button>
      </footer>
    </main>
  );
}

/** A row of bulbs; while answering they go out one by one as the time runs down. */
function Lights({ lit, blink }: { lit: number; blink: boolean }) {
  return (
    <span className="flex gap-2" dir="ltr">
      {Array.from({ length: LIGHTS }, (_, i) => {
        const on = i < lit;
        return (
          <i
            key={i}
            className={`block size-3 rounded-full ${on && blink ? "bz-blink" : ""}`}
            style={{ background: on ? "#fde68a" : "#3b2f4d", boxShadow: on ? "0 0 10px #fbbf24" : "none", animationDelay: `${(i % 2) * 0.35}s` }}
          />
        );
      })}
    </span>
  );
}
