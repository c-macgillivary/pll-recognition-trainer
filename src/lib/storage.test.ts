import { describe, expect, it } from 'vitest';
import { backupFileName, makeBackup, mergeAttempts, parseBackup } from './storage';
import { DEFAULT_SETTINGS } from './settings';
import type { Attempt } from './stats';

const att = (t: number, c: Attempt['c'] = 'T', ms = 1000): Attempt => ({ t, s: 1, c, ms, ok: true, m: 'r' });

describe('export files', () => {
  it('can hold settings, stats or both', () => {
    const settings = { ...DEFAULT_SETTINGS, preAuf: true, algs: { T: ["R U R' U' R' F R2 U' R' U' R U R' F'"] } };
    const both = parseBackup(JSON.stringify(makeBackup({ settings, attempts: [att(1)] })));
    expect(both.settings).toEqual(settings);
    expect(both.attempts).toHaveLength(1);

    const onlySettings = parseBackup(JSON.stringify(makeBackup({ settings })));
    expect(onlySettings.attempts).toBeNull();
    expect(onlySettings.settings?.algs.T).toHaveLength(1);

    const onlyStats = parseBackup(JSON.stringify(makeBackup({ attempts: [att(1), att(2)] })));
    expect(onlyStats.settings).toBeNull();
    expect(onlyStats.attempts).toHaveLength(2);
  });

  it('names files by what is in them', () => {
    const b = makeBackup({ attempts: [] });
    expect(backupFileName(b)).toMatch(/^pll-trainer-stats-\d{4}-\d{2}-\d{2}\.json$/);
    expect(backupFileName(makeBackup({ settings: DEFAULT_SETTINGS }))).toMatch(/settings/);
    expect(backupFileName(makeBackup({ settings: DEFAULT_SETTINGS, attempts: [] }))).toMatch(/backup/);
  });

  it('reads files from the first version (settings and stats, old AUF fields)', () => {
    const old = { app: 'pll-trainer', version: 1, exportedAt: 'x', settings: {}, attempts: [{ t: 1, s: 1, c: 'T', ms: 9, ok: true, u: 1, ea: 0, aa: 0, m: 'r' }] };
    const parsed = parseBackup(JSON.stringify(old));
    expect(parsed.settings).not.toBeNull();
    expect(parsed.attempts?.[0]).toMatchObject({ q: 1, ep: 0, tp: 0 });
  });

  it('rejects other files', () => {
    expect(() => parseBackup('not json')).toThrow();
    expect(() => parseBackup('{"hello":1}')).toThrow();
    expect(() => parseBackup('{"app":"pll-trainer"}')).toThrow();
  });
});

describe('mergeAttempts', () => {
  it('adds new answers in time order and skips duplicates', () => {
    const current = [att(1), att(5)];
    const { attempts, added } = mergeAttempts(current, [att(5), att(3, 'Ga'), att(3, 'Ga')]);
    expect(added).toBe(1);
    expect(attempts.map((a) => a.t)).toEqual([1, 3, 5]);
  });
});
