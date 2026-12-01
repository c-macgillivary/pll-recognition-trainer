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
  /** Tilt of the whole picture (degrees, clockwise), around the middle of the cube. */
  roll?: number;
  /** Shift of the whole picture, in sticker widths (y down). */
  shift?: { x: number; y: number };
  /**
   * A fixed frame for a cube that's turned and shifted a little differently each time: the
   * picture's box fits the cube at these angles turned and shifted by up to `slack` each way, so
   * it keeps the same size and place whatever the variation, and never reaches into anything
   * around it. The labels sit under the faces as seen at these angles. Without it the box fits
   * the cube as drawn.
   */
  frame?: { yaw: number; pitch: number; slack?: { yaw: number; pitch: number; roll: number; x: number; y: number } };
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
  /**
   * The main cube: wrapped in a box (which gets `className`) with the face labels on a layer of
   * their own, so the shadow and the right / wrong glow (CSS filters on the cube layer) leave the
   * labels crisp. The effects are plain CSS filters on the element: SVG <filter>s inside the
   * picture were mis-painted by Safari on iOS (stickers missing, stray bits left behind).
   */
  shadow?: boolean;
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

/** Gap around each sticker, as a share of the sticker cell as it appears on screen. */
const MARGIN = 0.075;
/**
 * Smallest gap around a sticker on screen, in cube units. A face seen at a steep angle is squashed,
 * and with it the gaps; this keeps them visible (the sticker outline already covers 0.0175 of it).
 */
const MIN_GAP = 0.05;
/** Never inset more than this share of the cell, so stickers on a nearly edge-on face don't vanish. */
const MAX_INSET = 0.3;

/**
 * The sticker inside one cell, given the cell as `cell(s, t)` for s, t in 0..1 (already projected).
 * The gap is worked out on screen, so it stays visible however the face is turned.
 */
function stickerIn(cell: (s: number, t: number) => P2): P2[] | null {
  const o = cell(0, 0);
  const u: P2 = [cell(1, 0)[0] - o[0], cell(1, 0)[1] - o[1]];
  const v: P2 = [cell(0, 1)[0] - o[0], cell(0, 1)[1] - o[1]];
  const area = Math.abs(u[0] * v[1] - u[1] * v[0]);
  if (area < 1e-6) return null;
  // On-screen width of the cell across each pair of sides.
  const acrossU = area / Math.hypot(...u); // between the two sides that run along u
  const acrossV = area / Math.hypot(...v);
  const inset = (across: number) => Math.min(Math.max(MARGIN * across, MIN_GAP), MAX_INSET * across) / across;
  const a = inset(acrossV); // share of u taken off each end
  const b = inset(acrossU); // share of v taken off each end
  const at = (p: number, q: number): P2 => [o[0] + u[0] * p + v[0] * q, o[1] + u[1] * p + v[1] * q];
  return [at(a, b), at(1 - a, b), at(1 - a, 1 - b), at(a, 1 - b)];
}
const GRAY = '#5b606b';

const poly = (pts: P2[]) => pts.map((p) => `${p[0].toFixed(3)},${p[1].toFixed(3)}`).join(' ');

/** Front-facing view by default: the left face (the front, in the usual front + right view) is seen more head-on. */
export const viewAngles = (frontOnLeft: boolean, style: 'front' | 'corner') =>
  style === 'corner' ? { yaw: 45, pitch: 35 } : { yaw: frontOnLeft ? 32 : 58, pitch: 28 };

/** How far the flaps lean back from vertical towards lying flat (degrees above horizontal). */
const FLAP_TILT = 58;

/**
 * The corners that bound the picture as seen through `P`: the cube's, and the raised edges of the
 * flaps when they're shown or room is kept for them. The cube's middle is at (0, 0).
 */
function outline(P: (x: number, y: number, z: number) => P2, withFlaps: boolean): P2[] {
  const pts: P2[] = [];
  for (const x of [-1.5, 1.5]) for (const y of [-1.5, 1.5]) for (const z of [-1.5, 1.5]) pts.push(P(x, y, z));
  if (withFlaps) {
    const up = Math.sin((FLAP_TILT * Math.PI) / 180);
    const out = Math.cos((FLAP_TILT * Math.PI) / 180);
    for (const v of [-1.5, 1.5]) pts.push(P(v, 1.5 + up, -1.5 - out), P(-1.5 - out, 1.5 + up, v));
  }
  return pts;
}

