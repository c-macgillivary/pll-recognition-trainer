import { CASE_IDS, isCaseId, type CaseId } from '../cube/pll';

/** One answered case. Short keys keep localStorage usage small. */
export interface Attempt {
  /** When it was answered (ms since epoch). */
  t: number;
  /** Session id (the session's start time). */
  s: number;
  /** Case that was shown. */
  c: CaseId;
  /** Recognition time in ms (case shown -> answer submitted). */
  ms: number;
  /** Fully correct (case, and the AUFs that were asked for). */
  ok: boolean;
  /** What was typed, when it was wrong: a case, a letter (full name mode off), or '?' for "don't know". */
  a?: string;
  /** What was typed: 1 pre-AUF, 2 AUF after, 3 both, 4 just the letter (full name mode off). Missing means the case only. */
  q?: number;
  /** The two-sided view shown (see viewKey), for recognition-group stats. */
  v?: string;
  /** Expected / typed pre-AUF (0-3), when asked for. */
  ep?: number;
  tp?: number;
  /** Expected / typed AUF after the algorithm (0-3), when asked for. */
  eu?: number;
  tu?: number;
  /** Right case but wrong pre-AUF / wrong AUF after. */
  pw?: 1;
  uw?: 1;
  /** Mode: random or targeted. */
  m: 'r' | 't';
}

/** What an attempt asked for (0 case only, 1 pre-AUF, 2 AUF after, 3 both, 4 full name mode off). */
export const aufModeOfAttempt = (a: Attempt) => a.q ?? 0;

/** Bring attempts saved by older versions up to date (the first version's AUF was the pre-AUF). */
export function migrateAttempt(v: unknown): unknown {
  if (!v || typeof v !== 'object') return v;
  const a = { ...(v as Record<string, unknown>) };
  if (a.u === 1) {
    a.q = 1;
    if (typeof a.ea === 'number') a.ep = a.ea;
    if (typeof a.aa === 'number') a.tp = a.aa;
    if (a.ok === false && a.a === undefined) a.pw = 1;
  }
  delete a.u;
  delete a.ea;
  delete a.aa;
  return a;
}

export function isAttempt(v: unknown): v is Attempt {
  if (!v || typeof v !== 'object') return false;
  const a = v as Record<string, unknown>;
  return (
    typeof a.t === 'number' &&
    typeof a.s === 'number' &&
    typeof a.c === 'string' &&
    isCaseId(a.c) &&
    typeof a.ms === 'number' &&
    Number.isFinite(a.ms) &&
    typeof a.ok === 'boolean' &&
    (a.m === 'r' || a.m === 't')
  );
}

export const caseWrong = (a: Attempt) => a.a !== undefined;

export function median(xs: number[]): number {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);

/**
 * Cubing-style average of the last n attempts: drop the best and worst ~5% (at least one each),
 * a miss counts as DNF (worse than any time). Returns null if there aren't n attempts yet,
 * Infinity for a DNF average.
 */
export function averageOf(attempts: Attempt[], n: number): number | null {
  if (attempts.length < n) return null;
  const last = attempts.slice(-n).map((a) => (a.ok ? a.ms : Infinity));
  const trim = Math.max(1, Math.ceil(n * 0.05));
  const kept = last.sort((a, b) => a - b).slice(trim, n - trim);
  if (kept.some((v) => v === Infinity)) return Infinity;
  return mean(kept);
}

/** Best (lowest) cubing-style average of n consecutive attempts, or null if there are fewer than n. */
export function bestAverageOf(attempts: Attempt[], n: number): number | null {
  if (attempts.length < n) return null;
  let best = Infinity;
  for (let i = n; i <= attempts.length; i++) best = Math.min(best, averageOf(attempts.slice(i - n, i), n)!);
  return best;
}

export interface Summary {
  count: number;
  correct: number;
  accuracy: number;
  mean: number;
  median: number;
  best: number;
  ao5: number | null;
  ao12: number | null;
  streak: number;
  bestStreak: number;
}

export function summarize(attempts: Attempt[]): Summary {
  const okTimes = attempts.filter((a) => a.ok).map((a) => a.ms);
  let streak = 0;
  let bestStreak = 0;
  for (const a of attempts) {
    streak = a.ok ? streak + 1 : 0;
    bestStreak = Math.max(bestStreak, streak);
  }
  return {
    count: attempts.length,
    correct: okTimes.length,
    accuracy: attempts.length ? okTimes.length / attempts.length : NaN,
    mean: mean(okTimes),
    median: median(okTimes),
    best: okTimes.length ? Math.min(...okTimes) : NaN,
    ao5: averageOf(attempts, 5),
    ao12: averageOf(attempts, 12),
    streak,
    bestStreak,
  };
}

export interface CaseStats {
  id: CaseId;
  n: number;
  correct: number;
  accuracy: number;
  mean: number;
  median: number;
  best: number;
  /** Recency-weighted time where misses count as a penalty time; what targeted mode looks at. */
  recent: number;
  caseMisses: number;
  preMisses: number;
  postMisses: number;
}

const ALPHA = 0.3;

interface Penalty {
  typical: number;
  /** Correct answers count as at most this slow (one distracted attempt shouldn't dominate). */
  slowCap: number;
  /** A miss counts as this slow: always worse than any correct answer. */
  miss: number;
}

