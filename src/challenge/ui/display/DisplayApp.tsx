"use client";

import { WifiOff } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useState } from "react";
import type { PublicView } from "../../shared/types";
import { useDisplay } from "../client";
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
        <p className="text-[3vw] font-black text-white">لا توجد جلسة بالرمز {code}</p>
        <a href="/display" className="text-[1.6vw] text-amber-300 underline">
          أدخل رمزًا آخر
        </a>
      </main>
    );

  return (
    <main className="tv-bg relative h-dvh w-full overflow-hidden text-white select-none">
      {!view ? (
        <div className="flex h-full items-center justify-center text-[2vw] text-neutral-400">جارٍ الاتصال…</div>
      ) : view.game?.id === "sinJeem" ? (
        <SinJeemDisplay view={view} state={view.game.state} offset={offset.current} />
      ) : view.game?.id === "letters" ? (
        <LettersDisplay view={view} state={view.game.state} offset={offset.current} />
      ) : view.game?.id === "top10" ? (
        <Top10Display view={view} state={view.game.state} offset={offset.current} />
      ) : view.game?.id === "possession" ? (
        <PossessionDisplay view={view} state={view.game.state} offset={offset.current} />
      ) : view.game?.id === "football" ? (
        <FootballDisplay view={view} state={view.game.state} offset={offset.current} />
      ) : (
        <Waiting view={view} />
      )}
      {conn === "offline" && (
        <div className="absolute top-4 left-4 flex items-center gap-2 rounded-full bg-rose-600/90 px-4 py-2 text-lg font-bold">
          <WifiOff className="size-5" /> إعادة الاتصال…
        </div>
      )}
    </main>
  );
}

function Waiting({ view }: { view: PublicView }) {
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  return (
    <div className="flex h-full flex-col items-center justify-center gap-[4vh] text-center">
      <h1 className="tv-rise text-[6vw] leading-tight font-black">التحدي Arena</h1>
      <div className="tv-rise flex items-center gap-[4vw] text-[3vw] font-black" style={{ animationDelay: "0.15s" }}>
        <span style={{ color: view.teams[0].color, textShadow: `0 0 30px ${view.teams[0].color}` }}>{view.teams[0].name}</span>
        <span className="text-[2vw] text-neutral-500">ضد</span>
        <span style={{ color: view.teams[1].color, textShadow: `0 0 30px ${view.teams[1].color}` }}>{view.teams[1].name}</span>
      </div>
      <p className="tv-pulse text-[1.8vw] text-neutral-400">بانتظار المقدّم لبدء اللعبة…</p>
      {origin && (
        <div className="absolute bottom-[4vh] left-[3vw] flex items-center gap-4 rounded-2xl bg-white/5 p-3 pe-6">
          <div className="rounded-xl bg-white p-2">
            <QRCodeSVG value={`${origin}/buzz/${view.code}`} size={140} />
          </div>
          <div className="text-start">
            <p className="text-[1.4vw] font-bold">أزرار اللاعبين</p>
            <p className="text-[1.1vw] text-neutral-400">امسح الرمز واختر اسمك</p>
          </div>
        </div>
      )}
    </div>
  );
}
