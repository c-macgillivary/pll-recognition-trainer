import { mod4, type LLState } from './pll';

type Vec3 = readonly [number, number, number];

export type ColorKey = 'W' | 'Y' | 'G' | 'B' | 'R' | 'O';
export const COLOR_KEYS: readonly ColorKey[] = ['W', 'Y', 'G', 'B', 'R', 'O'];

export const COLOR_NAMES: Record<ColorKey, string> = {
  W: 'White',
  Y: 'Yellow',
  G: 'Green',
  B: 'Blue',
  R: 'Red',
  O: 'Orange',
};

export const DEFAULT_COLORS: Record<ColorKey, string> = {
  W: '#ffffff',
  Y: '#ffd500',
  G: '#00a05a',
  B: '#0b5bd3',
  R: '#d0172f',
  O: '#ff7a00',
};

/** Western colour scheme, as the cube sits in WCA scrambling orientation (white top, green front, red right). */
const VEC: Record<ColorKey, Vec3> = {
  W: [0, 1, 0],
  Y: [0, -1, 0],
  G: [0, 0, 1],
  B: [0, 0, -1],
  R: [1, 0, 0],
  O: [-1, 0, 0],
};

const colorOfVec = (v: Vec3): ColorKey =>
  COLOR_KEYS.find((k) => VEC[k][0] === v[0] && VEC[k][1] === v[1] && VEC[k][2] === v[2])!;

const crossVec = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

export const opposite = (c: ColorKey): ColorKey => colorOfVec(VEC[c].map((v) => -v) as unknown as Vec3);

export const adjacentColors = (c: ColorKey): ColorKey[] =>
  COLOR_KEYS.filter((k) => k !== c && k !== opposite(c));

/** Colours of the faces in the current frame. sides is indexed by side direction: F, L, B, R. */
export interface Orientation {
  up: ColorKey;
  down: ColorKey;
  sides: [ColorKey, ColorKey, ColorKey, ColorKey];
}

export function orientation(up: ColorKey, front: ColorKey): Orientation {
  // right = up x front for a right-handed frame (x right, y up, z towards the viewer).
  const right = colorOfVec(crossVec(VEC[up], VEC[front]));
  return { up, down: opposite(up), sides: [front, opposite(right), opposite(front), right] };
}

export function randomOrientation(crossColors: readonly ColorKey[], rand: () => number = Math.random): Orientation {
  const pool = crossColors.length ? crossColors : (['W'] as ColorKey[]);
  const down = pool[Math.floor(rand() * pool.length)];
  const up = opposite(down);
  const fronts = adjacentColors(up);
  return orientation(up, fronts[Math.floor(rand() * fronts.length)]);
}

/**
 * Last-layer sticker colours on side `d` (0 F, 1 L, 2 B, 3 R), left to right as seen
 * when looking straight at that face.
 */
export function topRow(ll: LLState, o: Orientation, d: number): [ColorKey, ColorKey, ColorKey] {
  const s = o.sides;
  return [s[ll.cp[mod4(d)]], s[ll.ep[mod4(d)]], s[mod4(ll.cp[mod4(d - 1)] + 1)]];
}
