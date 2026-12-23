"use client";

import { Gamepad2, Library, MonitorPlay, Plus, Smartphone, Users, Wifi, WifiOff } from "lucide-react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { ICONS, THEMES } from "@/components/menu/Menu";
import { GAMES } from "@/shared/games";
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
  { id: "sinJeem", built: false, blurb: "أسئلة عامة وأزرار سرعة" },
  { id: "top10", built: true, blurb: "عشر إجابات مرتبة" },
  { id: "possession", built: true, blurb: "٣ لاعبين لكل فريق وأعلام على الأبراج" },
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
    const open_ = (id: string | null) => !!id && id in view.games && !!GAME_LIST.find((g) => g.id === id)?.built;
    const pick = open_(asked) ? (asked as BuiltGameId) : open_(shown) ? shown : null;
    if (pick) {
      setOpen(pick);
      // Opening a game puts it on the TV too.
      if (pick !== shown) void act({ type: "display:show", game: pick });
    }
  }, [restored, view, shown, act]);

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
  // The TV follows the panel: opening a game shows it, going back shows the game list.
  const openGame = (g: BuiltGameId | null) => {
    setOpen(g);
    if (g !== view.activeGame) void run({ type: "display:show", game: g });
  };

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
        {tab === "games" && open === "football" && <FootballHost view={view} run={run} offset={offset.current} onBack={() => openGame(null)} />}
        {tab === "games" && open === "letters" && <LettersHost view={view} run={run} offset={offset.current} onBack={() => openGame(null)} />}
        {tab === "games" && open === "sinJeem" && <SinJeemHost view={view} run={run} offset={offset.current} onBack={() => openGame(null)} />}
        {tab === "games" && open === "top10" && <Top10Host view={view} run={run} offset={offset.current} onBack={() => openGame(null)} />}
        {tab === "games" && open === "possession" && <PossessionHost view={view} run={run} offset={offset.current} onBack={() => openGame(null)} />}
        {tab === "games" && !open && (
          <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
            <section>
              <h2 className="mb-3 text-lg font-black text-white">اختر اللعبة</h2>
              <div className="grid grid-cols-2 gap-3 sm:gap-4">
                {GAME_LIST.map((g) => {
                  const entry = GAMES.find((x) => x.id === g.id);
                  if (!entry) return null;
                  const Icon = ICONS[entry.icon];
                  const glow = entry.glow;
                  const theme = THEMES.studio;
                  const state = g.built ? view.games[g.id as BuiltGameId] : null;
                  const status = !g.built ? "قريبًا" : state?.status === "setup" ? "لم تبدأ" : state?.status === "finished" ? "انتهت" : state && "round" in state ? `الجولة ${state.round}` : state && "board" in state && state.status === "playing" ? `اللوحة ${state.board}` : state?.status === "paused" ? "متوقفة" : "جارية";
                  return (
                    <button
                      key={g.id}
                      type="button"
                      disabled={!g.built}
                      onClick={() => openGame(g.id as BuiltGameId)}
                      className="relative flex items-center gap-4 rounded-3xl px-4 py-5 text-start transition hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50"
                      style={g.built ? theme.card(glow) : theme.cardSoon}
                    >
                      <span className="absolute top-3 left-3 rounded-full px-2 py-0.5 text-[11px] font-bold" style={{ background: "rgb(255 255 255 / 0.1)", color: theme.muted }}>
                        {status}
                      </span>
                      <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl" style={theme.iconBox(glow)}>
                        <Icon className="size-8" />
                      </span>
                      <span className="flex min-w-0 flex-col">
                        <span className="text-xl leading-tight font-black text-white">{entry.name}</span>
                        <span className="text-xs font-bold" style={{ color: `rgb(${glow})` }}>
                          {entry.tagline}
                        </span>
                        <span className="mt-0.5 text-[11px]" style={{ color: theme.muted }}>
                          {entry.players}
                        </span>
                        {state && state.status !== "setup" && (
                          <span className="mt-1 text-sm font-black" dir="ltr">
                            <span style={{ color: view.teams[0].color }}>{state.scores[0]}</span>
                            <span className="text-neutral-500"> : </span>
                            <span style={{ color: view.teams[1].color }}>{state.scores[1]}</span>
                          </span>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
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
