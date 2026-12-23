/**
 * The games on the home page. To add a game, give it a route and add an
 * entry here. Entries with `href: null` show as "coming soon".
 */
export type GameIcon = "mafia" | "football" | "letters" | "sinJeem" | "top10" | "possession";

export type GameEntry = {
  id: string;
  name: string;
  tagline: string;
  description: string;
  players: string;
  href: string | null;
  /** Neon colour of the card, as "r g b": the game's own theme colour. */
  glow: string;
  /** The one line under the name on the TV's games menu (none: just the name). */
  tvCaption?: string;
  icon: GameIcon;
};

export const GAMES: GameEntry[] = [
  {
    id: "mafia",
    name: "المافيا",
    tagline: "ليلة الغموض",
    description: "مدير صامت للعبة المافيا. كل لاعب يلعب من جواله، ولا أحد يفتح عينيه.",
    players: "٣–٢٠ لاعب",
    href: "/mafia",
    glow: "255 30 40",
    icon: "mafia",
  },
  {
    id: "football",
    name: "\u206690+\u2069", // "90+", isolated so it stays left-to-right in Arabic text (was معلومات كورة)
    tagline: "٨ فئات",
    description: "الهبد، بدون كلام، كلمة السر، المزاد، صوت معلق، بنك، من اللاعب، مسيرة لاعب.",
    players: "فريقان · لاعبان لكل فريق",
    href: "/host?game=football",
    glow: "91 140 255", // royal blue, like the 90+ screens
    tvCaption: "٨ فئات",
    icon: "football",
  },
  {
    id: "letters",
    name: "حروف",
    tagline: "لوحة الحروف",
    description: "جاوب واكسب الحرف بلون فريقك، وأول فريق يوصل طرفي اللوحة يفوز.",
    players: "فريقان",
    href: "/host?game=letters",
    glow: "168 85 247",
    icon: "letters",
  },
  {
    id: "sinJeem",
    name: "سين جيم",
    tagline: "أسئلة وسرعة",
    description: "سؤال على الشاشة وزر في كل جوال. أسرع فريق يجاوب، والغلط يعطي الفرصة للخصم.",
    players: "فريقان",
    href: null, // locked for now: «قريبًا» on the home page, the host and the TV
    glow: "251 191 36",
    icon: "sinJeem",
  },
  {
    id: "top10",
    name: "توب 10",
    tagline: "عشر إجابات",
    description: "عشر إجابات مرتبة لكل سؤال، والإجابة الأبعد في الترتيب نقاطها أكثر.",
    players: "فريقان",
    href: "/host?game=top10",
    glow: "52 211 153",
    icon: "top10",
  },
  {
    id: "possession",
    name: "الاستحواذ",
    tagline: "أعلام على الأبراج",
    description: "زر لكل لاعب، والجواب الصح يرفع علمك أو يطيّح علم من الخصم.",
    players: "فريقان · ٣ لاعبين لكل فريق",
    href: "/host?game=possession",
    glow: "230 207 159",
    tvCaption: "٣ لاعبين في الفريق",
    icon: "possession",
  },
];
