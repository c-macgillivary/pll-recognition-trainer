import { describe, expect, it } from 'vitest';
import { applyMoves, exactStateOf, isSolved, parseAlg, solvedCube, stickerAt, type Vec3 } from './sim';
import { CASE_IDS, CASES, REFERENCE_ALGS } from './pll';

const FACE = { U: 0, D: 1, F: 2, B: 3, L: 4, R: 5 };
const center = (state: number[], n: Vec3) => stickerAt(state, n, n);
const after = (alg: string) => applyMoves(solvedCube(), parseAlg(alg));

describe('parseAlg', () => {
  it('reads common notation', () => {
    expect(parseAlg("R U R' U'")).toEqual([
      { base: 'R', amount: 1 },
      { base: 'U', amount: 1 },
      { base: 'R', amount: -1 },
      { base: 'U', amount: -1 },
    ]);
    expect(parseAlg("Rw2' x' (M2 U)")).toEqual([
      { base: 'r', amount: -2 },
      { base: 'x', amount: -1 },
      { base: 'M', amount: 2 },
      { base: 'U', amount: 1 },
    ]);
    expect(parseAlg("RUR'U'")).toHaveLength(4);
    expect(parseAlg("R'2")).toEqual([{ base: 'R', amount: -2 }]);
  });

  it('rejects junk', () => {
    expect(() => parseAlg('R Q')).toThrow();
    expect(() => parseAlg('(R U)2')).toThrow();
  });
});

describe('moves', () => {
  it('every move has order 4', () => {
    for (const m of ['U', 'D', 'L', 'R', 'F', 'B', 'M', 'E', 'S', 'x', 'y', 'z', 'r', 'l', 'u', 'd', 'f', 'b']) {
      expect(isSolved(after(`${m} ${m} ${m} ${m}`))).toBe(true);
      // A whole-cube rotation leaves the cube solved; every other move scrambles it.
      expect(isSolved(after(m))).toBe('xyz'.includes(m));
    }
  });

  it('turn in the right directions', () => {
    for (const x of [-1, 0, 1]) expect(stickerAt(after('U'), [x, 1, 1], [0, 0, 1])).toBe(FACE.R);
    for (const z of [-1, 0, 1]) expect(stickerAt(after('R'), [1, 1, z], [0, 1, 0])).toBe(FACE.F);
    for (const y of [-1, 0, 1]) expect(stickerAt(after('F'), [1, y, 1], [1, 0, 0])).toBe(FACE.U);
    expect(center(after('x'), [0, 1, 0])).toBe(FACE.F); // x follows R
    expect(center(after('y'), [0, 0, 1])).toBe(FACE.R); // y follows U
    expect(center(after('z'), [1, 0, 0])).toBe(FACE.U); // z follows F
    expect(center(after('M'), [0, 0, 1])).toBe(FACE.U); // M follows L
    expect(center(after('E'), [1, 0, 0])).toBe(FACE.F); // E follows D
    expect(center(after('S'), [1, 0, 0])).toBe(FACE.U); // S follows F
  });

  it('wide moves equal face turn plus slice', () => {
    expect(after('r')).toEqual(after("R M'"));
    expect(after('l')).toEqual(after('L M'));
    expect(after('u')).toEqual(after("U E'"));
    expect(after('d')).toEqual(after('D E'));
    expect(after('f')).toEqual(after('F S'));
    expect(after('b')).toEqual(after("B S'"));
  });
});

describe('the hard-coded table', () => {
  it('matches a full simulation of every reference algorithm', () => {
    for (const id of CASE_IDS) expect(exactStateOf(parseAlg(REFERENCE_ALGS[id])), id).toEqual(CASES[id].exact);
  });
});
