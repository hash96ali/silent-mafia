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
  /** Neon colour of the card, as "r g b". */
  glow: string;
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
    glow: "34 197 94",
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
    href: "/host?game=sinJeem",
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
    tagline: "العلامات الخضراء",
    description: "زر لكل لاعب، والجواب الصح يعطيك علامة خضراء أو يسحبها من الخصم.",
    players: "فريقان · ٣ لاعبين لكل فريق",
    href: "/host?game=possession",
    glow: "230 207 159",
    icon: "possession",
  },
];
