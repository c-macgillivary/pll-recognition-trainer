import { describe, expect, it } from 'vitest';
import { analyseAlg, exactsFor, splitAlgs } from './algs';
import { CASES, aufPairs, makeState, preAufs } from './pll';

const ok = (alg: string) => {
  const info = analyseAlg(alg);
  if (!info.ok) throw new Error(info.error);
  return info;
};

describe('analyseAlg', () => {
  it('recognises the case of any algorithm', () => {
    expect(ok("R U R' U' R' F R2 U' R' U' R U R' F'").caseId).toBe('T');
    expect(ok("R U' R U R U R U' R' U' R2").caseId).toBe('Ua');
    expect(ok("R' U L' U2 R U' R' U2 R L").caseId).toBe('Ja');
    expect(ok("(R U R' F') (R U R' U') (R' F R2 U') R' U'").caseId).toBe('Jb');
  });

  it('tells apart the angle each algorithm starts from', () => {
    const t = CASES.T.exact;
    expect(preAufs(ok("R U R' U' R' F R2 U' R' U' R U R' F'").exact, t)).toEqual([0]);
    // The same algorithm done from the back of the cube.
    expect(preAufs(ok("y2 R U R' U' R' F R2 U' R' U' R U R' F'").exact, t)).toEqual([2]);
    expect(preAufs(ok("U R U R' U' R' F R2 U' R' U' R U R' F'").exact, t)).toEqual([1]);
  });

  it('tells apart how algorithms leave the U layer', () => {
    // Jb with and without the final U' solve the same case from the same angle,
    // but one needs a U' afterwards that the other already did.
    const short = ok("R U R' F' R U R' U' R' F R2 U' R'");
    const long = ok("R U R' F' R U R' U' R' F R2 U' R' U'");
    expect(short.leaves).toBe(3);
    expect(long.leaves).toBe(0);
    const s = makeState(long.exact, 0, 0);
    expect(aufPairs(s, long.exact)).toEqual([[0, 0]]);
    expect(aufPairs(s, short.exact)).toEqual([[0, 3]]);
  });

  it('explains bad input', () => {
    expect(analyseAlg('R U Q').ok).toBe(false);
    expect(analyseAlg("R U R' U R U2 R'").ok).toBe(false); // Sune: not a PLL
    expect(analyseAlg('U2').ok).toBe(false);
    expect(analyseAlg('').ok).toBe(false);
  });
});

describe('exactsFor', () => {
  it('uses the reference algorithm until the user adds valid ones', () => {
    expect(exactsFor({}, 'T')).toEqual([CASES.T.exact]);
    expect(exactsFor({ T: ['nonsense'] }, 'T')).toEqual([CASES.T.exact]);
    // An algorithm for another case doesn't count for this one.
    expect(exactsFor({ T: ["R U' R U R U R U' R' U' R2"] }, 'T')).toEqual([CASES.T.exact]);
    const two = exactsFor({ T: ["R U R' U' R' F R2 U' R' U' R U R' F'", "y2 R U R' U' R' F R2 U' R' U' R U R' F'"] }, 'T');
    expect(two).toHaveLength(2);
  });

  it('splits one algorithm per line', () => {
    expect(splitAlgs(" R U R'\n\n  y2 R U R' \n")).toEqual(["R U R'", "y2 R U R'"]);
  });
});
