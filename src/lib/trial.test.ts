import { describe, expect, it } from 'vitest';
import { CASE_IDS, CASES, makeState, type CaseId, type LLState } from '../cube/pll';
import { analyseAlg } from '../cube/algs';
import { orientation } from '../cube/colors';
import { GROUPS, groupOf, viewKey, viewOf } from '../cube/recognition';
import { expectedFor, generateTrial, judge, perAlg, representative, scaleVariation, solutionFor, viewOptions, viewProbabilities, type Trial } from './trial';
import { defaultSettings, misclickKeyWorks, sanitizeSettings } from './settings';
import type { Attempt } from './stats';
import type { Answer } from './input';

function trial(caseId: CaseId, x: number, y: number, pre: boolean, post: boolean, exacts?: LLState[]): Trial {
  const ex = exacts ?? [CASES[caseId].exact];
  const ll = makeState(ex[0], x, y);
  const pattern = viewOf(ll, [0, 3]);
  return {
    id: 1, caseId, ll, orient: orientation('Y', 'G'), exacts: ex, algs: ex.map(() => ''),
    expected: expectedFor(ll, ex), pre, post, letter: false, view: 'FR',
    pattern, patternKey: viewKey(pattern), group: groupOf(pattern).group,
  };
}
const ans = (caseId: CaseId, pre: number, post: number): Answer => ({ caseId, family: caseId[0], pre, post, preKeys: '', postKeys: '' });
const exactOf = (alg: string) => {
  const info = analyseAlg(alg);
  if (!info.ok) throw new Error(info.error);
  return info.exact;
};

describe('judge', () => {
  it('checks only what was asked for', () => {
    const t = trial('Ga', 1, 3, false, false);
    expect(judge(t, ans('Ga', 0, 0)).ok).toBe(true);
    expect(judge(t, ans('Gb', 0, 0))).toMatchObject({ ok: false, caseOk: false });
    expect(judge(t, null).ok).toBe(false);
  });

  it('pre-AUF', () => {
    const t = trial('Ga', 1, 3, true, false);
    expect(judge(t, ans('Ga', 1, 0)).ok).toBe(true);
    expect(judge(t, ans('Ga', 3, 0))).toMatchObject({ ok: false, caseOk: true, preOk: false });
  });

  it('AUF after', () => {
    const t = trial('Ga', 1, 3, false, true);
    expect(judge(t, ans('Ga', 0, 3)).ok).toBe(true);
    expect(judge(t, ans('Ga', 0, 1))).toMatchObject({ ok: false, postOk: false });
  });

  it('both: the pair has to match', () => {
    const t = trial('Ga', 1, 3, true, true);
    expect(judge(t, ans('Ga', 1, 3)).ok).toBe(true);
    expect(judge(t, ans('Ga', 1, 1))).toMatchObject({ ok: false, preOk: true, postOk: false });
    expect(judge(t, ans('Ga', 3, 3))).toMatchObject({ ok: false, preOk: false, postOk: true });
  });

  it('symmetric cases: H accepts any angle with its matching AUF after', () => {
    const t = trial('H', 0, 2, true, true);
    expect(t.expected.pre).toEqual([0, 1, 2, 3]);
    for (const p of t.expected.pairs) expect(judge(t, ans('H', p.pre, p.post)).ok).toBe(true);
    expect(judge(t, ans('H', 1, 2)).ok).toBe(false);
    // Typing only the AUF after assumes no pre-AUF for H.
    const p = trial('H', 0, 2, false, true);
    expect(p.expected.post).toEqual([2]);
    expect(representative(p.expected)).toMatchObject({ pre: 0, post: 2 });
  });

  it('shows the solution for a valid pre-AUF that was given, or else the most efficient one', () => {
    const t = trial('H', 0, 2, true, true);
    const best = representative(t.expected);
    for (const p of t.expected.pairs) {
      // A valid pre-AUF (even with a wrong AUF after): its own AUF after is shown.
      expect(solutionFor(t, ans('H', p.pre, (p.post + 1) % 4))).toMatchObject({ pre: p.pre, post: p.post });
    }
    expect(solutionFor(t, null)).toEqual(best);
    const g = trial('Ga', 1, 3, true, true);
    // An invalid pre-AUF falls back to the most efficient solution.
    const wrongPre = [0, 1, 2, 3].find((n) => !g.expected.pre.includes(n))!;
    expect(solutionFor(g, ans('Ga', wrongPre, 0))).toEqual(representative(g.expected));
  });
});

