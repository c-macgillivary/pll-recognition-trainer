import { describe, expect, it } from 'vitest';
import { DEFAULT_AUF_KEYS, isAufMistake, keysFor, parseInput, type InputOptions } from './input';

const opts = (pre: boolean, post: boolean, instant = false): InputOptions => ({
  pre,
  post,
  keys: DEFAULT_AUF_KEYS,
  instant,
});
const none = opts(false, false);
const pre = opts(true, false);
const post = opts(false, true);
const both = opts(true, true);
const first = (raw: string, o: InputOptions) => parseInput(raw, o).answers[0];

describe('case names', () => {
  it('are read case-insensitively', () => {
    expect(first('Aa', none)).toMatchObject({ caseId: 'Aa', pre: 0, post: 0 });
    expect(first('gd', none)).toMatchObject({ caseId: 'Gd' });
    expect(first('f', none)).toMatchObject({ caseId: 'F' });
    expect(parseInput('g', none)).toMatchObject({ kind: 'partial', shown: { caseText: 'G' } });
    expect(parseInput('q', none).kind).toBe('invalid');
    expect(parseInput('ac', none).kind).toBe('invalid');
    // A complete name is never the start of another one.
    expect(parseInput('v', none).extendable).toBe(false);
  });

  it('reject AUF keys when no AUF is asked for', () => {
    expect(parseInput('aaj', none).kind).toBe('invalid');
    expect(parseInput('jga', none).kind).toBe('invalid');
  });
});

describe('AUF after the name', () => {
  it('reads single and double keys', () => {
    expect(first('aaj', post)).toMatchObject({ caseId: 'Aa', post: 1 });
    expect(first('gaf', post)).toMatchObject({ caseId: 'Ga', post: 3 });
    expect(first('gajj', post)).toMatchObject({ post: 2 });
    expect(first('gaff', post)).toMatchObject({ post: 2 });
    expect(first('gak', post)).toMatchObject({ post: 2 });
    expect(first('ff', post)).toMatchObject({ caseId: 'F', post: 3 });
    expect(first('jbj', post)).toMatchObject({ caseId: 'Jb', post: 1 });
    expect(parseInput('gafj', post).kind).toBe('invalid');
    expect(parseInput('jga', post).kind).toBe('invalid');
  });

  it('instant mode allows one key, so the answer is final', () => {
    expect(first('gaj', opts(false, true, true))).toMatchObject({ post: 1 });
    expect(parseInput('gaj', opts(false, true, true)).extendable).toBe(false);
    expect(parseInput('gajj', opts(false, true, true)).kind).toBe('invalid');
    expect(parseInput('gaj', post).extendable).toBe(true);
  });
});

describe('pre-AUF before the name', () => {
  it('reads keys before the case', () => {
    expect(first('jga', pre)).toMatchObject({ caseId: 'Ga', pre: 1 });
    expect(first('fga', pre)).toMatchObject({ caseId: 'Ga', pre: 3 });
    expect(first('kga', pre)).toMatchObject({ caseId: 'Ga', pre: 2 });
    expect(first('jjga', pre)).toMatchObject({ caseId: 'Ga', pre: 2 });
    expect(first('ga', pre)).toMatchObject({ caseId: 'Ga', pre: 0 });
    expect(parseInput('gaj', pre).kind).toBe('invalid');
  });

  it('handles the letters shared with J and F perms', () => {
    expect(first('ja', pre)).toMatchObject({ caseId: 'Ja', pre: 0 });
    expect(parseInput('ja', pre).extendable).toBe(true); // could become j + aa
    expect(first('jaa', pre)).toMatchObject({ caseId: 'Aa', pre: 1 });
    expect(first('jja', pre)).toMatchObject({ caseId: 'Ja', pre: 1 });
    expect(first('ff', pre)).toMatchObject({ caseId: 'F', pre: 3 });
    expect(first('jf', pre)).toMatchObject({ caseId: 'F', pre: 1 });
    expect(parseInput('j', pre)).toMatchObject({ kind: 'partial' });
  });
});

describe('both', () => {
  it('reads pre-AUF, case and AUF after', () => {
    expect(first('jgaf', both)).toMatchObject({ caseId: 'Ga', pre: 1, post: 3 });
    expect(first('kvjj', both)).toMatchObject({ caseId: 'V', pre: 2, post: 2 });
    expect(first('ffj', both)).toMatchObject({ caseId: 'F', pre: 3, post: 1 });
  });

  it('keeps every reading of an ambiguous F perm', () => {
    const p = parseInput('ff', both);
    expect(p.answers).toHaveLength(2);
    expect(p.answers).toContainEqual(expect.objectContaining({ caseId: 'F', pre: 0, post: 3 }));
    expect(p.answers).toContainEqual(expect.objectContaining({ caseId: 'F', pre: 3, post: 0 }));
    expect(p.answers[0]).toMatchObject({ pre: 0, post: 3 }); // case as early as possible
  });

  it('shows the reading so far', () => {
    expect(parseInput('jg', both).shown).toEqual({ pre: 1, caseText: 'G', post: null });
    expect(parseInput('jgaf', both).shown).toEqual({ pre: 1, caseText: 'Ga', post: 3 });
  });
});

describe('keysFor', () => {
  it('shows the keys to type', () => {
    expect(keysFor('Ga', null, null, DEFAULT_AUF_KEYS)).toBe('ga');
    expect(keysFor('Ga', 1, 3, DEFAULT_AUF_KEYS)).toBe('j ga f');
    expect(keysFor('Ga', 0, 2, DEFAULT_AUF_KEYS)).toBe('ga k');
    expect(keysFor('Ga', 2, null, { ...DEFAULT_AUF_KEYS, half: '' })).toBe('jj ga');
  });
});

describe('isAufMistake', () => {
  it('ignores letters that just don\'t continue a case name', () => {
    expect(isAufMistake('', 'x', both)).toBe(false);
    expect(isAufMistake('g', 'e', both)).toBe(false);
    expect(isAufMistake('j', 'x', both)).toBe(false);
    expect(isAufMistake('a', 'j', none)).toBe(false);
    expect(isAufMistake('ga', 'x', none)).toBe(false);
    expect(isAufMistake('ga', 'x', pre)).toBe(false);
  });

  it('flags wrong keys where an AUF goes', () => {
    expect(isAufMistake('ga', 'x', post)).toBe(true);
    expect(isAufMistake('gajj', 'j', post)).toBe(true);
    expect(isAufMistake('gaj', 'f', post)).toBe(true);
    expect(isAufMistake('jj', 'j', pre)).toBe(true);
    expect(isAufMistake('jj', 'k', both)).toBe(true);
  });
});

describe('letter-only answers', () => {
  const letter: InputOptions = { pre: false, post: false, keys: DEFAULT_AUF_KEYS, instant: false, letter: true };
  it('takes just the letter, complete at once', () => {
    expect(parseInput('g', letter)).toMatchObject({ kind: 'complete', extendable: false });
    expect(first('g', letter)).toMatchObject({ caseId: null, family: 'G' });
    expect(first('J', letter)).toMatchObject({ family: 'J' });
    expect(parseInput('ga', letter).kind).toBe('invalid');
    expect(parseInput('x', letter).kind).toBe('invalid');
    expect(keysFor('Gd', null, null, DEFAULT_AUF_KEYS, true)).toBe('g');
  });
});
