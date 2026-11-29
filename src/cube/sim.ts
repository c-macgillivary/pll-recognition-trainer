/**
 * Minimal 3x3x3 facelet simulator, used only to work out what a personal algorithm does
 * to the last layer (which case it solves, from which angle, and how it leaves the U layer).
 *
 * Coordinates: x points right (R), y points up (U), z points toward the viewer (F).
 * Every sticker is identified by the cubie position it sits on (components in -1..1) and
 * the outward normal of its face. A move rotates every sticker in the affected layers
 * about an axis, which handles outer turns, wide turns, slices and rotations uniformly.
 *
 * Notation: U D L R F B, u d l r f b, Uw Dw Lw Rw Fw Bw, M E S, x y z,
 * with optional 2 / 3 / ' suffixes. Brackets are ignored.
 */
import type { LLState } from './pll';

export type Vec3 = readonly [number, number, number];
type Face = 'U' | 'D' | 'F' | 'B' | 'L' | 'R';
const FACES: readonly Face[] = ['U', 'D', 'F', 'B', 'L', 'R'];

const FACE_NORMAL: Record<Face, Vec3> = {
  U: [0, 1, 0],
  D: [0, -1, 0],
  F: [0, 0, 1],
  B: [0, 0, -1],
  R: [1, 0, 0],
  L: [-1, 0, 0],
};

/** Side directions used by the last-layer model: 0 = F, 1 = L, 2 = B, 3 = R (clockwise seen from above). */
const DIR_VEC: readonly Vec3[] = [
  [0, 0, 1],
  [-1, 0, 0],
  [0, 0, -1],
  [1, 0, 0],
];

interface Slot {
  pos: Vec3;
  normal: Vec3;
}

const slotKey = (p: Vec3, n: Vec3) => `${p[0]},${p[1]},${p[2]}/${n[0]},${n[1]},${n[2]}`;

const SLOTS: Slot[] = [];
for (const f of FACES) {
  const n = FACE_NORMAL[f];
  const axis = n.findIndex((v) => v !== 0);
  for (let x = -1; x <= 1; x++) {
    for (let y = -1; y <= 1; y++) {
      for (let z = -1; z <= 1; z++) {
        const p: Vec3 = [x, y, z];
        if (p[axis] === n[axis]) SLOTS.push({ pos: p, normal: n });
      }
    }
  }
}
const SLOT_INDEX = new Map<string, number>(SLOTS.map((s, i) => [slotKey(s.pos, s.normal), i]));

function slotIndex(pos: Vec3, normal: Vec3): number {
  const i = SLOT_INDEX.get(slotKey(pos, normal));
  if (i === undefined) throw new Error(`No sticker at ${slotKey(pos, normal)}`);
  return i;
}

type Axis = 0 | 1 | 2;

/** Rotate a vector by +90 degrees (right-hand rule) about the given axis. */
function rot90(v: Vec3, axis: Axis): Vec3 {
  const [x, y, z] = v;
  if (axis === 0) return [x, -z, y];
  if (axis === 1) return [z, y, -x];
  return [-y, x, z];
}

interface MoveDef {
  axis: Axis;
  layers: readonly number[];
  /** Direction of a single clockwise turn, in +90 degree steps about the positive axis. */
  dir: 1 | -1;
}

const ALL_LAYERS = [-1, 0, 1] as const;

const MOVE_DEFS: Record<string, MoveDef> = {
  R: { axis: 0, layers: [1], dir: -1 },
  L: { axis: 0, layers: [-1], dir: 1 },
  M: { axis: 0, layers: [0], dir: 1 },
  r: { axis: 0, layers: [0, 1], dir: -1 },
  l: { axis: 0, layers: [-1, 0], dir: 1 },
  x: { axis: 0, layers: ALL_LAYERS, dir: -1 },
  U: { axis: 1, layers: [1], dir: -1 },
  D: { axis: 1, layers: [-1], dir: 1 },
  E: { axis: 1, layers: [0], dir: 1 },
  u: { axis: 1, layers: [0, 1], dir: -1 },
  d: { axis: 1, layers: [-1, 0], dir: 1 },
  y: { axis: 1, layers: ALL_LAYERS, dir: -1 },
  F: { axis: 2, layers: [1], dir: -1 },
  B: { axis: 2, layers: [-1], dir: 1 },
  S: { axis: 2, layers: [0], dir: -1 },
  f: { axis: 2, layers: [0, 1], dir: -1 },
  b: { axis: 2, layers: [-1, 0], dir: 1 },
  z: { axis: 2, layers: ALL_LAYERS, dir: -1 },
};

const permCache = new Map<string, number[]>();

