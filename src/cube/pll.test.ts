import { describe, expect, it } from 'vitest';
import {
  aufPairs,
  CASE_GROUPS,
  CASE_IDS,
  CASES,
  identifyCase,
  isSolvedLL,
  makeState,
  mod4,
  normalize,
  preAufs,
  rotateCase,
  userExact,
  type CaseId,
  type LLState,
} from './pll';
import { orientation, topRow } from './colors';

function permutations(n: number): number[][] {
  if (n === 1) return [[0]];
  const out: number[][] = [];
  for (const p of permutations(n - 1)) {
    for (let i = 0; i <= p.length; i++) out.push([...p.slice(0, i), n - 1, ...p.slice(i)]);
  }
  return out;
}

function parity(p: number[]): number {
  let inv = 0;
  for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) if (p[i] > p[j]) inv++;
  return inv % 2;
}

const inverse = (s: LLState): LLState => {
  const cp = [0, 0, 0, 0];
  const ep = [0, 0, 0, 0];
  s.cp.forEach((h, p) => (cp[h] = p));
  s.ep.forEach((h, p) => (ep[h] = p));
  return { cp, ep };
};

// Left-right mirror: edge slot d -> -d, corner slot d (between sides d, d+1) -> -d-1.
const me = (d: number) => mod4(-d);
const mc = (d: number) => mod4(-d - 1);
const mirror = (s: LLState): LLState => {
  const cp = [0, 0, 0, 0];
  const ep = [0, 0, 0, 0];
  s.cp.forEach((h, p) => (cp[mc(p)] = mc(h)));
  s.ep.forEach((h, p) => (ep[me(p)] = me(h)));
  return { cp, ep };
};

const ll = (cp: string, ep: string): LLState => ({ cp: [...cp].map(Number), ep: [...ep].map(Number) });

describe('PLL table', () => {
  it('has the expected symmetry for every case', () => {
    const expectedSize: Partial<Record<CaseId, number>> = { H: 4, Na: 4, Nb: 4, E: 8, Z: 8 };
    for (const id of CASE_IDS) {
      expect(CASES[id].classSize, id).toBe(expectedSize[id] ?? 16);
      expect(isSolvedLL(CASES[id].exact), id).toBe(false);
    }
  });

  it('the 21 cases partition all 288 last-layer permutations', () => {
    const counts: Record<string, number> = {};
    let total = 0;
    for (const cp of permutations(4)) {
      for (const ep of permutations(4)) {
        if (parity(cp) !== parity(ep)) continue;
        total++;
        const s: LLState = { cp, ep };
        const matches = CASE_IDS.filter((id) => preAufs(s, CASES[id].exact).length > 0);
        const key = isSolvedLL(s) ? 'solved' : matches.length === 1 ? matches[0] : `bad:${matches.join(',')}`;
        if (key === 'solved') expect(matches).toEqual([]);
        counts[key] = (counts[key] ?? 0) + 1;
      }
    }
    expect(total).toBe(288);
    expect(counts.solved).toBe(4);
    for (const id of CASE_IDS) expect(counts[id], id).toBe(CASES[id].classSize);
  });

  it('normalises to the usual diagrams (fewest moving pieces, G perm blocks still)', () => {
    const diagrams: Record<CaseId, LLState> = {
      Aa: ll('0231', '0123'), Ab: ll('0312', '0123'), E: ll('1032', '0123'), F: ll('0132', '2103'),
      Ga: ll('1203', '0312'), Gb: ll('3021', '1203'), Gc: ll('3021', '1320'), Gd: ll('1203', '2013'),
      H: ll('0123', '2301'), Ja: ll('0132', '0132'), Jb: ll('0132', '3120'), Na: ll('2103', '0321'),
      Nb: ll('0321', '0321'), Ra: ll('0132', '0213'), Rb: ll('0132', '1023'), T: ll('0132', '0321'),
      Ua: ll('0123', '3021'), Ub: ll('0123', '1320'), V: ll('0321', '0132'), Y: ll('0321', '0213'),
      Z: ll('0123', '1032'),
    };
    for (const id of CASE_IDS) {
      const n = normalize(CASES[id].exact);
      expect(n, id).toEqual(diagrams[id]);
      // Same case, same angle: only the alignment of the layer changed.
      expect(preAufs(n, CASES[id].exact), id).toContain(0);
    }
  });

  it('inverse pairs match', () => {
    const inv: Record<CaseId, CaseId> = {
      Aa: 'Ab', Ab: 'Aa', Ga: 'Gb', Gb: 'Ga', Gc: 'Gd', Gd: 'Gc', Ua: 'Ub', Ub: 'Ua',
      E: 'E', F: 'F', H: 'H', Ja: 'Ja', Jb: 'Jb', Na: 'Na', Nb: 'Nb', Ra: 'Ra', Rb: 'Rb',
      T: 'T', V: 'V', Y: 'Y', Z: 'Z',
    };
    for (const id of CASE_IDS) expect(identifyCase(inverse(CASES[id].exact))?.id, id).toBe(inv[id]);
  });

  it('mirror pairs match', () => {
    const mir: Record<CaseId, CaseId> = {
      Aa: 'Ab', Ab: 'Aa', Ga: 'Gc', Gc: 'Ga', Gb: 'Gd', Gd: 'Gb', Ja: 'Jb', Jb: 'Ja',
      Na: 'Nb', Nb: 'Na', Ra: 'Rb', Rb: 'Ra', Ua: 'Ub', Ub: 'Ua',
      E: 'E', F: 'F', H: 'H', T: 'T', V: 'V', Y: 'Y', Z: 'Z',
    };
    for (const id of CASE_IDS) expect(identifyCase(mirror(CASES[id].exact))?.id, id).toBe(mir[id]);
  });

  it('reference angles look like the usual diagrams', () => {
    const o = orientation('Y', 'G');
    const row = (id: CaseId, d: number) => topRow(normalize(CASES[id].exact), o, d);
    // T: headlights on the left.
    const tl = row('T', 1);
    expect(tl[0]).toBe(tl[2]);
    expect(tl[1]).not.toBe(tl[0]);
    // U perms: solved bar at the back; Ua cycles anticlockwise, Ub clockwise (seen from above).
    for (const id of ['Ua', 'Ub'] as const) expect(new Set(row(id, 2)).size, id).toBe(1);
    // F perm: full bar on the left.
    expect(new Set(row('F', 1)).size).toBe(1);
    // V: a solved corner with both its edges (1x2x2 block). Y: no such block.
    const hasBlock = (s: LLState) =>
      [0, 1, 2, 3].some((d) => s.cp[d] === d && s.ep[d] === d && s.ep[(d + 1) % 4] === (d + 1) % 4);
    expect(hasBlock(normalize(CASES.V.exact))).toBe(true);
    expect(hasBlock(normalize(CASES.Y.exact))).toBe(false);
  });
});

