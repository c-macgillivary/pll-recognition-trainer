/**
 * Last-layer model for PLL.
 *
 * A PLL state is just a permutation of the 4 last-layer corners and 4 edges (orientation is
 * always solved). Slots are numbered by side, going clockwise when seen from above:
 *   edges:   0 = UF, 1 = UL, 2 = UB, 3 = UR
 *   corners: 0 = UFL, 1 = UBL, 2 = UBR, 3 = UFR   (corner d sits between sides d and d+1)
 * cp[i] / ep[i] hold the *home* slot of the piece currently in slot i, where "home" is
 * relative to the centres / first two layers.
 *
 * The 21 cases are hard-coded below. Every one of the 288 last-layer states is one of them
 * combined with a pre-AUF (the U turn before the algorithm) and an AUF after it.
 */

export interface LLState {
  cp: number[];
  ep: number[];
}

export const CASE_IDS = [
  'Aa', 'Ab', 'E', 'F', 'Ga', 'Gb', 'Gc', 'Gd', 'H', 'Ja', 'Jb',
  'Na', 'Nb', 'Ra', 'Rb', 'T', 'Ua', 'Ub', 'V', 'Y', 'Z',
] as const;
export type CaseId = (typeof CASE_IDS)[number];

export const isCaseId = (s: string): s is CaseId => (CASE_IDS as readonly string[]).includes(s);

const ll = (cp: string, ep: string): LLState => ({ cp: [...cp].map(Number), ep: [...ep].map(Number) });

/**
 * The exact state each reference algorithm below solves: no AUF before it and none after it.
 * (Worked out once with a full cube simulation of those algorithms.) The AUF after an
 * algorithm depends on the algorithm, so these are kept exact; `normalize` gives the usual
 * diagram for drawing.
 */
const EXACT: Record<CaseId, LLState> = {
  Aa: ll('0231', '0123'),
  Ab: ll('0312', '0123'),
  E: ll('1032', '0123'),
  F: ll('0132', '2103'),
  Ga: ll('0132', '3201'),
  Gb: ll('0132', '2310'),
  Gc: ll('0132', '2031'),
  Gd: ll('0132', '1302'),
  H: ll('0123', '2301'),
  Ja: ll('0132', '0132'),
  Jb: ll('1203', '0231'),
  Na: ll('2103', '0321'),
  Nb: ll('0321', '0321'),
  Ra: ll('1203', '1320'),
  Rb: ll('3021', '0312'),
  T: ll('0132', '0321'),
  Ua: ll('0123', '3021'),
  Ub: ll('0123', '1320'),
  V: ll('0321', '0132'),
  Y: ll('0321', '0213'),
  Z: ll('1230', '2103'),
};

/** Reference algorithms (the common ones on jperm.net). */
export const REFERENCE_ALGS: Record<CaseId, string> = {
  Aa: "x R' U R' D2 R U' R' D2 R2 x'",
  Ab: "x R2' D2 R U R' D2 R U' R x'",
  E: "x' R U' R' D R U R' D' R U R' D R U' R' D' x",
  F: "R' U' F' R U R' U' R' F R2 U' R' U' R U R' U R",
  Ga: "R2 U R' U R' U' R U' R2 U' D R' U R D'",
  Gb: "R' U' R U D' R2 U R' U R U' R U' R2 D",
  Gc: "R2 U' R U' R U R' U R2 U D' R U' R' D",
  Gd: "R U R' U' D R2 U' R U' R' U R' U R2 D'",
  H: 'M2 U M2 U2 M2 U M2',
  Ja: "x R2 F R F' R U2 r' U r U2 x'",
  Jb: "R U R' F' R U R' U' R' F R2 U' R'",
  Na: "R U R' U R U R' F' R U R' U' R' F R2 U' R' U2 R U' R'",
  Nb: "R' U R U' R' F' U' F R U R' F R' F' R U' R",
  Ra: "R U' R' U' R U R D R' U' R D' R' U2 R'",
  Rb: "R2 F R U R U' R' F' R U2 R' U2 R",
  T: "R U R' U' R' F R2 U' R' U' R U R' F'",
  Ua: "M2 U M U2 M' U M2",
  Ub: "M2 U' M U2 M' U' M2",
  V: "R' U R' U' y R' F' R2 U' R' U R' F R F",
  Y: "F R U' R' U' R U R' F' R U R' U' R' F R F'",
  Z: "M' U M2 U M2 U M' U2 M2",
};

export const CASE_GROUPS: { label: string; ids: CaseId[] }[] = [
  { label: 'Edges only', ids: ['H', 'Z', 'Ua', 'Ub'] },
  { label: 'Corners only', ids: ['Aa', 'Ab', 'E'] },
  { label: 'Adjacent swap', ids: ['T', 'F', 'Ja', 'Jb', 'Ra', 'Rb'] },
  { label: 'Diagonal swap', ids: ['V', 'Y', 'Na', 'Nb'] },
  { label: 'G perms', ids: ['Ga', 'Gb', 'Gc', 'Gd'] },
];

export const mod4 = (n: number) => ((n % 4) + 4) % 4;

/**
 * The state that needs pre-AUF U^x, then the algorithm that solves `c` exactly, then a final
 * AUF of U^y. (Scramble: U^-y, inverse algorithm, U^-x.)
 */