/** Sticker permutation for a +90 degree turn of `layers` about `axis`: sticker i moves to perm[i]. */
function quarterPerm(axis: Axis, layers: readonly number[]): number[] {
  const k = `${axis}:${layers.join(',')}`;
  let perm = permCache.get(k);
  if (!perm) {
    perm = SLOTS.map((s, i) =>
      layers.includes(s.pos[axis]) ? slotIndex(rot90(s.pos, axis), rot90(s.normal, axis)) : i,
    );
    permCache.set(k, perm);
  }
  return perm;
}

export interface Move {
  /** One of the MOVE_DEFS keys (wide moves are normalised to lowercase, e.g. Rw -> r). */
  base: string;
  /** Signed number of clockwise quarter turns, e.g. 1, 2, -1. */
  amount: number;
}

export class AlgParseError extends Error {}

const TOKEN = /([URFDLB]w|[URFDLBMESxyz]|[urfdlb])(\d+)?(['’`])?(\d+)?/y;

export function parseAlg(text: string): Move[] {
  const src = text.replace(/[()[\]{}]/g, ' ');
  const moves: Move[] = [];
  let i = 0;
  while (i < src.length) {
    if (/[\s,]/.test(src[i])) {
      i++;
      continue;
    }
    TOKEN.lastIndex = i;
    const m = TOKEN.exec(src);
    if (!m) throw new AlgParseError(`Can't read "${src.slice(i, i + 6).trim()}"`);
    i = TOKEN.lastIndex;
    let base = m[1];
    if (base.length === 2) base = base[0].toLowerCase(); // Rw -> r
    let amount = m[2] ? parseInt(m[2], 10) : m[4] ? parseInt(m[4], 10) : 1;
    if (m[3]) amount = -amount;
    moves.push({ base, amount });
  }
  return moves;
}

export function invertMoves(moves: readonly Move[]): Move[] {
  return moves
    .slice()
    .reverse()
    .map((m) => ({ base: m.base, amount: -m.amount }));
}

/** Facelet colours, indexed like SLOTS. Each value is the index (into FACES) of the face colour. */
export type CubeState = number[];

const sameVec = (a: Vec3, b: Vec3) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];

export function solvedCube(): CubeState {
  return SLOTS.map((s) => FACES.findIndex((f) => sameVec(FACE_NORMAL[f], s.normal)));
}

export function applyMove(state: CubeState, move: Move): CubeState {
  const def = MOVE_DEFS[move.base];
  if (!def) throw new AlgParseError(`Unknown move ${move.base}`);
  const q = (((def.dir * move.amount) % 4) + 4) % 4;
  const perm = quarterPerm(def.axis, def.layers);
  let cur = state;
  for (let t = 0; t < q; t++) {
    const next = new Array<number>(cur.length);
    for (let i = 0; i < cur.length; i++) next[perm[i]] = cur[i];
    cur = next;
  }
  return cur;
}

export const applyMoves = (state: CubeState, moves: readonly Move[]): CubeState => moves.reduce(applyMove, state);

export const stickerAt = (state: CubeState, pos: Vec3, normal: Vec3): number => state[slotIndex(pos, normal)];

export const isSolved = (state: CubeState): boolean =>
  SLOTS.every((s, i) => state[i] === state[slotIndex(s.normal, s.normal)]);

/**
 * Read the last-layer permutation out of a facelet state, relative to the centres of the
 * current frame. Returns null unless the first two layers are solved and every last-layer
 * piece is oriented.
 */
export function extractLL(state: CubeState): LLState | null {
  const center = (n: Vec3) => stickerAt(state, n, n);
  const up = center([0, 1, 0]);
  for (let i = 0; i < SLOTS.length; i++) {
    const s = SLOTS[i];
    if (s.pos[1] === 1) {
      if (s.normal[1] === 1 && state[i] !== up) return null;
      continue; // side stickers of the last layer are read below
    }
    if (state[i] !== center(s.normal)) return null;
  }
  const sides = DIR_VEC.map(center);
  const cp: number[] = [];
  const ep: number[] = [];
  for (let d = 0; d < 4; d++) {
    const v = DIR_VEC[d];
    const v2 = DIR_VEC[(d + 1) % 4];
    const edgeHome = sides.indexOf(stickerAt(state, [v[0], 1, v[2]], v));
    if (edgeHome < 0) return null;
    ep.push(edgeHome);
    const cornerPos: Vec3 = [v[0] + v2[0], 1, v[2] + v2[2]];
    const cornerHome = sides.indexOf(stickerAt(state, cornerPos, v));
    if (cornerHome < 0 || sides[(cornerHome + 1) % 4] !== stickerAt(state, cornerPos, v2)) return null;
    cp.push(cornerHome);
  }
  if (new Set(cp).size !== 4 || new Set(ep).size !== 4) return null;
  return { cp, ep };
}

/** The last-layer state an algorithm solves exactly (no AUF before or after), or null if it isn't a PLL algorithm. */
export function exactStateOf(moves: readonly Move[]): LLState | null {
  return extractLL(applyMoves(solvedCube(), invertMoves(moves)));
}
