import type { CSSProperties } from 'react';
import type { ColorKey } from '../cube/colors';

export interface FaceSpec {
  /** Last-layer stickers, left to right as seen looking at that face. */
  top: readonly [ColorKey, ColorKey, ColorKey];
  /** Colour of the face (its first two layers). */
  base: ColorKey;
}

interface Props {
  left: FaceSpec;
  right: FaceSpec;
  up: ColorKey;
  colors: Record<ColorKey, string>;
  f2lGray?: boolean;
  /**
   * Angle (degrees) between the viewing direction and the left face. 45 is corner-on;
   * smaller turns the left face towards you, larger the right face.
   */
  yaw?: number;
  /** How far the cube is tipped towards you to show the top (degrees). */
  pitch?: number;
  /** Text under the left and right faces. */
  labels?: [string, string];
  /** Which label is the front face (drawn stronger). */
  frontLabel?: 0 | 1;
  /**
   * Last-layer stickers of the two hidden faces, drawn as flaps folded up from the far edges
   * of the top: `left` is the face behind the left face, `right` the one behind the right face.
   */
  flaps?: { left: FaceSpec['top']; right: FaceSpec['top'] } | null;
  /** Leave room for the flaps even when they aren't shown, so the cube doesn't move. */
  reserveFlaps?: boolean;
  className?: string;
  style?: CSSProperties;
  title?: string;
}

type P2 = [number, number];

/** Orthographic view of a cube spanning -1.5..1.5; left face at z = 1.5, right face at x = 1.5. */
function projector(yawDeg: number, pitchDeg: number) {
  const a = (yawDeg * Math.PI) / 180;
  const b = (pitchDeg * Math.PI) / 180;
  const ca = Math.cos(a);
  const sa = Math.sin(a);
  const cb = Math.cos(b);
  const sb = Math.sin(b);
  return (x: number, y: number, z: number): P2 => {
    const x1 = x * ca - z * sa;
    const z1 = x * sa + z * ca;
    return [x1, -(y * cb - z1 * sb)];
  };
}

/** Gap around each sticker, in cube units (a sticker cell is 1 x 1), applied before projecting. */
const MARGIN = 0.075;
const GRAY = '#5b606b';

const poly = (pts: P2[]) => pts.map((p) => `${p[0].toFixed(3)},${p[1].toFixed(3)}`).join(' ');

/** Front-facing view by default: the left face (the front, in the usual front + right view) is seen more head-on. */
export const viewAngles = (frontOnLeft: boolean, style: 'front' | 'corner') =>
  style === 'corner' ? { yaw: 45, pitch: 35 } : { yaw: frontOnLeft ? 32 : 58, pitch: 28 };

/** How far the flaps lean back from vertical towards lying flat (degrees above horizontal). */
const FLAP_TILT = 58;

