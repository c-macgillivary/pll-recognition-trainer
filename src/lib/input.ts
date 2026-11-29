import { AUF_LABEL, CASE_IDS, mod4, type CaseId } from '../cube/pll';

export interface AufKeys {
  /** Key for U' (default f). */
  ccw: string;
  /** Key for U (default j). */
  cw: string;
  /** Optional key for U2 (default k). Empty string disables it. */
  half: string;
}

export const DEFAULT_AUF_KEYS: AufKeys = { ccw: 'f', cw: 'j', half: 'k' };

export interface InputOptions {
  /** Pre-AUF typed before the case name. */
  pre: boolean;
  /** AUF after the algorithm, typed after the case name. */
  post: boolean;
  keys: AufKeys;
  /** The AUF typed after the name is a single key (no double taps), so it can submit at once. */
  instant: boolean;
  /** Answer with just the letter (G, J...): no AUFs. */
  letter?: boolean;
}

/** One complete reading of the typed text. */
export interface Answer {
  /** The case typed, or null when only the letter is typed (full name mode off). */
  caseId: CaseId | null;
  /** The case's letter (A, G, J...). */
  family: string;
  pre: number;
  post: number;
  preKeys: string;
  postKeys: string;
}

interface Entry {
  text: string;
  preLen: number;
  caseLen: number;
  answer: Answer;
}

interface Token {
  text: string;
  value: number;
}

function aufTokens(keys: AufKeys, singleKey: boolean): Token[] {
  const t: Token[] = [
    { text: '', value: 0 },
    { text: keys.cw, value: 1 },
    { text: keys.ccw, value: 3 },
  ];
  if (keys.half) t.push({ text: keys.half, value: 2 });
  if (!singleKey) t.push({ text: keys.cw + keys.cw, value: 2 }, { text: keys.ccw + keys.ccw, value: 2 });
  return t;
}

const NONE: Token[] = [{ text: '', value: 0 }];

/** Case letters, for answers with full name mode off. */
export const FAMILIES = [...new Set(CASE_IDS.map((id) => id[0]))];
const cache = new Map<string, Entry[]>();

/**
 * Every valid answer for these options, as typed text. At most 6 x 21 x 6 entries, so
 * parsing is a simple lookup. Sorted so the preferred reading of an ambiguous input
 * (only F perm surrounded by f keys can be) comes first: the case as early as possible.
 */
function entries(opt: InputOptions): Entry[] {
  const key = JSON.stringify([opt.pre, opt.post, opt.instant, opt.keys, !!opt.letter]);
  let list = cache.get(key);
  if (list) return list;
  list = [];
  if (opt.letter) {
    for (const family of FAMILIES) {
      list.push({
        text: family.toLowerCase(),
        preLen: 0,
        caseLen: 1,
        answer: { caseId: null, family, pre: 0, post: 0, preKeys: '', postKeys: '' },
      });
    }
    cache.set(key, list);
    return list;
  }
  const preTokens = opt.pre ? aufTokens(opt.keys, false) : NONE;
  const postTokens = opt.post ? aufTokens(opt.keys, opt.instant) : NONE;
  for (const pre of preTokens) {
    for (const id of CASE_IDS) {
      for (const post of postTokens) {
        const name = id.toLowerCase();
        list.push({
          text: pre.text + name + post.text,
          preLen: pre.text.length,
          caseLen: name.length,
          answer: { caseId: id, family: id[0], pre: pre.value, post: post.value, preKeys: pre.text, postKeys: post.text },
        });
      }
    }
  }
  list.sort((a, b) => a.preLen - b.preLen);
  cache.set(key, list);
  return list;
}

export interface Shown {
  /** Pre-AUF typed so far, or null if none typed. */
  pre: number | null;
  /** Case name typed so far, capitalised ("G", "Ga"). */
  caseText: string;
  /** AUF after typed so far, or null if none typed. */
  post: number | null;
}

