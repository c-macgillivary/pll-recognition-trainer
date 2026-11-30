import { describe, expect, it } from 'vitest';
import { asMisclickCorrect, averageOf, bestAverageOf, migrateAttempt, summarize, targetWeightsBy, type Attempt } from './stats';
import type { CaseId } from '../cube/pll';

let t = 0;
const att = (c: CaseId, ms: number, ok = true): Attempt => ({ t: t++, s: 1, c, ms, ok, m: 'r', ...(ok ? {} : { a: 'T' }) });

describe('averages', () => {
  it('trims best and worst and treats misses as DNF', () => {
    const xs = [att('T', 1000), att('T', 2000), att('T', 3000), att('T', 4000), att('T', 9000)];
    expect(averageOf(xs, 5)).toBe(3000);
    expect(averageOf([...xs.slice(0, 4), att('T', 500, false)], 5)).toBe(3000);
    expect(averageOf([...xs.slice(0, 3), att('T', 1, false), att('T', 1, false)], 5)).toBe(Infinity);
    expect(averageOf(xs.slice(0, 4), 5)).toBeNull();
  });

  it('finds the best average of n in a row', () => {
    const xs = [5000, 1000, 1000, 1000, 1000, 1000, 9000].map((ms) => att('T', ms));
    expect(bestAverageOf(xs, 5)).toBe(1000);
    expect(bestAverageOf(xs.slice(0, 4), 5)).toBeNull();
  });

  it('summarises streaks and accuracy', () => {
    const s = summarize([att('T', 1000), att('T', 1000, false), att('T', 800), att('T', 900)]);
    expect(s.accuracy).toBe(0.75);
    expect(s.streak).toBe(2);
    expect(s.best).toBe(800);
  });
});

describe('migrateAttempt', () => {
  it('turns the first version\'s AUF fields into pre-AUF fields', () => {
    expect(migrateAttempt({ t: 1, s: 1, c: 'T', ms: 900, ok: false, u: 1, ea: 1, aa: 3, m: 'r' })).toEqual({
      t: 1, s: 1, c: 'T', ms: 900, ok: false, q: 1, ep: 1, tp: 3, pw: 1, m: 'r',
    });
    expect(migrateAttempt({ t: 1, s: 1, c: 'T', ms: 900, ok: true, m: 'r' })).toEqual({ t: 1, s: 1, c: 'T', ms: 900, ok: true, m: 'r' });
  });
});

describe('targeted weights', () => {
  const targetWeights = (h: Attempt[], keys: CaseId[], aufMode: number, focus: number) =>
    targetWeightsBy(h, keys, (a) => a.c, aufMode, focus);
  const enabled: CaseId[] = ['T', 'Ga', 'Y', 'V'];
  const history = [
    ...Array.from({ length: 5 }, () => att('T', 900)),
    ...Array.from({ length: 5 }, () => att('Y', 1000)),
    ...Array.from({ length: 5 }, () => att('V', 2500)),
    att('Ga', 1200, false),
    att('Ga', 3000),
    att('Ga', 1500, false),
  ];

  it('favours slow and missed cases and sums to 1', () => {
    const w = targetWeights(history, enabled, 0, 2);
    expect(Object.values(w).reduce((a, b) => a + b, 0)).toBeCloseTo(1);
    expect(w.V).toBeGreaterThan(w.T);
    expect(w.Ga).toBeGreaterThan(w.V);
    expect(w.T).toBeGreaterThan(0);
  });

  it('treats unseen cases as hard', () => {
    const w = targetWeights(history, [...enabled, 'H'], 0, 2);
    expect(w.H).toBeGreaterThan(w.Y);
  });

  it('flattens out with low focus', () => {
    const strong = targetWeights(history, enabled, 0, 4);
    const weak = targetWeights(history, enabled, 0, 0.5);
    expect(strong.Ga / strong.T).toBeGreaterThan(weak.Ga / weak.T);
  });
});

describe('misclicks', () => {
  it('turn a wrong answer into a correct one with the same time and angle', () => {
    const wrong: Attempt = { t: 5, s: 1, c: 'Ga', ms: 1234, ok: false, m: 't', v: 'x', q: 3, ep: 1, tp: 2, eu: 3, tu: 0, pw: 1, uw: 1, a: 'Gb' };
    expect(asMisclickCorrect(wrong)).toEqual({ t: 5, s: 1, c: 'Ga', ms: 1234, ok: true, m: 't', v: 'x', q: 3, ep: 1, tp: 1, eu: 3, tu: 3 });
  });
});
