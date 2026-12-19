import {
  CircleDot,
  Goal,
  Hexagon,
  ListOrdered,
  MessageCircleQuestionMark,
} from "lucide-react";
import Link from "next/link";
import type { CSSProperties, ComponentType } from "react";
import { CrosshairIcon } from "@/components/icons";
import { GAMES, type GameEntry, type GameIcon } from "@/shared/games";

const ICONS: Record<GameIcon, ComponentType<{ className?: string }>> = {
  mafia: CrosshairIcon,
  football: Goal,
  letters: Hexagon,
  sinJeem: MessageCircleQuestionMark,
  top10: ListOrdered,
  possession: CircleDot,
};

/** A look for the home menu (only "studio" for now). Colours are CSS values; `rgb` ones are "r g b". */
export type MenuTheme = {
  id: string;
  name: string;
  background: string;
  title: CSSProperties;
  subtitle: string;
  card: (glow: string) => CSSProperties;
  cardSoon: CSSProperties;
  iconBox: (glow: string) => CSSProperties;
  name_: string;
  muted: string;
  /** Use each game's own colour (true) or one accent for all (a CSS colour). */
  accent: true | string;
};

export const THEMES: Record<string, MenuTheme> = {
  studio: {
    id: "studio",
    name: "استوديو مسابقات",
    background: `
      radial-gradient(40% 35% at 20% 0%, rgb(236 72 153 / 0.35), transparent 70%),
      radial-gradient(40% 35% at 80% 0%, rgb(59 130 246 / 0.35), transparent 70%),
      radial-gradient(80% 40% at 50% 110%, rgb(250 204 21 / 0.2), transparent 70%),
      linear-gradient(180deg, #0b0620, #05030f)`,
    title: {
      backgroundImage: "linear-gradient(180deg, #fff 30%, #facc15)",
      WebkitBackgroundClip: "text",
      backgroundClip: "text",
      color: "transparent",
      filter: "drop-shadow(0 0 18px rgb(250 204 21 / 0.45))",
    },
    subtitle: "#c4b5fd",
    card: (g) => ({
      background: `linear-gradient(160deg, rgb(${g} / 0.28), rgb(15 10 40 / 0.9) 60%)`,
      border: `2px solid rgb(${g} / 0.8)`,
      boxShadow: `0 0 28px rgb(${g} / 0.45), inset 0 1px 0 rgb(255 255 255 / 0.25)`,
    }),
    cardSoon: {
      background: "rgb(20 14 48 / 0.7)",
      border: "2px solid rgb(255 255 255 / 0.1)",
      opacity: 0.55,
    },
    iconBox: (g) => ({
      background: `rgb(${g})`,
      color: "#0b0620",
      boxShadow: `0 0 18px rgb(${g} / 0.8)`,
    }),
    name_: "#fff",
    muted: "#a5a3c9",
    accent: true,
  },
};

/**
 * Phone: a 2-column grid of tiles. Big screens (a computer on the TV): a
 * 3 × 2 grid of wide cards that fills the screen, sized to the screen width.
 */
export function Menu({ theme, className = "" }: { theme: MenuTheme; className?: string }) {
  return (
    <main
      className={`flex min-h-dvh w-full flex-col items-center justify-center px-4 py-6 lg:px-[4vw] lg:py-[4vh] ${className}`}
      style={{ background: theme.background }}
    >
      <div className="flex w-full max-w-md flex-col gap-6 lg:max-w-none lg:gap-[5vh]">
        <header className="text-center">
          <h1 className="text-4xl leading-tight font-black lg:text-[4.6vw]" style={theme.title}>
            فعاليات استراحة التحدي
          </h1>
          <p className="mt-2 text-sm lg:mt-[1vh] lg:text-[1.5vw]" style={{ color: theme.subtitle }}>
            اختر اللعبة اللي تبون تلعبونها
          </p>
        </header>
        <ul className="grid grid-cols-2 gap-3 lg:grid-cols-3 lg:gap-[1.8vw]">
          {GAMES.map((game) => (
            <li key={game.id}>
              <GameCard game={game} theme={theme} />
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}

function GameCard({ game, theme }: { game: GameEntry; theme: MenuTheme }) {
  const Icon = ICONS[game.icon];
  const accent = theme.accent === true ? `rgb(${game.glow})` : theme.accent;
  const body = (
    <>
      {!game.href && (
        <span
          className="absolute top-2.5 left-2.5 rounded-full px-2 py-0.5 text-[10px] lg:top-[1.2vw] lg:left-[1.2vw] lg:px-[0.8vw] lg:py-[0.2vw] lg:text-[0.9vw]"
          style={{ background: "rgb(255 255 255 / 0.1)", color: theme.muted }}
        >
          قريبًا
        </span>
      )}
      <div
        className="flex size-14 shrink-0 items-center justify-center rounded-2xl lg:size-[7vw] lg:rounded-[1.6vw]"
        style={theme.iconBox(game.glow)}
      >
        <Icon className="size-8 lg:size-[4vw]" />
      </div>
      <div className="flex min-w-0 flex-col items-center lg:items-start">
        <h2 className="mt-3 text-lg font-black lg:mt-0 lg:text-[2.3vw] lg:leading-tight" style={{ color: theme.name_ }}>
          {game.name}
        </h2>
        <p className="text-xs font-bold lg:text-[1.15vw]" style={{ color: accent }}>
          {game.tagline}
        </p>
        <p className="mt-1 hidden text-[0.95vw] leading-snug lg:line-clamp-2 lg:block" style={{ color: theme.muted }}>
          {game.description}
        </p>
        <p className="mt-1 text-[11px] lg:mt-[0.6vh] lg:text-[0.95vw]" style={{ color: theme.muted }}>
          {game.players}
        </p>
      </div>
    </>
  );
  const base =
    "relative flex h-full flex-col items-center rounded-3xl px-3 py-5 text-center transition lg:min-h-[30vh] lg:flex-row lg:gap-[1.6vw] lg:rounded-[2vw] lg:px-[2vw] lg:py-[3vh] lg:text-start";
  if (!game.href)
    return (
      <div className={base} style={theme.cardSoon} title={game.description} aria-disabled>
        {body}
      </div>
    );
  return (
    <Link
      href={game.href}
      title={game.description}
      className={`${base} active:scale-[0.97] lg:hover:scale-[1.03]`}
      style={theme.card(game.glow)}
    >
      {body}
    </Link>
  );
}