export interface Parsed {
  kind: 'empty' | 'partial' | 'complete' | 'invalid';
  /** Complete readings, preferred first. Usually exactly one. */
  answers: Answer[];
  /** Typing more could still give a valid answer. */
  extendable: boolean;
  /** Best reading of what has been typed, for display. */
  shown: Shown | null;
}

const tokenValue = (text: string, keys: AufKeys): number => {
  let v = 0;
  for (const ch of text) v += ch === keys.cw ? 1 : ch === keys.ccw ? 3 : ch === keys.half ? 2 : 0;
  return mod4(v);
};

export function parseInput(raw: string, opt: InputOptions): Parsed {
  const s = raw.toLowerCase();
  if (!s) return { kind: 'empty', answers: [], extendable: true, shown: null };
  const all = entries(opt);
  const exact = all.filter((e) => e.text === s);
  const longer = all.filter((e) => e.text.length > s.length && e.text.startsWith(s));
  if (!exact.length && !longer.length) return { kind: 'invalid', answers: [], extendable: false, shown: null };
  const best = exact[0] ?? longer[0];
  const preTyped = Math.min(s.length, best.preLen);
  const caseTyped = Math.max(0, Math.min(s.length - best.preLen, best.caseLen));
  const postText = s.slice(best.preLen + best.caseLen);
  const name = (best.answer.caseId ?? best.answer.family).slice(0, caseTyped);
  return {
    kind: exact.length ? 'complete' : 'partial',
    answers: exact.map((e) => e.answer),
    extendable: longer.length > 0,
    shown: {
      pre: preTyped ? tokenValue(s.slice(0, preTyped), opt.keys) : null,
      caseText: name,
      post: postText ? tokenValue(postText, opt.keys) : null,
    },
  };
}

const isAufKey = (ch: string, keys: AufKeys) => ch === keys.cw || ch === keys.ccw || (!!keys.half && ch === keys.half);

/**
 * Whether a key that doesn't fit is worth flagging. Letters that can't continue a case name
 * are just ignored; a wrong key where an AUF is expected (after a complete name, or a bad
 * pre-AUF) is a real mistake.
 */
export function isAufMistake(current: string, ch: string, opt: InputOptions): boolean {
  const s = current.toLowerCase();
  const c = ch.toLowerCase();
  if (opt.post && parseInput(s, opt).kind === 'complete') return true;
  return opt.pre && isAufKey(c, opt.keys) && [...s].every((x) => isAufKey(x, opt.keys));
}

const keyFor = (auf: number, keys: AufKeys) =>
  auf === 1 ? keys.cw : auf === 3 ? keys.ccw : keys.half || keys.cw + keys.cw;

/** Keys a user would type, e.g. ("Ga", 1, 3) -> "j ga f". Pass null for an AUF that isn't typed. */
export function keysFor(caseId: CaseId, pre: number | null, post: number | null, keys: AufKeys, letter = false): string {
  if (letter) return caseId[0].toLowerCase();
  const parts: string[] = [];
  if (pre) parts.push(keyFor(pre, keys));
  parts.push(caseId.toLowerCase());
  if (post) parts.push(keyFor(post, keys));
  return parts.join(' ');
}

/** Human form of an answer, e.g. "U · Ga · U'" (empty AUFs shown as "none" when asked for). */
export function describeAnswer(a: Pick<Answer, 'caseId' | 'family' | 'pre' | 'post'>, pre: boolean, post: boolean): string {
  const parts: string[] = [];
  if (pre) parts.push(`${AUF_LABEL[a.pre]} before`);
  parts.push(a.caseId ?? a.family);
  if (post) parts.push(`${AUF_LABEL[a.post]} after`);
  return parts.join(', ');
}

/** Validate a key binding: single letters, all different (U2 may be empty). */
export function validAufKeys(keys: AufKeys): boolean {
  const all = [keys.ccw, keys.cw, keys.half].filter(Boolean);
  return all.every((k) => /^[a-z]$/.test(k)) && new Set(all).size === all.length && !!keys.ccw && !!keys.cw;
}

export const prettyCase = (s: string) => (s ? s[0].toUpperCase() + s.slice(1).toLowerCase() : '');
