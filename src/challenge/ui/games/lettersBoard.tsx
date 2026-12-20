"use client";

import type { CSSProperties } from "react";
import { SIZE } from "../../features/letters/logic";
import type { LetterCell } from "../../features/letters/types";
import type { Team, TeamIndex } from "../../shared/types";

/**
 * The حروف honeycomb, drawn in SVG so it scales to any screen. Pointy-top
 * hexagons; every odd row (the 2nd and 4th) sits half a cell to the right,
 * matching `neighbours()` in the logic. The top and bottom edges carry the
 * colour of the team linking them, the right and left edges the other team's.
 */

const R = 50;
const W = Math.sqrt(3) * R;
const PAD = 26;
export const BOARD_W = SIZE * W + W / 2 + PAD * 2;
export const BOARD_H = 2 * R + (SIZE - 1) * 1.5 * R + PAD * 2;

/** The neon look: dark glass cells with violet rims, the picked cell lit fuchsia, owned cells in the team's colour. */
export const NEON = {
  free: ["#1d1530", "#120c22"],
  rim: "#a855f7",
  ink: "#f5f3ff",
  pick: ["#f0abfc", "#c026d3"],
  pickRim: "#f5d0fe",
  glow: "#d946ef",
} as const;

export function centre(i: number) {
  const r = Math.floor(i / SIZE);
  const c = i % SIZE;
  return { x: PAD + W / 2 + c * W + (r % 2 ? W / 2 : 0), y: PAD + R + r * 1.5 * R };
}

const corner = (x: number, y: number, rad: number, k: number) => {
  const a = ((-90 + 60 * k) * Math.PI) / 180;
  return [x + rad * Math.cos(a), y + rad * Math.sin(a)] as const;
};
const hexPoints = (x: number, y: number, rad: number) =>
  Array.from({ length: 6 }, (_, k) => corner(x, y, rad, k).map((v) => v.toFixed(1)).join(",")).join(" ");

/** Corners from the top, clockwise: 0 top, 1 upper right, 2 lower right, 3 bottom, 4 lower left, 5 upper left. */
type Side = [number, number];
const TOP: Side[] = [[5, 0], [0, 1]];
const BOTTOM: Side[] = [[2, 3], [3, 4]];

const UL: Side = [5, 0];
const UR: Side = [0, 1];
const RIGHT: Side = [1, 2];
const LR: Side = [2, 3];
const LL: Side = [3, 4];
const LEFT: Side = [4, 5];

/** The outer sides of the board along one edge, as line segments. */
function edgeSegments(edge: "top" | "bottom" | "left" | "right") {
  const segs: { x1: number; y1: number; x2: number; y2: number }[] = [];
  const add = (i: number, sides: Side[]) => {
    const { x, y } = centre(i);
    for (const [a, b] of sides) {
      const [x1, y1] = corner(x, y, R + 7, a);
      const [x2, y2] = corner(x, y, R + 7, b);
      segs.push({ x1, y1, x2, y2 });
    }
  };
  const last = SIZE - 1;
  for (let k = 0; k < SIZE; k++) {
    if (edge === "top") add(k, TOP);
    if (edge === "bottom") add(last * SIZE + k, BOTTOM);
    // Even rows stick out on the left, odd rows on the right: their slanted sides are outside too.
    if (edge === "left") {
      const sides: Side[] = [LEFT];
      if (k % 2 === 0 && k > 0) sides.push(UL);
      if (k % 2 === 0 && k < last) sides.push(LL);
      add(k * SIZE, sides);
    }
    if (edge === "right") {
      const sides: Side[] = [RIGHT];
      if (k % 2 === 1) sides.push(UR, LR);
      add(k * SIZE + last, sides);
    }
  }
  return segs;
}

const EDGES = { top: edgeSegments("top"), bottom: edgeSegments("bottom"), left: edgeSegments("left"), right: edgeSegments("right") };

export type HexBoardProps = {
  cells: LetterCell[];
  teams: [Team, Team];
  /** The team linking top to bottom. */
  vertical: TeamIndex;
  selected?: number | null;
  /** The winning chain, lit when set. */
  path?: number[];
  /** When set, free cells are clickable. */
  onPick?: (i: number) => void;
  className?: string;
  style?: CSSProperties;
  /** Show the TV's motion (pulse, chain lighting). */
  animated?: boolean;
};

