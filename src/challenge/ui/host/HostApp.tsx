"use client";

import { Gamepad2, Library, MonitorPlay, Plus, Smartphone, Users, Wifi, WifiOff } from "lucide-react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useState } from "react";
import type { BuiltGameId, GameId } from "../../shared/types";
import { GAME_NAMES } from "../../shared/types";
import { call, clearHost, loadHost, saveHost, useHost, type HostCreds } from "../client";
import { Btn, Card, ConfirmBtn, field, useErrors } from "../kit";
import { FootballHost } from "../games/FootballHost";
import { FOOTBALL_LOOK } from "../games/footballTheme";
import { LettersHost } from "../games/LettersHost";
import { SinJeemHost } from "../games/SinJeemHost";
import { PossessionHost } from "../games/PossessionHost";
import { Top10Host } from "../games/Top10Host";
import { ContentPanel } from "./ContentPanel";
import { TeamsPanel } from "./TeamsPanel";

type Tab = "games" | "teams" | "content";

const GAME_LIST: { id: GameId; built: boolean; blurb: string }[] = [
  { id: "football", built: true, blurb: "٨ فئات، لاعبان لكل فريق" },
  { id: "letters", built: true, blurb: "لوحة الحروف والمسار" },
  { id: "sinJeem", built: true, blurb: "أسئلة عامة وأزرار سرعة" },
  { id: "top10", built: true, blurb: "عشر إجابات مرتبة" },
  { id: "possession", built: true, blurb: "٣ لاعبين لكل فريق والعلامات الخضراء" },
];

export function HostApp() {
  const [creds, setCreds] = useState<HostCreds | null | undefined>(undefined);
  const [creating, setCreating] = useState(false);
  const [needsPassword, setNeedsPassword] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setCreds(loadHost());
    void call<{ passwordRequired: boolean }>("host:info").then((r) => r.ok && setNeedsPassword(r.data.passwordRequired));
  }, []);

  async function create(e?: React.FormEvent) {
    e?.preventDefault();
    setCreating(true);
    setError(null);
    const res = await call<HostCreds>("host:create", { password });
    setCreating(false);
    if (!res.ok) return setError(res.error);
    saveHost(res.data);
    setCreds(res.data);
  }

  if (creds === undefined) return null;
  if (!creds)
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-[#07070c] p-6 text-center">
        <h1 className="text-4xl font-black text-white">لوحة المقدّم</h1>
        <p className="text-neutral-400">ابدأ جلسة جديدة في التحدي Arena.</p>
        <form onSubmit={create} className="flex w-full max-w-xs flex-col gap-3">
          {needsPassword && (
            <input
              type="password"
              autoComplete="current-password"
              placeholder="كلمة سر المقدّم"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={`${field} text-center`}
            />
          )}
          <Btn type="submit" tone="primary" className="px-8 py-4 text-lg" disabled={creating || (needsPassword && !password)}>
            <Plus className="size-5" /> جلسة جديدة
          </Btn>
          {error && <p className="text-sm text-rose-400">{error}</p>}
        </form>
        <Link href="/" className="text-sm text-neutral-500 hover:underline">
          → كل الألعاب
        </Link>
      </main>
    );
  return (
    <HostSession
      creds={creds}
      onLeave={() => {
        clearHost();
        setCreds(null);
      }}
    />
  );
}

