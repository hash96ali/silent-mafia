import type { LucideIcon } from "lucide-react";
import {
  Drama,
  Gavel,
  KeyRound,
  Landmark,
  Mic,
  Route,
  Target,
  UserSearch,
} from "lucide-react";
import type { CSSProperties } from "react";
import type { SubId } from "../../features/football/types";

/**
 * معلومات كورة's look: deep navy and blue. Each round type keeps the same
 * frame with its own accent, icon and one-line description.
 */
export const SUB_THEME: Record<SubId, { icon: LucideIcon; blurb: string }> = {
  habd: { icon: Target, blurb: "سؤال رقمي صعب. الأقرب نقطة، والمضبوط نقطتين." },
  acting: { icon: Drama, blurb: "يمثّل لاعب بدون كلام خلال دقيقة." },
  password: { icon: KeyRound, blurb: "كلمة وحدة كل دور، لين يعرفون اللاعب." },
  auction: { icon: Gavel, blurb: "مزايدة على عدد الإجابات خلال ٣٠ ثانية." },
  commentator: { icon: Mic, blurb: "اعرف اللقطة من صوت المعلق." },
  bank: { icon: Landmark, blurb: "أسئلة سريعة، الرصيد يتضاعف واحفظه بالبنك." },
  who: { icon: UserSearch, blurb: "٥ تلميحات، كل ما بكّرت نقاطك أكثر." },
  career: { icon: Route, blurb: "اعرف اللاعب من محطات مسيرته." },
};

/** The football panel's look: a sports-broadcast style in navy and royal blue. */
export type FootballLook = {
  light: boolean;
  vars: CSSProperties;
  pageBg: string;
  radius: string;
  hero: CSSProperties;
  heroIcon: CSSProperties;
  title: string;
  muted: string;
  link: string;
  panel: CSSProperties;
  stat: CSSProperties;
  accent: (id: SubId) => string;
  tile: (on: boolean, accent: string) => CSSProperties;
  tileName: (on: boolean) => string;
  tileBlurb: (on: boolean) => string;
  icon: (on: boolean, accent: string) => CSSProperties;
  check: (on: boolean, accent: string) => CSSProperties;
  checkInk: string;
  stepper: CSSProperties;
  chipOff: CSSProperties;
};

export const ROYAL = "#2f6bff";

export const FOOTBALL_LOOK: FootballLook = {
  light: false,
  vars: {
    "--acc-1": "#5b8cff",
    "--acc-2": ROYAL,
    "--acc-ink": "#fff",
    "--acc-glow": "rgb(47 107 255 / 0.4)",
    "--card-bg": "#0b1a44",
    "--card-border": "#1c2f66",
    "--card-radius": "0.5rem",
  } as CSSProperties,
  pageBg:
    "repeating-linear-gradient(115deg, rgb(47 107 255 / 0.05) 0 2px, transparent 2px 80px), linear-gradient(180deg, #071233, #040a1f)",
  radius: "rounded-lg",
  hero: {
    background: `linear-gradient(110deg, ${ROYAL} 0%, #1740b8 38%, #0b1d52 38.2%, #0a1840 100%)`,
    border: "none",
    boxShadow: "0 18px 40px -18px rgb(47 107 255 / 0.6)",
  },
  heroIcon: { background: "#fff", color: ROYAL },
  title: "#ffffff",
  muted: "#93a4c8",
  link: "#8fb0ff",
  panel: { background: "#0b1a44", border: "1px solid #1c2f66" },
  stat: { background: "#071233" },
  accent: () => ROYAL,
  tile: (on) =>
    on
      ? {
          background: "#0d1f52",
          border: "1px solid #2a4590",
          borderTop: `4px solid ${ROYAL}`,
        }
      : {
          background: "#081433",
          border: "1px solid #14254f",
          borderTop: "4px solid #14254f",
        },
  tileName: (on) => (on ? "#ffffff" : "#5b6b8f"),
  tileBlurb: (on) => (on ? "#a9b8da" : "#46557a"),
  icon: (on) =>
    on
      ? { background: ROYAL, color: "#fff" }
      : { background: "#0f1d45", color: "#46557a" },
  check: (on) =>
    on ? { background: ROYAL, borderColor: ROYAL } : { borderColor: "#2a3a66" },
  checkInk: "#fff",
  stepper: { background: "#071233" },
  chipOff: { borderColor: "#24366b", color: "#8a9ac0" },
};
