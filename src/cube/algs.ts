import { CASE_IDS, CASES, identifyCase, isSolvedLL, mod4, normalizeOffset, type CaseId, type LLState } from './pll';
import { AlgParseError, exactStateOf, parseAlg } from './sim';

export type AlgInfo =
  | {
      ok: true;
      alg: string;
      caseId: CaseId;
      /** Exact state the algorithm solves: angle and ending included. */
      exact: LLState;
      /** AUF left after doing the algorithm on its diagram (the case drawn with the fewest pieces moving). */
      leaves: number;
    }
  | { ok: false; alg: string; error: string };

const cache = new Map<string, AlgInfo>();

/** Work out which case an algorithm solves, from which angle, and how it leaves the U layer. */
export function analyseAlg(alg: string): AlgInfo {
  const text = alg.trim();
  const hit = cache.get(text);
  if (hit) return hit;
  let info: AlgInfo;
  try {
    const moves = parseAlg(text);
    const exact = moves.length ? exactStateOf(moves) : null;
    if (!moves.length) info = { ok: false, alg: text, error: 'Empty' };
    else if (!exact) info = { ok: false, alg: text, error: "Not a PLL alg: it changes the F2L or flips a piece (or a rotation doesn't cancel)" };
    else if (isSolvedLL(exact)) info = { ok: false, alg: text, error: 'This only turns the U layer' };
    else {
      const found = identifyCase(exact)!;
      info = { ok: true, alg: text, caseId: found.id, exact, leaves: mod4(-normalizeOffset(exact)) };
    }
  } catch (e) {
    info = { ok: false, alg: text, error: e instanceof AlgParseError ? e.message : 'Could not read that' };
  }
  cache.set(text, info);
  return info;
}

/** Algorithms entered for a case, one per line; blank lines are ignored. */
export const splitAlgs = (text: string): string[] =>
  text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

/**
 * Exact states of the algorithms to accept for a case: the user's valid algorithms for it,
 * or the reference algorithm when there are none.
 */
export function exactsFor(algs: Partial<Record<CaseId, string[]>>, id: CaseId): LLState[] {
  const mine = (algs[id] ?? [])
    .map(analyseAlg)
    .filter((a): a is Extract<AlgInfo, { ok: true }> => a.ok && a.caseId === id)
    .map((a) => a.exact);
  return mine.length ? mine : [CASES[id].exact];
}

/** The algorithm texts behind `exactsFor`, for display. */
export function algTextsFor(algs: Partial<Record<CaseId, string[]>>, id: CaseId): string[] {
  const mine = (algs[id] ?? []).filter((a) => {
    const info = analyseAlg(a);
    return info.ok && info.caseId === id;
  });
  return mine.length ? mine : [CASES[id].alg];
}

export const hasCustomAlgs = (algs: Partial<Record<CaseId, string[]>>) =>
  CASE_IDS.some((id) => (algs[id] ?? []).length > 0);