describe('several algorithms for a case', () => {
  const front = "R U R' U' R' F R2 U' R' U' R U R' F'";
  const back = `y2 ${front}`;

  it('accepts the pre-AUF and AUF of any of them', () => {
    const exacts = [exactOf(front), exactOf(back)];
    // Shown needing U2 for the front algorithm, so nothing for the back one.
    const t = trial('T', 2, 0, true, true, exacts);
    expect(t.expected.pre.sort()).toEqual([0, 2]);
    const each = perAlg(t.expected, 2);
    expect(each.map((s) => s.pre)).toEqual([2, 0]);
    for (const s of each) expect(judge(t, ans('T', s.pre, s.post)).ok).toBe(true);
    // Mixing one algorithm's pre-AUF with the other's AUF is wrong.
    expect(judge(t, ans('T', 2, each[1].post)).ok).toBe(each[0].post === each[1].post);
    expect(representative(t.expected)).toMatchObject({ pre: 0, alg: 1 });
  });

  it('knows algorithms for the same angle can leave the U layer differently', () => {
    const short = exactOf("R U R' F' R U R' U' R' F R2 U' R'");
    const long = exactOf("R U R' F' R U R' U' R' F R2 U' R' U'");
    const t = trial('Jb', 0, 0, false, true, [long, short]);
    expect(t.expected.post.sort()).toEqual([0, 3]);
    expect(judge(t, ans('Jb', 0, 0)).ok).toBe(true);
    expect(judge(t, ans('Jb', 0, 3)).ok).toBe(true);
    expect(judge(t, ans('Jb', 0, 1)).ok).toBe(false);
  });
});

describe('settings migration', () => {
  it('turns the previous angle / ending settings into algorithms', () => {
    const s = sanitizeSettings({ angles: { T: 1 }, endAufs: { Jb: 3 } });
    expect(s.algs.T).toEqual([`U ${CASES.T.alg} U'`]);
    expect(s.algs.Jb).toEqual([`${CASES.Jb.alg} U`]);
    // Same meaning as before: angle 1 = the reference started one quarter turn round.
    // A state needing U before / U' after with the reference algorithm needs nothing with
    // the reference started from one quarter turn round (which is what angle 1 meant).
    const shown = makeState(CASES.T.exact, 1, 3);
    expect(expectedFor(shown, [CASES.T.exact]).pairs).toEqual([{ pre: 1, post: 3, alg: 0 }]);
    expect(expectedFor(shown, [exactOf(s.algs.T![0])]).pairs).toEqual([{ pre: 0, post: 0, alg: 0 }]);
    // Ending 3 meant "this algorithm leaves U'": the migrated algorithm adds the U back.
    const jb = makeState(CASES.Jb.exact, 0, 0);
    expect(expectedFor(jb, [exactOf(s.algs.Jb![0])]).pairs).toEqual([{ pre: 0, post: 3, alg: 0 }]);
  });
});

describe('letter-only judging', () => {
  it('only the letter has to match', () => {
    const t = { ...trial('Gd', 1, 0, false, false), letter: true };
    expect(judge(t, { caseId: null, family: 'G', pre: 0, post: 0, preKeys: '', postKeys: '' }).ok).toBe(true);
    expect(judge(t, { caseId: null, family: 'J', pre: 0, post: 0, preKeys: '', postKeys: '' }).ok).toBe(false);
  });
});