export function HexBoard({ cells, teams, vertical, selected = null, path = [], onPick, className = "", style, animated = false }: HexBoardProps) {
  const vColor = teams[vertical].color;
  const hColor = teams[vertical === 0 ? 1 : 0].color;
  const onPath = new Set(path);
  const won = path.length > 0;
  const uid = animated ? "tv" : "host";
  return (
    <svg viewBox={`0 0 ${BOARD_W.toFixed(0)} ${BOARD_H.toFixed(0)}`} className={className} style={style} direction="ltr" role="img" aria-label="لوحة الحروف">
      <defs>
        <linearGradient id={`${uid}-free`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={NEON.free[0]} />
          <stop offset="1" stopColor={NEON.free[1]} />
        </linearGradient>
        <linearGradient id={`${uid}-pick`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={NEON.pick[0]} />
          <stop offset="1" stopColor={NEON.pick[1]} />
        </linearGradient>
        {([0, 1] as TeamIndex[]).map((t) => (
          <linearGradient key={t} id={`${uid}-team${t}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={teams[t].color} />
            <stop offset="1" stopColor={teams[t].color} />
          </linearGradient>
        ))}
        <linearGradient id={`${uid}-shade`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.28" />
          <stop offset="0.5" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="1" stopColor="#000000" stopOpacity="0.22" />
        </linearGradient>
        <filter id={`${uid}-glow`} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="6" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* The edges each team must link. */}
      {(["top", "bottom", "left", "right"] as const).map((e) => {
        const color = e === "top" || e === "bottom" ? vColor : hColor;
        return (
          <g key={e} stroke={color} strokeWidth="11" strokeLinecap="round" filter={`url(#${uid}-glow)`}>
            {EDGES[e].map((s, k) => (
              <line key={k} {...s} />
            ))}
          </g>
        );
      })}

      {/* The picked cell and the winning chain are drawn last, so they grow over their neighbours. */}
      {[...cells.keys()].sort((a, b) => Number(a === selected || onPath.has(a)) - Number(b === selected || onPath.has(b))).map((i) => {
        const c = cells[i];
        const { x, y } = centre(i);
        const isSel = selected === i && c.owner === null;
        const lit = onPath.has(i);
        const free = c.owner === null;
        const clickable = !!onPick && free;
        const fill = isSel ? `url(#${uid}-pick)` : free ? `url(#${uid}-free)` : `url(#${uid}-team${c.owner})`;
        const ink = free ? NEON.ink : "#ffffff";
        const dim = won && !lit;
        const order = lit ? path.indexOf(i) : 0;
        return (
          <g
            key={i}
            onClick={clickable ? () => onPick!(i) : undefined}
            className={`${clickable ? "cursor-pointer lt-cell-click" : ""} ${animated && isSel ? "lt-cell-pick" : ""} ${animated && lit ? "lt-cell-chain" : ""} ${animated && !free && !lit ? "lt-cell-own" : ""}`}
            style={{ transformBox: "fill-box", transformOrigin: "center", opacity: dim ? 0.35 : 1, transition: "opacity 0.6s", animationDelay: lit ? `${order * 0.18}s` : undefined }}
            data-cell={i}
            data-letter={c.letter}
            data-owner={c.owner ?? ""}
          >
            <polygon
              points={hexPoints(x, y, R - 3)}
              fill={fill}
              stroke={isSel ? NEON.pickRim : lit ? "#ffffff" : free ? NEON.rim : teams[c.owner!].color}
              strokeWidth={isSel || lit ? 5 : 2.5}
              filter={!free || isSel || lit ? `url(#${uid}-glow)` : undefined}
            />
            {/* Light from the top, a little shade at the bottom: the owned and picked cells look like glossy tiles. */}
            {(!free || isSel) && <polygon points={hexPoints(x, y, R - 3)} fill={`url(#${uid}-shade)`} />}
            <text
              x={x}
              y={y + 2}
              textAnchor="middle"
              dominantBaseline="middle"
              fontSize="44"
              fontWeight="900"
              fill={ink}
              stroke={free ? "none" : "rgb(0 0 0 / 0.35)"}
              strokeWidth={free ? 0 : 5}
              paintOrder="stroke"
              style={{ fontFamily: "inherit" }}
            >
              {c.letter}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
