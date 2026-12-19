/**
 * The games listed on the home page. To add a game, give it its own route
 * folder under src/app (e.g. src/app/(phone)/my-game/page.tsx) and add an
 * entry here. Entries with `href: null` show as "coming soon".
 */
export type GameEntry = {
  id: string;
  name: string;
  tagline: string;
  description: string;
  players: string;
  href: string | null;
  /** Neon colour of the card, as "r g b". */
  glow: string;
  icon: "mafia" | "trophy" | "lock";
};

export const GAMES: GameEntry[] = [
  {
    id: "mafia",
    name: "المافيا",
    tagline: "ليلة الغموض",
    description: "مدير صامت للعبة المافيا. كل لاعب يلعب من هاتفه، ولا أحد يفتح عينيه.",
    players: "٣–٢٠ لاعب",
    href: "/mafia",
    glow: "255 30 40",
    icon: "mafia",
  },
  {
    id: "challenge",
    name: "تحدي الفريقين",
    tagline: "للمقدّم",
    description: "معلومات كورة، حروف، سين جيم، توب 10، الاستحواذ. المقدّم يدير اللعبة والنتائج على شاشة التلفزيون.",
    players: "فريقان",
    href: "/host",
    glow: "251 191 36",
    icon: "trophy",
  },
];
