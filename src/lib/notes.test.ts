import { describe, expect, it } from 'vitest';
import { mergeNotes, noteCount, sameNotes, sanitizeNotes } from './notes';
import { mergeSnapshots } from '../sync/merge';
import { decodeSnapshot, encodeSnapshot } from '../sync/encode';
import { DEFAULT_SETTINGS } from './settings';

describe('notes', () => {
  it('keeps only well-formed notes for real cases', () => {
    expect(sanitizeNotes({ T: { text: 'bar on left', at: 5 }, Q: { text: 'x', at: 1 }, Y: { text: 3, at: 1 } })).toEqual({
      T: { text: 'bar on left', at: 5 },
    });
    expect(sanitizeNotes('nope')).toEqual({});
  });

  it('merge case by case, the newer edit winning (including clearing a note)', () => {
    const a = { T: { text: 'old', at: 1 }, Y: { text: 'mine', at: 9 } };
    const b = { T: { text: 'new', at: 2 }, Y: { text: '', at: 3 }, H: { text: 'theirs', at: 4 } };
    expect(mergeNotes(a, b)).toEqual({ T: { text: 'new', at: 2 }, Y: { text: 'mine', at: 9 }, H: { text: 'theirs', at: 4 } });
    expect(mergeNotes({ T: { text: 'kept', at: 5 } }, { T: { text: '', at: 6 } })).toEqual({ T: { text: '', at: 6 } });
    expect(noteCount({ T: { text: '  ', at: 1 }, H: { text: 'x', at: 1 } })).toBe(1);
  });

  it('are shared by phones and computers through the cloud copy', async () => {
    const base = { settings: DEFAULT_SETTINGS, attempts: [], settingsAt: 0, resetAt: 0 };
    const fromDesktop = await encodeSnapshot({ ...base, notes: { T: { text: 'desk', at: 1 } } }, 'desktop');
    const onPhone = await decodeSnapshot(fromDesktop, 'mobile');
    expect(onPhone.snapshot.notes).toEqual({ T: { text: 'desk', at: 1 } });
    const merged = mergeSnapshots({ ...base, notes: { H: { text: 'phone', at: 2 } } }, onPhone.snapshot);
    expect(sameNotes(merged.notes, { T: { text: 'desk', at: 1 }, H: { text: 'phone', at: 2 } })).toBe(true);
  });
});