export function IsoCube({
  left,
  right,
  up,
  colors,
  f2lGray,
  yaw = 45,
  pitch = 35,
  roll = 0,
  shift,
  frame,
  labels,
  frontLabel,
  flaps,
  reserveFlaps,
  shadow,
  className,
  style,
  title,
}: Props) {
  const P = projector(yaw, pitch);
  const stickers: { pts: string; fill: string }[] = [];
  const add = (cell: (s: number, t: number) => P2, fill: string) => {
    const pts = stickerIn(cell);
    if (pts) stickers.push({ pts: poly(pts), fill });
  };
  const sideFill = (face: FaceSpec, row: number, col: number) =>
    row === 0 ? colors[face.top[col]] : f2lGray ? GRAY : colors[face.base];

  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      const x = -1.5 + i;
      const z = -1.5 + j;
      add((s, t) => P(x + s, 1.5, z + t), colors[up]);
    }
  }
  for (let r = 0; r < 3; r++) {
    const y = 1.5 - r;
    for (let c = 0; c < 3; c++) {
      const x = -1.5 + c; // left face, left to right
      add((s, t) => P(x + s, y - t, 1.5), sideFill(left, r, c));
      const z = 1.5 - c; // right face, front edge to back edge
      add((s, t) => P(1.5, y - t, z - s), sideFill(right, r, c));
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
      const zb = -1.5 + c;
      const a = stickerIn((s, t) => backA(xa - s, t));
      const b = stickerIn((s, t) => backB(zb + s, t));
      if (a) flapStickers.push({ pts: poly(a), fill: colors[flaps.left[c]] });
      if (b) flapStickers.push({ pts: poly(b), fill: colors[flaps.right[c]] });
    }
  }
  // The picture's box: the cube (with room for the flaps) at the frame's angles, turned and
  // shifted by up to the frame's slack each way, so every variation of it fits the same box. The
  // turns are sampled; the padding covers the little a sample can miss.
  const fr = frame ?? { yaw, pitch };
  const steps = (max = 0) => (max ? [-max, -max / 2, 0, max / 2, max] : [0]);
  const xs: number[] = [];
  const ys: number[] = [];
  for (const dy of steps(frame?.slack?.yaw)) {
    for (const dp of steps(frame?.slack?.pitch)) {
      const pts = outline(projector(fr.yaw + dy, fr.pitch + dp), !!(flaps || reserveFlaps));
      for (const dr of steps(frame?.slack?.roll)) {
        const c = Math.cos((dr * Math.PI) / 180);
        const s = Math.sin((dr * Math.PI) / 180);
        for (const [x, y] of pts) {
          xs.push(x * c - y * s);
          ys.push(x * s + y * c);
        }
      }
    }
  }
  const pad = 0.2;
  const slackX = Math.abs(frame?.slack?.x ?? 0);
  const slackY = Math.abs(frame?.slack?.y ?? 0);
  const minX = Math.min(...xs) - slackX - pad;
  const maxX = Math.max(...xs) + slackX + pad;
  const minY = Math.min(...ys) - slackY - pad;
  const maxY = Math.max(...ys) + slackY + pad;
  const labelH = labels ? 0.75 : 0;
  const labelY = maxY + 0.42;
  // Under the faces as seen at the frame's angles, so they stay put while the cube turns.
  const PF = projector(fr.yaw, fr.pitch);
  const labelX = [PF(0, -1.5, 1.5)[0], PF(1.5, -1.5, 0)[0]];

  const viewBox = `${minX.toFixed(3)} ${minY.toFixed(3)} ${(maxX - minX).toFixed(3)} ${(maxY - minY + labelH).toFixed(3)}`;
  const labelText =
    labels &&
    labels.map((text, i) => (
      <text key={i} x={labelX[i]} y={labelY} className={`cube-label ${frontLabel === i ? 'front' : ''}`}>
        {text}
      </text>
    ));

  const art = (
    <svg
      className={shadow ? 'iso-cube-art' : className}
      style={style}
      viewBox={viewBox}
      role="img"
      aria-label={title ?? 'Cube'}
    >
      {title && <title>{title}</title>}
      <g transform={[shift && `translate(${shift.x.toFixed(3)} ${shift.y.toFixed(3)})`, roll && `rotate(${roll.toFixed(2)})`].filter(Boolean).join(' ') || undefined}>
        {flaps && (
          <g className="flaps">
            {flapBodies.map((f, i) => (
              <polygon key={i} points={poly(f)} className="cube-body flap-frame" strokeWidth={0.12} strokeLinejoin="round" />
            ))}
            {flapStickers.map((s, i) => (
              <polygon key={i} points={s.pts} fill={s.fill} stroke={s.fill} strokeWidth={0.035} strokeLinejoin="round" />
            ))}
          </g>
        )}
        {faces.map((f, i) => (
          <polygon key={i} points={poly(f)} className="cube-body cube-frame" strokeWidth={0.14} strokeLinejoin="round" />
        ))}
        {stickers.map((s, i) => (
          <polygon key={i} points={s.pts} fill={s.fill} stroke={s.fill} strokeWidth={0.035} strokeLinejoin="round" />
        ))}
      </g>
      {!shadow && labelText && (
        <g fontSize={0.3} textAnchor="middle">
          {labelText}
        </g>
      )}
    </svg>
  );
  if (!shadow) return art;
  return (
    <div className={`iso-cube ${className ?? ''}`}>
      {art}
      {labelText && (
        // Same viewBox and box as the cube layer, so the labels sit exactly where they would inside it.
        <svg className="iso-cube-labels" viewBox={viewBox} aria-hidden="true">
          <g fontSize={0.3} textAnchor="middle">
            {labelText}
          </g>
        </svg>
      )}
    </div>
  );
}
