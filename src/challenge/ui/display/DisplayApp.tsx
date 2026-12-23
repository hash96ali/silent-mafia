"use client";

import { Check, Lock, WifiOff } from "lucide-react";
import { ICONS, THEMES } from "@/components/menu/Menu";
import { GAMES } from "@/shared/games";

import {
  GAME_NAMES,
  type BuiltGameId,
  type PublicView,
} from "../../shared/types";
import { useDisplay } from "../client";
import { FullscreenButton } from "./FullscreenButton";
import { FootballDisplay } from "../games/FootballDisplay";
import { LettersDisplay } from "../games/LettersDisplay";
import { PossessionDisplay } from "../games/PossessionDisplay";
import { SinJeemDisplay } from "../games/SinJeemDisplay";
import { Top10Display } from "../games/Top10Display";

/** The TV. Read-only: it only receives the public view. */
export function DisplayApp({ code }: { code: string }) {
  const { view, conn, offset } = useDisplay(code);

  if (conn === "gone")
    return (
      <main className="tv-bg flex min-h-dvh flex-col items-center justify-center gap-4 text-center">
        <p className="text-[3vw] font-black text-white">
          لا توجد جلسة بالرمز {code}
        </p>
        <a href="/display" className="text-[1.6vw] text-amber-300 underline">
          أدخل رمزًا آخر
        </a>
      </main>
    );

  return (
    <main className="tv-bg relative h-dvh w-full overflow-hidden text-white select-none">
      {!view ? (
        <div className="flex h-full items-center justify-center text-[2vw] text-neutral-400">
          جارٍ الاتصال…
        </div>
      ) : view.game?.id === "sinJeem" ? (
        <SinJeemDisplay
          view={view}
          state={view.game.state}
          offset={offset.current}
        />
      ) : view.game?.id === "letters" ? (
        <LettersDisplay
          view={view}
          state={view.game.state}
          offset={offset.current}
        />
      ) : view.game?.id === "top10" ? (
        <Top10Display
          view={view}
          state={view.game.state}
          offset={offset.current}
        />
      ) : view.game?.id === "possession" ? (
        <PossessionDisplay
          view={view}
          state={view.game.state}
          offset={offset.current}
        />
      ) : view.game?.id === "football" ? (
        <FootballDisplay
          view={view}
          state={view.game.state}
          offset={offset.current}
        />
      ) : (
        <Waiting view={view} />
      )}
      <FullscreenButton />
      {conn === "offline" && (
        <div className="absolute top-4 left-4 flex items-center gap-2 rounded-full bg-rose-600/90 px-4 py-2 text-lg font-bold">
          <WifiOff className="size-5" /> إعادة الاتصال…
        </div>
      )}
    </main>
  );
}

function Waiting({ view }: { view: PublicView }) {
  const games = GAMES.filter((g) => g.id in GAME_NAMES);
  const theme = THEMES.studio;
  return (
    <div
      className="flex h-full flex-col items-center justify-between px-[5vw] py-[5vh] text-center"
      style={{ background: theme.background }}
    >
      <header className="flex flex-col items-center gap-[1.6vh]">
        <h1
          className="tv-rise text-[4.6vw] leading-tight font-black"
          style={theme.title}
        >
          التحدي Arena
        </h1>
        <div
          className="tv-rise flex items-center gap-[3vw] text-[2.6vw] font-black"
          style={{ animationDelay: "0.1s" }}
        >
          <span
            style={{
              color: view.teams[0].color,
              textShadow: `0 0 30px ${view.teams[0].color}`,
            }}
          >
            {view.teams[0].name}
          </span>
          <span className="text-[1.6vw] text-neutral-500">ضد</span>
          <span
            style={{
              color: view.teams[1].color,
              textShadow: `0 0 30px ${view.teams[1].color}`,
            }}
          >
            {view.teams[1].name}
          </span>
        </div>
      </header>

      <ul className="flex w-full flex-wrap justify-center gap-[1.8vw]">
        {games.map((g, i) => {
          const Icon = ICONS[g.icon];
          const status = view.statuses?.[g.id as BuiltGameId];
          const done = status === "finished";
          const live = status === "playing" || status === "paused";
          const soon = g.href === null;
          return (
            <li
              key={g.id}
              className="tv-rise relative flex w-[28vw] items-center gap-[1.6vw] rounded-[2vw] px-[2vw] py-[3vh] text-start"
              style={{
                animationDelay: `${0.15 + i * 0.07}s`,
                ...(done || soon ? theme.cardSoon : theme.card(g.glow)),
                ...(soon ? { opacity: 0.55 } : {}),
              }}
            >
              {soon && (
                <span
                  className="absolute top-[1.2vw] left-[1.2vw] flex items-center gap-[0.4vw] rounded-full px-[0.8vw] py-[0.2vw] text-[1vw] font-bold"
                  style={{ background: "rgb(255 255 255 / 0.12)", color: theme.muted }}
                >
                  <Lock className="size-[1.1vw]" />
                  قريبًا
                </span>
              )}
              {!soon && (done || live) && (
                <span
                  className="absolute top-[1.2vw] left-[1.2vw] flex items-center gap-[0.4vw] rounded-full px-[0.8vw] py-[0.2vw] text-[1vw] font-bold"
                  style={{
                    background: "rgb(255 255 255 / 0.12)",
                    color: done ? theme.muted : "#fff",
                  }}
                >
                  {done ? <Check className="size-[1.1vw]" /> : null}
                  {done ? "انلعبت" : "جارية"}
                </span>
              )}
              <span
                className="flex size-[6vw] shrink-0 items-center justify-center rounded-[1.4vw]"
                style={soon ? { background: "rgb(255 255 255 / 0.06)", color: theme.muted } : theme.iconBox(g.glow)}
              >
                <Icon className="size-[3.4vw]" />
              </span>
              <span className="flex min-w-0 flex-col">
                <span className={`text-[2.4vw] leading-tight font-black ${soon ? "text-white/50" : "text-white"}`}>
                  {g.name}
                </span>
                {g.tvCaption && (
                  <span
                    className="text-[1.2vw] font-bold"
                    style={{ color: `rgb(${g.glow})` }}
                  >
                    {g.tvCaption}
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ul>

      <p
        className="tv-pulse text-[1.8vw] font-bold"
        style={{ color: theme.subtitle }}
      >
        اختاروا اللعبة اللي تبونها
      </p>
    </div>
  );
}