describe('practising recognition groups', () => {
  const base = sanitizeSettings({});

  it('only deals views from the chosen groups', () => {
    const s = { ...base, groups: ['bookends', 'double-bars'] as const } as unknown as typeof base;
    for (let i = 0; i < 200; i++) {
      const t = generateTrial(s, [], null);
      expect(['bookends', 'double-bars']).toContain(t.group);
    }
    expect(viewOptions(s)).toHaveLength(16);
  });

  it('targeted mode favours the views you miss within the group', () => {
    const s = { ...base, mode: 'targeted', groups: ['bookends'] } as unknown as typeof base;
    const opts = viewOptions(s);
    const hard = opts[0];
    const attempts = opts.flatMap((o, i) =>
      Array.from({ length: 4 }, (_, k) => ({
        t: i * 10 + k, s: 1, c: o.id, ms: 900, ok: o !== hard, v: o.key, m: 't' as const, ...(o === hard ? { a: 'T' } : {}),
      })),
    );
    const probs = viewProbabilities(s, attempts, null);
    const pHard = probs.find((v) => v.option.key === hard.key)!.p;
    for (const { option, p } of probs) if (option.key !== hard.key) expect(pHard).toBeGreaterThan(p * 3);
  });

  it('every view has the group it was dealt for', () => {
    const s = { ...base, groups: ['lone-lights'] } as unknown as typeof base;
    for (const o of viewOptions(s)) expect(o.group).toBe('lone-lights');
  });
});

describe('full name mode and group selection', () => {
  it('carries over the old letter-only setting', () => {
    expect(sanitizeSettings({}).fullNames).toBe(true);
    expect(sanitizeSettings({ letterOnly: true }).fullNames).toBe(false);
    expect(sanitizeSettings({ letterOnly: false }).fullNames).toBe(true);
    expect(sanitizeSettings({ fullNames: false, letterOnly: false }).fullNames).toBe(false);
  });

  it('asks for no AUFs without full names, and deals letter-only cases', () => {
    const s = { ...sanitizeSettings({}), fullNames: false, preAuf: true, postAuf: true };
    const t = generateTrial(s, [], null);
    expect(t).toMatchObject({ letter: true, pre: false, post: false });
  });

  it('treats no selected groups like all of them', () => {
    const none = { ...sanitizeSettings({}), groups: [] };
    expect(sanitizeSettings({ groups: [] }).groups).toEqual([]);
    expect(viewOptions(none)).toHaveLength(71);
  });
});

describe('which cases come up', () => {
  it('starts with every case, through recognition groups only', () => {
    const s = sanitizeSettings({});
    expect(s.groups).toEqual([]);
    expect(viewOptions(s)).toHaveLength(71);
    // Case choices from older versions are dropped: every case is in play.
    const old = sanitizeSettings({ enabledCases: ['T'], cases: ['Ua'] });
    expect('cases' in old || 'enabledCases' in old).toBe(false);
    expect(viewOptions(old)).toHaveLength(71);
  });

  it('carries over the old default of every group on as nothing picked', () => {
    const every = GROUPS.map((g) => g.id);
    expect(sanitizeSettings({ enabledCases: [...CASE_IDS], groups: every }).groups).toEqual([]);
    expect(sanitizeSettings({ enabledCases: [...CASE_IDS], groups: ['bookends'] }).groups).toEqual(['bookends']);
    // Newer settings keep every group on if that's what was picked.
    expect(sanitizeSettings({ groups: every }).groups).toEqual(every);
  });
});

describe('targeted mode', () => {
  const s = { ...sanitizeSettings({}), mode: 'targeted' as const };
  const options = viewOptions(s);
  const tViews = options.filter((o) => o.id === 'T');
  // Every view answered a few times; T from one particular angle is slow.
  let t = 0;
  const attempts: Attempt[] = options.flatMap((o) =>
    [0, 1, 2].map(() => ({ t: t++, s: 1, c: o.id, ms: o.key === tViews[0].key ? 3000 : 800, ok: true, v: o.key, m: 'r' as const })),
  );

  it('tracks each angle of a case on its own', () => {
    expect(tViews.length).toBeGreaterThan(1);
    const probs = viewProbabilities(s, attempts, null);
    const p = (key: string) => probs.find((v) => v.option.key === key)!.p;
    for (const o of tViews.slice(1)) expect(p(tViews[0].key)).toBeGreaterThan(3 * p(o.key));
  });

  it('deals that slow angle most often, without picking groups', () => {
    let n = 0;
    let seed = 1;
    const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    for (let i = 0; i < 400; i++) if (generateTrial(s, attempts, null, rand).patternKey === tViews[0].key) n++;
    // A plain view would come up about 400 / 71 ≈ 6 times.
    expect(n).toBeGreaterThan(20);
  });
});

