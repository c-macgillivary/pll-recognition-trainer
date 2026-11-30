import { describe, expect, it } from 'vitest';
import { mergeSnapshots, sameSnapshot, type Snapshot } from './merge';
import { decodeSnapshot, encodeSnapshot } from './encode';
import { DEFAULT_SETTINGS, defaultSettings } from '../lib/settings';
import type { Attempt } from '../lib/stats';

const att = (t: number, c: Attempt['c'] = 'T'): Attempt => ({ t, s: 1, c, ms: 1000 + t, ok: true, m: 'r' });
const snap = (attempts: Attempt[], extra: Partial<Snapshot> = {}): Snapshot => ({
  settings: DEFAULT_SETTINGS,
  attempts,
  notes: {},
  settingsAt: 0,
  resetAt: 0,
  ...extra,
});
const times = (s: Snapshot) => s.attempts.map((a) => a.t);

describe('mergeSnapshots', () => {
  it('uploads as-is when there is no cloud copy yet', () => {
    const local = snap([att(1)]);
    expect(mergeSnapshots(local, null)).toBe(local);
  });

  it('combines answers from two devices without duplicates', () => {
    expect(times(mergeSnapshots(snap([att(1), att(3)]), snap([att(2), att(3)])))).toEqual([1, 2, 3]);
  });

  it('newer settings win', () => {
    const mine = { ...DEFAULT_SETTINGS, preAuf: true };
    const theirs = { ...DEFAULT_SETTINGS, postAuf: true };
    expect(mergeSnapshots(snap([], { settings: mine, settingsAt: 20 }), snap([], { settings: theirs, settingsAt: 10 })).settings).toBe(mine);
    expect(mergeSnapshots(snap([], { settings: mine, settingsAt: 5 }), snap([], { settings: theirs, settingsAt: 10 })).settings).toBe(theirs);
  });

  it('clearing stats here removes them from the cloud too, but keeps newer answers', () => {
    const merged = mergeSnapshots(snap([att(120)], { resetAt: 100 }), snap([att(10), att(50), att(110)]));
    expect(times(merged)).toEqual([110, 120]);
    expect(merged.resetAt).toBe(100);
  });

  it('a clear on another device removes the old answers here', () => {
    const merged = mergeSnapshots(snap([att(10), att(50), att(130)]), snap([att(120)], { resetAt: 100 }));
    expect(times(merged)).toEqual([120, 130]);
  });

  it('replacing stats with an import keeps the imported (older) answers', () => {
    const imported = [att(1), att(2)];
    const merged = mergeSnapshots(snap(imported, { resetAt: 100 }), snap([att(10), att(50)]));
    expect(times(merged)).toEqual([1, 2]);
  });
});

describe('cloud encoding', () => {
  it('round-trips settings and stats through gzip', async () => {
    const s = snap(
      Array.from({ length: 3000 }, (_, i) => att(i, i % 2 ? 'Ga' : 'T')),
      { settings: { ...DEFAULT_SETTINGS, algs: { T: ["R U R' U'"] } }, settingsAt: 5, resetAt: 7 },
    );
    const stored = await encodeSnapshot(s);
    expect(stored.gz!.byteLength).toBeLessThan(60_000);
    const back = await decodeSnapshot(stored);
    expect(sameSnapshot(back.snapshot, s)).toBe(true);
    expect(back.other).toBeNull();
  });

  it('keeps phone and computer settings apart, sharing the stats', async () => {
    const desktopSettings = { ...defaultSettings('desktop'), cooldownMs: 500 };
    const phoneSettings = { ...defaultSettings('mobile'), cooldownMs: 2000 };
    const answers = [att(1, 'T'), att(2, 'Ga')];
    // A computer writes first, then a phone syncs with that copy.
    const fromDesktop = await encodeSnapshot(snap(answers, { settings: desktopSettings, settingsAt: 10 }), 'desktop');
    const onPhone = await decodeSnapshot(fromDesktop, 'mobile');
    // Nothing saved for phones yet: phone defaults, older than any change on the phone.
    expect(onPhone.snapshot.settings.answerButtons).toBe(true);
    expect(onPhone.snapshot.settingsAt).toBe(0);
    expect(onPhone.snapshot.attempts).toHaveLength(2);
    const merged = mergeSnapshots(snap(answers, { settings: phoneSettings, settingsAt: 20 }), onPhone.snapshot);
    expect(merged.settings).toBe(phoneSettings);
    const fromPhone = await encodeSnapshot(merged, 'mobile', onPhone.other);
    // Each kind of device reads back its own settings.
    const desk = await decodeSnapshot(fromPhone, 'desktop');
    const phone = await decodeSnapshot(fromPhone, 'mobile');
    expect(desk.snapshot.settings.cooldownMs).toBe(500);
    expect(desk.snapshot.settingsAt).toBe(10);
    expect(phone.snapshot.settings.cooldownMs).toBe(2000);
    expect(phone.snapshot.settingsAt).toBe(20);
    expect(fromPhone).toMatchObject({ settingsAt: 10, mobileSettingsAt: 20 });
  });
});
