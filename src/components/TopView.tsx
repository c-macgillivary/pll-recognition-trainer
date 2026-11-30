import { useId } from 'react';
import { topRow, type ColorKey, type Orientation } from '../cube/colors';
import type { LLState } from '../cube/pll';

interface Props {
  /** State whose sticker colours are drawn. */
  ll: LLState;
  orient: Orientation;
  colors: Record<ColorKey, string>;
  /** Permutation to draw as arrows (usually the case in the user's algorithm angle). */
  arrows?: LLState;
  className?: string;
  title?: string;
}

// Grid units: the U face spans (0,0)-(3,3) with the front at the bottom.
const GAP = 0.1;
const STRIP = 0.4;
const PAD = 0.1;
const OUT = GAP + STRIP + PAD;
/** How far the backing reaches past the top face: just around the side strips. */
const BACK = GAP + STRIP + 0.06;

const CORNER_POS: [number, number][] = [
  [0.5, 2.5], // UFL
  [0.5, 0.5], // UBL
  [2.5, 0.5], // UBR
  [2.5, 2.5], // UFR
];
const EDGE_POS: [number, number][] = [
  [1.5, 2.5], // UF
  [0.5, 1.5], // UL
  [1.5, 0.5], // UB
  [2.5, 1.5], // UR
];

interface Arrow {
  from: [number, number];
  to: [number, number];
  both: boolean;
}

function arrowsFor(perm: number[], pos: [number, number][]): Arrow[] {
  const out: Arrow[] = [];
  perm.forEach((home, p) => {
    if (home === p) return;
    const swap = perm[home] === p;
    if (swap && home < p) return; // draw each swap once, with two heads
    out.push({ from: pos[p], to: pos[home], both: swap });
  });
  return out;
}

function shorten(a: [number, number], b: [number, number], by: number): [number, number, number, number] {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy);
  const ux = dx / len;
  const uy = dy / len;
  return [a[0] + ux * by, a[1] + uy * by, b[0] - ux * by, b[1] - uy * by];
}

export function TopView({ ll, orient, colors, arrows, className, title }: Props) {
  const rows = [0, 1, 2, 3].map((d) => topRow(ll, orient, d));
  const strips: { x: number; y: number; w: number; h: number; c: ColorKey }[] = [];
  for (let i = 0; i < 3; i++) {
    strips.push({ x: i, y: 3 + GAP, w: 1, h: STRIP, c: rows[0][i] }); // F, left to right
    strips.push({ x: 2 - i, y: -GAP - STRIP, w: 1, h: STRIP, c: rows[2][i] }); // B, seen from behind
    strips.push({ x: -GAP - STRIP, y: i, w: STRIP, h: 1, c: rows[1][i] }); // L, back to front
    strips.push({ x: 3 + GAP, y: 2 - i, w: STRIP, h: 1, c: rows[3][i] }); // R, front to back
  }
  const arrowList = arrows ? [...arrowsFor(arrows.cp, CORNER_POS), ...arrowsFor(arrows.ep, EDGE_POS)] : [];
  const uid = `ah${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const inset = 0.06;
  return (
    <svg className={className} viewBox={`${-OUT} ${-OUT} ${3 + 2 * OUT} ${3 + 2 * OUT}`} role="img" aria-label={title ?? 'Top view'}>
      {title && <title>{title}</title>}
      <defs>
        <marker id={uid} viewBox="0 0 10 10" refX="7" refY="5" markerWidth="3.2" markerHeight="3.2" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" className="arrow-head" />
        </marker>
      </defs>
      {/* One backing for the top and the side strips (a plus shape, so the corners stay clear). */}
      <rect x={-0.04} y={-BACK} width={3.08} height={3 + 2 * BACK} rx={0.12} strokeWidth={0} className="cube-body" />
      <rect x={-BACK} y={-0.04} width={3 + 2 * BACK} height={3.08} rx={0.12} strokeWidth={0} className="cube-body" />
      {[0, 1, 2].flatMap((r) =>
        [0, 1, 2].map((c) => (
          <rect
            key={`u${r}${c}`}
            x={c + inset}
            y={r + inset}
            width={1 - 2 * inset}
            height={1 - 2 * inset}
            rx={0.1}
            fill={colors[orient.up]}
          />
        )),
      )}
      {strips.map((s, i) => {
        const horiz = s.w > s.h;
        return (
          <rect
            key={i}
            x={s.x + (horiz ? inset : 0)}
            y={s.y + (horiz ? 0 : inset)}
            width={s.w - (horiz ? 2 * inset : 0)}
            height={s.h - (horiz ? 0 : 2 * inset)}
            rx={0.08}
            fill={colors[s.c]}
          />
        );
      })}
      {arrowList.map((a, i) => {
        const [x1, y1, x2, y2] = shorten(a.from, a.to, 0.24);
        return (
          <line
            key={i}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            className="arrow"
            markerEnd={`url(#${uid})`}
            markerStart={a.both ? `url(#${uid})` : undefined}
          />
        );
      })}
    </svg>
  );
}