export function makeState(c: LLState, x: number, y: number): LLState {
  const at = (arr: number[], q: number) => mod4(arr[mod4(q + x)] + y);
  return {
    cp: [0, 1, 2, 3].map((q) => at(c.cp, q)),
    ep: [0, 1, 2, 3].map((q) => at(c.ep, q)),
  };
}

/** The same algorithm started from another side: the case turned `r` quarter turns. */
export const rotateCase = (c: LLState, r: number): LLState => makeState(c, r, -r);

/** Apply k clockwise U turns to the last layer. */
export const applyU = (s: LLState, k: number): LLState => makeState(s, -k, 0);

export const sameLL = (a: LLState, b: LLState) =>
  a.cp.every((v, i) => v === b.cp[i]) && a.ep.every((v, i) => v === b.ep[i]);

/**
 * Every [pre-AUF, AUF after] pair that solves `s` with the algorithm whose exact state is
 * `exact`. One pair for most cases; 2 for E and Z, 4 for H and N perms (any angle works,
 * with a matching AUF after).
 */
export function aufPairs(s: LLState, exact: LLState): [number, number][] {
  const out: [number, number][] = [];
  for (let x = 0; x < 4; x++) {
    const y = mod4(s.cp[0] - exact.cp[x]);
    if (sameLL(s, makeState(exact, x, y))) out.push([x, y]);
  }
  return out;
}

export const preAufs = (s: LLState, exact: LLState): number[] => aufPairs(s, exact).map((p) => p[0]);

const SOLVED: LLState = { cp: [0, 1, 2, 3], ep: [0, 1, 2, 3] };
export const isSolvedLL = (s: LLState) => preAufs(s, SOLVED).length > 0;

function lexLess(a: number[], b: number[]): boolean {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i];
  return false;
}

/**
 * Turn the whole layer so as few pieces as possible move, like PLL diagrams do. Ties go to
 * keeping a corner-edge block still (G perms), then to keeping corners still (H).
 */
export const normalize = (s: LLState): LLState => makeState(s, 0, -normalizeOffset(s));

/** The k for which `makeState(s, 0, -k)` is the diagram of `s` (see `normalize`). */
export function normalizeOffset(s: LLState): number {
  let best = 0;
  let bestScore: number[] | null = null;
  for (let k = 0; k < 4; k++) {
    const c = makeState(s, 0, -k);
    const movedCorners = c.cp.filter((h, p) => h !== p).length;
    const moved = movedCorners + c.ep.filter((h, p) => h !== p).length;
    let blocks = 0;
    c.cp.forEach((h, d) => {
      if (h !== d) return;
      if (c.ep[d] === d) blocks++;
      if (c.ep[(d + 1) % 4] === (d + 1) % 4) blocks++;
    });
    const score = [moved, -blocks, movedCorners];
    if (!bestScore || lexLess(score, bestScore)) {
      best = k;
      bestScore = score;
    }
  }
  return best;
}

export interface PllCase {
  id: CaseId;
  alg: string;
  /** Exact state the reference algorithm solves. */
  exact: LLState;
  /** Pre-AUFs equivalent to "none" because the case is symmetric: [0], [0, 2] or [0, 1, 2, 3]. */
  symmetry: number[];
  /** How many of the 288 last-layer states are this case (16, 8 or 4). */
  classSize: number;
}

export const CASES: Record<CaseId, PllCase> = Object.fromEntries(
  CASE_IDS.map((id) => {
    const exact = EXACT[id];
    const symmetry = preAufs(exact, exact);
    return [id, { id, alg: REFERENCE_ALGS[id], exact, symmetry, classSize: 16 / symmetry.length }];
  }),
) as Record<CaseId, PllCase>;

/**
 * Exact state solved by the user's algorithm for a case: the reference algorithm started
 * `angle` quarter turns away, where the user's algorithm leaves an AUF of `end` compared to it.
 */
export const userExact = (id: CaseId, angle: number, end: number): LLState =>
  makeState(rotateCase(CASES[id].exact, angle), 0, -end);

export function identifyCase(s: LLState): { id: CaseId; aufs: number[] } | null {
  for (const id of CASE_IDS) {
    const aufs = preAufs(s, CASES[id].exact);
    if (aufs.length) return { id, aufs };
  }
  return null;
}

export const AUF_PREFERENCE = [0, 1, 3, 2];
/** Quarter turns needed for an AUF. */
export const aufCost = (a: number) => [0, 1, 2, 1][mod4(a)];

/** The nicest representative of a set of equivalent AUFs: none, then U / U', then U2. */
export const pickAuf = (aufs: number[]) => AUF_PREFERENCE.find((a) => aufs.includes(a)) ?? aufs[0] ?? 0;

export const AUF_LABEL = ['none', 'U', 'U2', "U'"] as const;

/** Human description of a set of acceptable AUFs, e.g. "U", "U or U'", "any". */
export function describeAufs(aufs: number[]): string {
  if (aufs.length >= 4) return 'any';
  return AUF_PREFERENCE.filter((a) => aufs.includes(a))
    .map((a) => AUF_LABEL[a])
    .join(' or ');
}