/** Scoring constants derived from the typical (median) correct time. */
function penaltyFor(attempts: Attempt[]): Penalty {
  const ok = attempts.filter((a) => a.ok).map((a) => a.ms);
  const typical = ok.length ? median(ok) : 2000;
  return { typical, slowCap: 2.5 * typical, miss: Math.max(3 * typical, typical + 2000) };
}

const effectiveTime = (a: Attempt, p: Penalty) => (a.ok ? Math.min(a.ms, p.slowCap) : p.miss);

export function perCase(attempts: Attempt[]): Record<CaseId, CaseStats> {
  const penalty = penaltyFor(attempts);
  const out = {} as Record<CaseId, CaseStats>;
  const times: Record<string, number[]> = {};
  for (const id of CASE_IDS) {
    out[id] = {
      id, n: 0, correct: 0, accuracy: NaN, mean: NaN, median: NaN, best: NaN, recent: NaN,
      caseMisses: 0, preMisses: 0, postMisses: 0,
    };
    times[id] = [];
  }
  for (const a of attempts) {
    const s = out[a.c];
    s.n++;
    if (a.ok) {
      s.correct++;
      times[a.c].push(a.ms);
    } else if (caseWrong(a)) s.caseMisses++;
    else {
      if (a.pw) s.preMisses++;
      if (a.uw) s.postMisses++;
    }
    const x = effectiveTime(a, penalty);
    s.recent = Number.isNaN(s.recent) ? x : ALPHA * x + (1 - ALPHA) * s.recent;
  }
  for (const id of CASE_IDS) {
    const s = out[id];
    const t = times[id];
    s.accuracy = s.n ? s.correct / s.n : NaN;
    s.mean = mean(t);
    s.median = median(t);
    s.best = t.length ? Math.min(...t) : NaN;
  }
  return out;
}

export interface Confusion {
  shown: CaseId;
  typed: string;
  count: number;
}

export function confusions(attempts: Attempt[]): Confusion[] {
  const map = new Map<string, Confusion>();
  for (const a of attempts) {
    if (!a.a || a.a === '?') continue;
    const k = `${a.c}>${a.a}`;
    const cur = map.get(k);
    if (cur) cur.count++;
    else map.set(k, { shown: a.c, typed: a.a, count: 1 });
  }
  return [...map.values()].sort((x, y) => y.count - x.count);
}

/**
 * Probabilities for targeted mode, for whatever `keyOf` groups attempts by (the trainer uses
 * the view that was shown: a case from one angle). Each key is scored by a recency-weighted
 * average of its recognition time where a miss counts as a slow penalty time; the chance of
 * picking it grows with (score / typical score) ^ focus. Unseen keys are treated as hard, and
 * every key keeps a small floor so nothing disappears completely.
 */
export function targetWeightsBy<K extends string>(
  attempts: Attempt[],
  enabled: readonly K[],
  keyOf: (a: Attempt) => K | string | undefined,
  aufMode: number,
  focus: number,
): Record<K, number> {
  const relevant = attempts.filter((a) => aufModeOfAttempt(a) === aufMode);
  const pool = relevant.length ? relevant : attempts;
  const penalty = penaltyFor(pool);
  const { typical } = penalty;
  const score = new Map<string, number>();
  const count = new Map<string, number>();
  for (const a of pool) {
    const k = keyOf(a);
    if (k === undefined) continue;
    const x = effectiveTime(a, penalty);
    const prev = score.get(k);
    score.set(k, prev === undefined ? x : ALPHA * x + (1 - ALPHA) * prev);
    count.set(k, (count.get(k) ?? 0) + 1);
  }
  const seen = enabled.map((c) => score.get(c)).filter((v): v is number => v !== undefined);
  const ref = seen.length ? median(seen) : typical;
  const top = seen.length ? Math.max(...seen) : typical;
  const raw = enabled.map((c) => {
    const n = count.get(c) ?? 0;
    const s = score.get(c) ?? Math.max(top, ref * 1.5);
    let w = Math.pow(s / ref, focus);
    if (n < 3) w *= 1 + (3 - n) * 0.25;
    return Math.min(Math.max(w, 0.02), 50);
  });
  const total = raw.reduce((a, b) => a + b, 0);
  const floor = 0.12;
  const out = {} as Record<K, number>;
  enabled.forEach((c, i) => {
    out[c] = ((1 - floor) * raw[i]) / total + floor / enabled.length;
  });
  return out;
}

export function formatMs(ms: number | null | undefined, digits = 2): string {
  if (ms === null || ms === undefined || Number.isNaN(ms)) return '–';
  if (ms === Infinity) return 'DNF';
  return (ms / 1000).toFixed(digits);
}

export const formatPct = (x: number) => (Number.isNaN(x) ? '–' : `${Math.round(x * 100)}%`);

/**
 * A wrong answer that was a slip of the finger, as a correct one: same case, time and angle,
 * with the AUFs typed as expected.
 */
export function asMisclickCorrect(a: Attempt): Attempt {
  const fixed: Attempt = { ...a, ok: true };
  delete fixed.a;
  delete fixed.pw;
  delete fixed.uw;
  if (fixed.ep !== undefined) fixed.tp = fixed.ep;
  if (fixed.eu !== undefined) fixed.tu = fixed.eu;
  return fixed;
}