export function IsoCube({
  left,
  right,
  up,
  colors,
  f2lGray,
  yaw = 45,
  pitch = 35,
  labels,
  frontLabel,
  flaps,
  reserveFlaps,
  className,
  style,
  title,
}: Props) {
  const P = projector(yaw, pitch);
  const stickers: { pts: string; fill: string }[] = [];
  const add = (corners: P2[], fill: string) => stickers.push({ pts: poly(corners), fill });
  const m = MARGIN;
  const sideFill = (face: FaceSpec, row: number, col: number) =>
    row === 0 ? colors[face.top[col]] : f2lGray ? GRAY : colors[face.base];

  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      const x = -1.5 + i;
      const z = -1.5 + j;
      add([P(x + m, 1.5, z + m), P(x + 1 - m, 1.5, z + m), P(x + 1 - m, 1.5, z + 1 - m), P(x + m, 1.5, z + 1 - m)], colors[up]);
    }
  }
  for (let r = 0; r < 3; r++) {
    const yTop = 1.5 - r - m;
    const yBot = 0.5 - r + m;
    for (let c = 0; c < 3; c++) {
      const x = -1.5 + c; // left face, left to right
      add([P(x + m, yTop, 1.5), P(x + 1 - m, yTop, 1.5), P(x + 1 - m, yBot, 1.5), P(x + m, yBot, 1.5)], sideFill(left, r, c));
      const z = 1.5 - c; // right face, front edge to back edge
      add([P(1.5, yTop, z - m), P(1.5, yTop, z - 1 + m), P(1.5, yBot, z - 1 + m), P(1.5, yBot, z - m)], sideFill(right, r, c));
    }
  }

  const faces = [
    [P(-1.5, 1.5, -1.5), P(1.5, 1.5, -1.5), P(1.5, 1.5, 1.5), P(-1.5, 1.5, 1.5)],
    [P(-1.5, 1.5, 1.5), P(1.5, 1.5, 1.5), P(1.5, -1.5, 1.5), P(-1.5, -1.5, 1.5)],
    [P(1.5, 1.5, 1.5), P(1.5, 1.5, -1.5), P(1.5, -1.5, -1.5), P(1.5, -1.5, 1.5)],
  ];

  // Flaps: each hidden face's top row, hinged on the top's far edge and folded up and back.
  const up_ = Math.sin((FLAP_TILT * Math.PI) / 180);
  const out = Math.cos((FLAP_TILT * Math.PI) / 180);
  // Behind the left face (z = -1.5), seen from outside left to right = x from +1.5 to -1.5.
  const backA = (x: number, t: number) => P(x, 1.5 + t * up_, -1.5 - t * out);
  // Behind the right face (x = -1.5), left to right = z from -1.5 to +1.5.
  const backB = (z: number, t: number) => P(-1.5 - t * out, 1.5 + t * up_, z);
  const flapBodies = [
    [backA(1.5, 0), backA(-1.5, 0), backA(-1.5, 1), backA(1.5, 1)],
    [backB(-1.5, 0), backB(1.5, 0), backB(1.5, 1), backB(-1.5, 1)],
  ];
  const flapStickers: { pts: string; fill: string }[] = [];
  if (flaps) {
    for (let c = 0; c < 3; c++) {
      const xa = 1.5 - c;
      flapStickers.push({
        pts: poly([backA(xa - m, m), backA(xa - 1 + m, m), backA(xa - 1 + m, 1 - m), backA(xa - m, 1 - m)]),
        fill: colors[flaps.left[c]],
      });
      const zb = -1.5 + c;
      flapStickers.push({
        pts: poly([backB(zb + m, m), backB(zb + 1 - m, m), backB(zb + 1 - m, 1 - m), backB(zb + m, 1 - m)]),
        fill: colors[flaps.right[c]],
      });
    }
  }
  const all = [...faces.flat(), ...(flaps || reserveFlaps ? flapBodies.flat() : [])];
  const pad = 0.2;
  const minX = Math.min(...all.map((p) => p[0])) - pad;
  const maxX = Math.max(...all.map((p) => p[0])) + pad;
  const minY = Math.min(...all.map((p) => p[1])) - pad;
  const maxY = Math.max(...all.map((p) => p[1])) + pad;
  const labelH = labels ? 0.75 : 0;
  const labelY = maxY + 0.42;
  const labelX = [P(0, -1.5, 1.5)[0], P(1.5, -1.5, 0)[0]];

  return (
    <svg
      className={className}
      style={style}
      viewBox={`${minX.toFixed(3)} ${minY.toFixed(3)} ${(maxX - minX).toFixed(3)} ${(maxY - minY + labelH).toFixed(3)}`}
      role="img"
      aria-label={title ?? 'Cube'}
    >
      {title && <title>{title}</title>}
      {flaps && (
        <g className="flaps">
          {flapBodies.map((f, i) => (
            <polygon key={i} points={poly(f)} className="cube-body" strokeWidth={0.12} strokeLinejoin="round" />
          ))}
          {flapStickers.map((s, i) => (
            <polygon key={i} points={s.pts} fill={s.fill} stroke={s.fill} strokeWidth={0.035} strokeLinejoin="round" />
          ))}
        </g>
      )}
      {faces.map((f, i) => (
        <polygon key={i} points={poly(f)} className="cube-body" strokeWidth={0.14} strokeLinejoin="round" />
      ))}
      {stickers.map((s, i) => (
        <polygon key={i} points={s.pts} fill={s.fill} stroke={s.fill} strokeWidth={0.035} strokeLinejoin="round" />
      ))}
      {labels && (
        <g fontSize={0.3} textAnchor="middle">
          {labels.map((text, i) => (
            <text key={i} x={labelX[i]} y={labelY} className={`cube-label ${frontLabel === i ? 'front' : ''}`}>
              {text}
            </text>
          ))}
        </g>
      )}
    </svg>
  );
}