describe('AUFs', () => {
  it('doing the pre-AUF, the algorithm, then the AUF after solves the cube', () => {
    for (const id of CASE_IDS) {
      for (let angle = 0; angle < 4; angle++) {
        for (let end = 0; end < 4; end++) {
          const exact = userExact(id, angle, end);
          for (let x = 0; x < 4; x++) {
            for (let y = 0; y < 4; y++) {
              const pairs = aufPairs(makeState(exact, x, y), exact);
              expect(pairs).toContainEqual([x, y]);
              expect(pairs.length).toBe(CASES[id].symmetry.length);
            }
          }
        }
      }
    }
  });

  it('the angle only moves the pre-AUF; the ending only moves the AUF after', () => {
    for (const id of CASE_IDS) {
      const ref = CASES[id].exact;
      const s = makeState(ref, 1, 3);
      expect(aufPairs(s, ref)).toContainEqual([1, 3]);
      // Starting from one side further round means one less quarter turn before.
      expect(aufPairs(s, userExact(id, 1, 0))).toContainEqual([0, 0]);
      // An algorithm that itself leaves an extra U at the end: U' after becomes no AUF.
      expect(aufPairs(s, userExact(id, 0, 1))).toContainEqual([1, 0]);
    }
  });

  it('known symmetric cases', () => {
    // H: any pre-AUF works, each with its own AUF after.
    const h = makeState(CASES.H.exact, 0, 2);
    expect(aufPairs(h, CASES.H.exact).map(([x, y]) => mod4(x + y))).toEqual([2, 2, 2, 2]);
    // Z: none or U2 before.
    expect(preAufs(makeState(CASES.Z.exact, 0, 0), CASES.Z.exact)).toEqual([0, 2]);
    expect(preAufs(rotateCase(CASES.T.exact, 1), CASES.T.exact)).toEqual([1]);
  });

});

describe('case categories', () => {
  /** What happens to the corners, judged at whichever AUF makes it clearest. */
  function category(id: CaseId): string {
    const states = [0, 1, 2, 3].map((y) => makeState(CASES[id].exact, 0, y));
    const placed = (p: number[]) => p.filter((home, slot) => home === slot).length;
    if (states.some((s) => placed(s.cp) === 4)) return 'Edges only';
    if (states.some((s) => placed(s.ep) === 4)) return 'Corners only';
    // Otherwise there's an AUF where exactly two corners are swapped: next to each other or diagonal.
    const s = states.find((st) => placed(st.cp) === 2)!;
    const [a, b] = s.cp.flatMap((home, slot) => (home === slot ? [] : [slot]));
    return mod4(b - a) === 2 ? 'Diagonal swap' : 'Adjacent swap';
  }

  it('put every case in exactly one category, matching what its corners do', () => {
    const seen = CASE_GROUPS.flatMap((g) => g.ids);
    expect([...seen].sort()).toEqual([...CASE_IDS].sort());
    for (const g of CASE_GROUPS) for (const id of g.ids) expect(category(id), id).toBe(g.label);
  });
});