function HostSession({ creds, onLeave }: { creds: HostCreds; onLeave: () => void }) {
  const { view, conn, offset, act } = useHost(creds);
  const [tab, setTab] = useState<Tab>("games");
  const [open, setOpen] = useState<BuiltGameId | null>(null);
  const [origin, setOrigin] = useState("");
  const { report, toast } = useErrors();
  useEffect(() => setOrigin(window.location.origin), []);
  // Open the game picked on the home page (?game=), or after a refresh the one on the TV.
  const shown = view?.activeGame ?? null;
  const [restored, setRestored] = useState(false);
  useEffect(() => {
    if (restored || !view) return;
    setRestored(true);
    const asked = new URLSearchParams(window.location.search).get("game");
    const pick = asked && asked in view.games ? (asked as BuiltGameId) : shown;
    if (pick) setOpen(pick);
  }, [restored, view, shown]);

  if (conn === "gone")
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-[#07070c] p-6 text-center">
        <p className="text-lg font-bold text-white">هذه الجلسة لم تعد موجودة.</p>
        <Btn tone="primary" onClick={onLeave}>
          ابدأ جلسة جديدة
        </Btn>
      </main>
    );
  if (!view) return <main className="flex min-h-dvh items-center justify-center bg-[#07070c] text-neutral-400">جارٍ الاتصال…</main>;

  const displayUrl = `${origin}/display/${view.code}`;
  const buzzUrl = `${origin}/buzz/${view.code}`;
  const run = async (a: Parameters<typeof act>[0]) => report(await act(a));

  // An open game brings its own colours to the whole panel.
  const themed = tab === "games" && open === "football";
  return (
    <main className="min-h-dvh bg-[#07070c] text-neutral-100" style={themed ? { ...FOOTBALL_LOOK.vars, background: FOOTBALL_LOOK.pageBg } : undefined}>
      <header className="sticky top-0 z-30 border-b border-white/10 bg-black/40 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-3">
          <h1 className="text-lg font-black text-white">لوحة المقدّم</h1>
          <span className="rounded-lg bg-white/5 px-3 py-1 font-mono text-lg font-bold tracking-[0.3em] text-[var(--acc-1,#fcd34d)]" dir="ltr">
            {view.code}
          </span>
          <span className={`flex items-center gap-1 text-xs ${conn === "live" ? "text-emerald-400" : "text-rose-400"}`}>
            {conn === "live" ? <Wifi className="size-4" /> : <WifiOff className="size-4" />}
            {conn === "live" ? "متصل" : "غير متصل…"}
          </span>
          <span className="flex items-center gap-1 text-xs text-neutral-400">
            <MonitorPlay className="size-4" /> على الشاشة: {view.activeGame ? GAME_NAMES[view.activeGame] : "شاشة الانتظار"}
          </span>
          <nav className="ms-auto flex gap-1">
            {(
              [
                ["games", "الألعاب", Gamepad2],
                ["teams", "الفرق", Users],
                ["content", "بنك الأسئلة", Library],
              ] as const
            ).map(([id, label, Icon]) => (
              <Btn key={id} tone={tab === id ? "primary" : "ghost"} onClick={() => setTab(id)}>
                <Icon className="size-4" /> {label}
              </Btn>
            ))}
          </nav>
        </div>
      </header>

      <div className="mx-auto max-w-6xl p-4">
        {tab === "teams" && <TeamsPanel view={view} run={run} />}
        {tab === "content" && <ContentPanel view={view} />}
        {tab === "games" && open === "football" && <FootballHost view={view} run={run} offset={offset.current} onBack={() => setOpen(null)} />}
        {tab === "games" && open === "letters" && <LettersHost view={view} run={run} offset={offset.current} onBack={() => setOpen(null)} />}
        {tab === "games" && open === "sinJeem" && <SinJeemHost view={view} run={run} offset={offset.current} onBack={() => setOpen(null)} />}
        {tab === "games" && open === "top10" && <Top10Host view={view} run={run} offset={offset.current} onBack={() => setOpen(null)} />}
        {tab === "games" && open === "possession" && <PossessionHost view={view} run={run} offset={offset.current} onBack={() => setOpen(null)} />}
        {tab === "games" && !open && (
          <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
            <Card title="اختر اللعبة">
              <div className="grid gap-3 sm:grid-cols-2">
                {GAME_LIST.map((g) => {
                  const state = g.built ? view.games[g.id as BuiltGameId] : null;
                  return (
                    <button
                      key={g.id}
                      type="button"
                      disabled={!g.built}
                      onClick={() => setOpen(g.id as BuiltGameId)}
                      className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-start transition hover:border-amber-400/50 disabled:opacity-40"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-lg font-black text-white">{GAME_NAMES[g.id]}</span>
                        <span className="text-xs text-neutral-400">
                          {!g.built ? "قريبًا" : state?.status === "setup" ? "لم تبدأ" : state?.status === "finished" ? "انتهت" : state && "round" in state ? `الجولة ${state.round}` : state && "board" in state && state.status === "playing" ? `اللوحة ${state.board}` : state?.status === "paused" ? "متوقفة" : "جارية"}
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-neutral-400">{g.blurb}</p>
                      {state && state.status !== "setup" && (
                        <p className="mt-2 text-sm font-bold" dir="ltr">
                          <span style={{ color: view.teams[0].color }}>{state.scores[0]}</span>
                          <span className="text-neutral-500"> : </span>
                          <span style={{ color: view.teams[1].color }}>{state.scores[1]}</span>
                        </p>
                      )}
                    </button>
                  );
                })}
              </div>
            </Card>
            <div className="flex flex-col gap-4">
              <Card title="شاشة العرض">
                <div className="flex items-center gap-3">
                  <div className="rounded-lg bg-white p-1.5">
                    <QRCodeSVG value={displayUrl} size={84} />
                  </div>
                  <div className="min-w-0 text-sm">
                    <p className="text-neutral-400">افتح على التلفزيون:</p>
                    <a href={displayUrl} target="_blank" rel="noreferrer" className="break-all text-amber-300 hover:underline" dir="ltr">
                      {displayUrl}
                    </a>
                  </div>
                </div>
                <Btn className="mt-3 w-full" disabled={!view.activeGame} onClick={() => run({ type: "display:show", game: null })}>
                  اعرض شاشة الانتظار
                </Btn>
              </Card>
              <Card title={<span className="flex items-center gap-2"><Smartphone className="size-4" /> أزرار اللاعبين</span>}>
                <div className="flex items-center gap-3">
                  <div className="rounded-lg bg-white p-1.5">
                    <QRCodeSVG value={buzzUrl} size={84} />
                  </div>
                  <p className="text-sm text-neutral-400">كل لاعب يمسح الرمز بجواله ويختار اسمه. يظهر الرمز أيضًا على شاشة العرض.</p>
                </div>
              </Card>
              <ConfirmBtn ask="بدء جلسة جديدة؟ الجلسة الحالية تبقى محفوظة لكن هذا الجهاز لن يعود إليها." onConfirm={onLeave}>
                جلسة جديدة
              </ConfirmBtn>
            </div>
          </div>
        )}
      </div>
      {toast}
    </main>
  );
}