describe('cube picture variation', () => {
  it('is off by default, and stays small', () => {
    expect(sanitizeSettings({}).varyCube).toBe(false);
    expect(sanitizeSettings({ varyCube: true }).varyCube).toBe(true);
    for (let i = 0; i < 200; i++) {
      const v = generateTrial(sanitizeSettings({}), [], null).variation!;
      expect(Math.abs(v.yaw)).toBeLessThanOrEqual(6);
      expect(Math.abs(v.pitch)).toBeLessThanOrEqual(4);
      expect(Math.abs(v.roll)).toBeLessThanOrEqual(6);
      // Shifted a little: at most an eighth of a sticker.
      expect(Math.abs(v.x)).toBeLessThanOrEqual(0.12 + 1e-9);
      expect(Math.abs(v.y)).toBeLessThanOrEqual(0.1 + 1e-9);
    }
  });

  it('scales with the amount setting, kept in range', () => {
    expect(sanitizeSettings({}).varyAmount).toBe(1);
    expect(sanitizeSettings({ varyAmount: 2.5 }).varyAmount).toBe(2.5);
    expect(sanitizeSettings({ varyAmount: 10 }).varyAmount).toBe(3);
    expect(sanitizeSettings({ varyAmount: 0 }).varyAmount).toBe(0.5);
    expect(scaleVariation({ yaw: 2, pitch: -1, roll: 3, x: 0.1, y: -0.05 }, 2)).toEqual({ yaw: 4, pitch: -2, roll: 6, x: 0.2, y: -0.1 });
  });
});

describe('on-screen buttons', () => {
  it('are on by default on phones and tablets, with pictures only on computers', () => {
    expect(defaultSettings('mobile')).toMatchObject({ answerButtons: true, buttonImages: false });
    expect(defaultSettings('desktop')).toMatchObject({ answerButtons: false, buttonImages: true });
    expect(sanitizeSettings({}, 'mobile').answerButtons).toBe(true);
    expect(sanitizeSettings({}, 'desktop').answerButtons).toBe(false);
    // Full name mode on, no AUFs, everywhere.
    for (const p of ['mobile', 'desktop'] as const) expect(defaultSettings(p)).toMatchObject({ fullNames: true, preAuf: false, postAuf: false });
  });

  it('turn the AUFs off', () => {
    const s = sanitizeSettings({ answerButtons: true, preAuf: true, postAuf: true });
    expect(s).toMatchObject({ preAuf: false, postAuf: false });
    expect(generateTrial(s, [], null)).toMatchObject({ pre: false, post: false });
    expect(sanitizeSettings({ answerButtons: false, preAuf: true }).preAuf).toBe(true);
  });
});

describe('misclick setting', () => {
  it('is on by default and counts as correct', () => {
    expect(sanitizeSettings({})).toMatchObject({ misclick: true, misclickAs: 'correct' });
    expect(sanitizeSettings({ misclick: false, misclickAs: 'ignore' })).toMatchObject({ misclick: false, misclickAs: 'ignore' });
    expect(sanitizeSettings({ misclickAs: 'nope' }).misclickAs).toBe('correct');
  });

  it('uses M unless M has to be typed as an AUF key', () => {
    const s = sanitizeSettings({ aufKeys: { ccw: 'f', cw: 'm', half: 'k' } });
    expect(misclickKeyWorks({ ...s, afterMistake: 'key' })).toBe(true);
    expect(misclickKeyWorks({ ...s, afterMistake: 'retype' })).toBe(false);
    expect(misclickKeyWorks(sanitizeSettings({ afterMistake: 'retype' }))).toBe(true);
  });
});
