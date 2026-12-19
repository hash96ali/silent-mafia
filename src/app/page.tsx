import { Trophy } from "lucide-react";
import Link from "next/link";
import { CrosshairIcon, LockIcon } from "@/components/icons";
import { GAMES, type GameEntry } from "@/shared/games";

/** Home page: pick which game to play. */
export default function GamePicker() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-8 px-4 py-8">
      <header className="text-center">
        <h1 className="text-4xl font-black text-white">فعاليات استراحة التحدي</h1>
        <p className="mt-2 text-sm text-neutral-400">اختر اللعبة التي تريد لعبها</p>
      </header>
      <ul className="flex flex-col gap-4">
        {GAMES.map((game) => (
          <li key={game.id}>
            <GameCard game={game} />
          </li>
        ))}
      </ul>
    </main>
  );
}

function GameCard({ game }: { game: GameEntry }) {
  const style = { "--glow": game.glow } as React.CSSProperties;
  const body = (
    <>
      <div
        className="flex size-14 shrink-0 items-center justify-center rounded-2xl"
        style={{ background: `rgb(${game.glow} / 0.15)`, color: `rgb(${game.glow})` }}
      >
        {game.icon === "mafia" ? <CrosshairIcon className="size-8" /> : game.icon === "trophy" ? <Trophy className="size-8" /> : <LockIcon className="size-7" />}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <h2 className="text-xl font-black text-white">{game.name}</h2>
          <span className="text-sm font-bold" style={{ color: `rgb(${game.glow})` }}>
            {game.tagline}
          </span>
        </div>
        <p className="mt-1 text-sm text-neutral-400">{game.description}</p>
        {game.players && <p className="mt-2 text-xs text-neutral-500">{game.players}</p>}
      </div>
    </>
  );

  const base = "glass flex items-center gap-4 rounded-3xl p-4 transition";
  if (!game.href) {
    return (
      <div className={`${base} opacity-50`} style={style} aria-disabled>
        {body}
      </div>
    );
  }
  return (
    <Link
      href={game.href}
      className={`${base} active:scale-[0.98]`}
      style={{ ...style, boxShadow: `0 0 24px rgb(${game.glow} / 0.25), inset 0 0 0 1px rgb(${game.glow} / 0.4)` }}
    >
      {body}
    </Link>
  );
}
