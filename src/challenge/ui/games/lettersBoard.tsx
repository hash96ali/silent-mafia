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
/** How thick each tile is: its side wall shows this far below the face. */
const DEPTH = 9;
export const BOARD_H = 2 * R + (SIZE - 1) * 1.5 * R + PAD * 2 + DEPTH;

/** The neon look: dark glass cells with violet rims, the picked cell lit fuchsia, owned cells in the team's colour. */
export const NEON = {
  free: ["#1d1530", "#120c22"],
  rim: "#a855f7",
  ink: "#f5f3ff",
  pick: ["#f0abfc", "#c026d3"],
  pickRim: "#f5d0fe",
  glow: "#d946ef",
} as const;

/** The tiles: chunky bevelled hexes; free ones gold with deep blue letters, the picked one pale lavender. */
export const TILE = {
  free: { face: ["#fff6c8", "#f7d64a", "#e0b324"], edge: ["#fbe58a", "#a87b10"] },
  pick: { face: ["#eef0ff", "#b9c0fb", "#98a0f2"], edge: ["#dfe3ff", "#5d64c9"] },
  ink: "#23208f",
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
        {(["free", "pick"] as const).map((k) => (
          <g key={k}>
            <linearGradient id={`${uid}-${k}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={TILE[k].face[0]} />
              <stop offset="0.45" stopColor={TILE[k].face[1]} />
              <stop offset="1" stopColor={TILE[k].face[2]} />
            </linearGradient>
            <linearGradient id={`${uid}-${k}-edge`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={TILE[k].edge[0]} />
              <stop offset="1" stopColor={TILE[k].edge[1]} />
            </linearGradient>
          </g>
        ))}
        {([0, 1] as TeamIndex[]).map((t) => (
          <linearGradient key={t} id={`${uid}-team${t}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={teams[t].color} />
            <stop offset="1" stopColor={teams[t].color} />
          </linearGradient>
        ))}
        {/* The bevel's ring: lit along the top, in shadow along the bottom. */}
        <linearGradient id={`${uid}-ring`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.45" />
          <stop offset="0.5" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="0.55" stopColor="#000000" stopOpacity="0.1" />
          <stop offset="1" stopColor="#000000" stopOpacity="0.45" />
        </linearGradient>
        <linearGradient id={`${uid}-shade`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.28" />
          <stop offset="0.5" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="1" stopColor="#000000" stopOpacity="0.22" />
        </linearGradient>
        {/* One light above the board, so every tile's bevel catches it from the same place. */}
        <filter id={`${uid}-bevel`} x="-10%" y="-10%" width="120%" height="120%" colorInterpolationFilters="sRGB">
          <feGaussianBlur in="SourceAlpha" stdDeviation="5" result="soft" />
          <feSpecularLighting in="soft" surfaceScale="7" specularConstant="1.05" specularExponent="18" lightingColor="#ffffff" result="spec">
            <fePointLight x={BOARD_W / 2} y={-220} z={320} />
          </feSpecularLighting>
          <feComposite in="spec" in2="SourceAlpha" operator="in" result="specIn" />
          <feComposite in="SourceGraphic" in2="specIn" operator="arithmetic" k1="0" k2="1" k3="0.6" k4="0" />
        </filter>
        <radialGradient id={`${uid}-spot`} cx="50%" cy="18%" r="75%">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.32" />
          <stop offset="0.55" stopColor="#ffffff" stopOpacity="0" />
        </radialGradient>
        <filter id={`${uid}-emboss`} x="-20%" y="-20%" width="140%" height="160%">
          <feDropShadow dx="0" dy="3" stdDeviation="1.6" floodColor="#000000" floodOpacity="0.7" />
        </filter>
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
          <g key={e} strokeWidth="11" strokeLinecap="round">
            {/* The rail's thickness, then the lit rail on top. */}
            <g stroke={color} opacity="0.45" transform={`translate(0 ${DEPTH - 2})`}>
              {EDGES[e].map((s, k) => (
                <line key={k} {...s} />
              ))}
            </g>
            <g stroke={color} filter={`url(#${uid}-glow)`}>
              {EDGES[e].map((s, k) => (
                <line key={k} {...s} />
              ))}
            </g>
            <g stroke="#ffffff" strokeWidth="3" opacity="0.45" transform="translate(0 -2)">
              {EDGES[e].map((s, k) => (
                <line key={k} {...s} />
              ))}
            </g>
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
        const ink = free ? TILE.ink : "#ffffff";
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
            <g filter={lit ? `url(#${uid}-glow)` : undefined}>
              {/* The tile's side wall, a darker copy just below. */}
              <polygon points={hexPoints(x, y + DEPTH, R - 2)} fill={free ? (isSel ? TILE.pick.edge[1] : TILE.free.edge[1]) : teams[c.owner!].color} />
              <polygon points={hexPoints(x, y + DEPTH, R - 2)} fill="#000000" opacity={free ? 0.35 : 0.5} />
              {/* The bevel: the outer ring, lit on top and shaded below. */}
              <polygon
                points={hexPoints(x, y, R - 2)}
                fill={free ? `url(#${uid}-${isSel ? "pick" : "free"}-edge)` : teams[c.owner!].color}
                stroke={lit ? "#ffffff" : "#1b1530"}
                strokeWidth={lit ? 5 : 2.5}
              />
              <polygon points={hexPoints(x, y, R - 2)} fill={`url(#${uid}-ring)`} pointerEvents="none" />
              {/* The raised face in the middle. */}
              <polygon points={hexPoints(x, y - 1, R - 11)} fill={fill} />
              <polygon points={hexPoints(x, y - 1, R - 11)} fill={`url(#${uid}-shade)`} opacity={free ? 0.6 : 1} pointerEvents="none" />
              <polygon points={hexPoints(x, y - 1, R - 11)} fill="none" stroke="#ffffff" strokeOpacity="0.35" strokeWidth="1.5" pointerEvents="none" />
            </g>
            <text
              filter={free ? undefined : `url(#${uid}-emboss)`}
              pointerEvents="none"
              x={x}
              y={y + 2}
              textAnchor="middle"
              dominantBaseline="middle"
              fontSize="44"
              fontWeight="900"
              fill={ink}
              stroke={free ? "rgb(255 255 255 / 0.55)" : "rgb(0 0 0 / 0.35)"}
              strokeWidth={free ? 3 : 5}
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
