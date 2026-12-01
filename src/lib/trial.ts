import { AUF_PREFERENCE, aufCost, aufPairs, CASE_IDS, CASES, makeState, type CaseId, type LLState } from '../cube/pll';
import { algTextsFor, exactsFor } from '../cube/algs';
import { randomOrientation, type Orientation } from '../cube/colors';
import { asksPost, asksPre, aufModeOf, type Settings, type View } from './settings';
import { targetWeightsBy, type Attempt } from './stats';
import { GROUPS, groupOf, viewKey, viewOf, type GroupId, type Six } from '../cube/recognition';
import type { Answer } from './input';

export interface Solution {
  pre: number;
  post: number;
  /** Index of the algorithm (in Trial.algs) this pair is for. */
  alg: number;
}

export interface Expected {
  /** Every pre-AUF + AUF pair that solves the case with one of the user's algorithms. */
  pairs: Solution[];
  /** Acceptable pre-AUFs. */
  pre: number[];
  /**
   * Acceptable AUFs after, when the pre-AUF isn't typed: with each algorithm the solver is
   * assumed to use the shortest pre-AUF (none for H and N perms).
   */
  post: number[];
}

export interface Trial {
  id: number;
  caseId: CaseId;
  /** Last layer as shown, relative to the F2L. */
  ll: LLState;
  orient: Orientation;
  /** Exact states the user's algorithms solve (angle and ending included). */
  exacts: LLState[];
  /** The algorithms, for display (same order as exacts). */
  algs: string[];
  expected: Expected;
  pre: boolean;
  post: boolean;
  /** Only the case's letter is asked for. */
  letter: boolean;
  view: View;
  /** What the two visible sides show, and its recognition group. */
  pattern: Six;
  patternKey: string;
  group: GroupId;
  /** How the picture is turned and shifted for this case, when that setting is on. */
  variation?: Variation;
}

/**
 * A small turn and shift of the cube picture: turned round (yaw), tipped (pitch) and tilted
 * (roll) in degrees, and shifted (x, y) in sticker widths. The cube is drawn in a frame with
 * room for the largest variation, so it never moves out of its box into anything else on the
 * page, and the page around it never changes size.
 */
export interface Variation {
  yaw: number;
  pitch: number;
  roll: number;
  x: number;
  y: number;
}

/** The largest variation each way at the standard amount (1x). */
export const VARIATION_LIMITS: Variation = { yaw: 6, pitch: 4, roll: 6, x: 0.12, y: 0.1 };

export function randomVariation(rand: () => number = Math.random): Variation {
  const spread = (max: number, step: number) => Math.round(((rand() * 2 - 1) * max) / step) * step;
  const L = VARIATION_LIMITS;
  return { yaw: spread(L.yaw, 0.1), pitch: spread(L.pitch, 0.1), roll: spread(L.roll, 0.1), x: spread(L.x, 0.01), y: spread(L.y, 0.01) };
}

/** The variation made `amount` times bigger or smaller. */
export function scaleVariation(v: Variation, amount: number): Variation {
  return { yaw: v.yaw * amount, pitch: v.pitch * amount, roll: v.roll * amount, x: v.x * amount, y: v.y * amount };
}

const unique = (xs: number[]) => [...new Set(xs)];

export function expectedFor(ll: LLState, exacts: LLState[]): Expected {
  const pairs = exacts.flatMap((e, alg) => aufPairs(ll, e).map(([pre, post]) => ({ pre, post, alg })));
  const post = exacts.flatMap((_, alg) => {
    const mine = pairs.filter((p) => p.alg === alg);
    const min = Math.min(...mine.map((p) => aufCost(p.pre)));
    return mine.filter((p) => aufCost(p.pre) === min).map((p) => p.post);
  });
  return { pairs, pre: unique(pairs.map((p) => p.pre)), post: unique(post) };
}

const preRank = (p: Solution) => AUF_PREFERENCE.indexOf(p.pre);

/** The answer to show: the shortest pre-AUF (first algorithm on ties) and its AUF after. */
export const representative = (e: Expected): Solution =>
  e.pairs.reduce((best, p) => (preRank(p) < preRank(best) ? p : best), e.pairs[0]);

/**
 * The solution to show for an answer: the one that starts with the pre-AUF given, when that was a
 * valid one (so the AUF after matches it); otherwise the most efficient one.
 */
export function solutionFor(t: Pick<Trial, 'pre' | 'expected'>, answer: Pick<Answer, 'pre'> | null): Solution {
  const best = representative(t.expected);
  if (!t.pre || !answer || answer.pre === best.pre) return best;
  const theirs = t.expected.pairs.filter((p) => p.pre === answer.pre);
  return theirs.find((p) => p.alg === best.alg) ?? theirs[0] ?? best;
}

/** The best solution for each algorithm, in algorithm order. */
export function perAlg(e: Expected, count: number): Solution[] {
  const out: Solution[] = [];
  for (let alg = 0; alg < count; alg++) {
    const mine = e.pairs.filter((p) => p.alg === alg);
    if (mine.length) out.push(mine.reduce((best, p) => (preRank(p) < preRank(best) ? p : best)));
  }
  return out;
}

export interface Judgement {
  ok: boolean;
  caseOk: boolean;
  preOk: boolean;
  postOk: boolean;
}

export function judge(t: Trial, a: Answer | null): Judgement {
  if (!a) return { ok: false, caseOk: false, preOk: false, postOk: false };
  const caseOk = t.letter ? a.family === t.caseId[0] : a.caseId === t.caseId;
  const preOk = !t.pre || t.expected.pre.includes(a.pre);
  let postOk = true;
  if (t.post) {
    if (!t.pre) postOk = t.expected.post.includes(a.post);
    else if (preOk) postOk = t.expected.pairs.some((p) => p.pre === a.pre && p.post === a.post);
    else postOk = t.expected.pairs.some((p) => p.post === a.post);
  }
  return { ok: caseOk && preOk && postOk, caseOk, preOk, postOk };
}

/** One way a case can look: the case seen from one side, and what that view is. */
export interface ViewOption {
  id: CaseId;
  /** Quarter turns from the reference angle. */
  x: number;
  key: string;
  group: GroupId;
}

/** No group restriction: every group selected, or none. */
export const allGroups = (s: Settings) => s.groups.length === 0 || GROUPS.every((g) => s.groups.includes(g.id));

/** Every distinct view the selected recognition groups allow. */
export function viewOptions(settings: Settings): ViewOption[] {
  const faces = viewFaces(settings.view);
  const groups = new Set(allGroups(settings) ? GROUPS.map((g) => g.id) : settings.groups);
  const out = new Map<string, ViewOption>();
  for (const id of CASE_IDS) {
    for (let x = 0; x < 4; x++) {
      const pattern = viewOf(makeState(CASES[id].exact, x, 0), faces);
      const key = viewKey(pattern);
      const group = groupOf(pattern).group;
      if (groups.has(group) && !out.has(key)) out.set(key, { id, x, key, group });
    }
  }
  return [...out.values()];
}

/**
 * The chance of each allowed view (a case seen from one angle). Random gives every view the
 * same chance; targeted favours the views you're slow at or miss.
 */
export function viewProbabilities(
  settings: Settings,
  attempts: Attempt[],
  last: CaseId | null,
): { option: ViewOption; p: number }[] {
  const options = viewOptions(settings);
  const weights =
    settings.mode === 'targeted'
      ? targetWeightsBy(attempts, options.map((o) => o.key), (a) => a.v, aufModeOf(settings), settings.focus)
      : null;
  const raw = options.map((o) => {
    if (settings.avoidRepeat && last && o.id === last && options.some((p) => p.id !== last)) return 0;
    return weights ? weights[o.key] : 1;
  });
  const total = raw.reduce((a, b) => a + b, 0);
  return options.map((option, i) => ({ option, p: raw[i] / total }));
}

/**
 * Targeted mode and group practice deal a view (a case from one particular angle); plain
 * random mode deals a case, then any angle of it.
 */
const dealsViews = (s: Settings) => s.mode === 'targeted' || !allGroups(s);

/** Probability of each case coming up next. */
export function caseProbabilities(settings: Settings, attempts: Attempt[], last: CaseId | null): Record<CaseId, number> {
  if (dealsViews(settings) && viewOptions(settings).length) {
    const out = {} as Record<CaseId, number>;
    for (const { option, p } of viewProbabilities(settings, attempts, last)) out[option.id] = (out[option.id] ?? 0) + p;
    return out;
  }
  const enabled = [...CASE_IDS];
  const weights = {} as Record<CaseId, number>;
  for (const id of enabled) weights[id] = settings.distribution === 'realistic' ? CASES[id].classSize : 1;
  if (settings.avoidRepeat && last && enabled.length > 1 && weights[last] !== undefined) weights[last] = 0;
  const total = enabled.reduce((t, id) => t + weights[id], 0);
  const out = {} as Record<CaseId, number>;
  for (const id of enabled) out[id] = weights[id] / total;
  return out;
}

function pickWeighted<T extends string>(probs: Record<T, number>, rand: () => number): T {
  const entries = Object.entries(probs) as [T, number][];
  let r = rand();
  for (const [k, p] of entries) {
    r -= p;
    if (r < 0) return k;
  }
  return entries[entries.length - 1][0];
}

let nextId = 1;

export function generateTrial(
  settings: Settings,
  attempts: Attempt[],
  last: CaseId | null,
  rand: () => number = Math.random,
): Trial {
  let caseId: CaseId;
  let x: number;
  const views = dealsViews(settings) ? viewProbabilities(settings, attempts, last) : [];
  if (views.length) {
    const key = pickWeighted(Object.fromEntries(views.map((v) => [v.option.key, v.p])), rand);
    const chosen = views.find((v) => v.option.key === key)!.option;
    caseId = chosen.id;
    x = chosen.x;
  } else {
    caseId = pickWeighted(caseProbabilities(settings, attempts, last), rand);
    x = Math.floor(rand() * 4);
  }
  const exacts = exactsFor(settings.algs, caseId);
  // The layer's alignment with the F2L doesn't change what the two sides show.
  const ll = makeState(CASES[caseId].exact, x, Math.floor(rand() * 4));
  const pattern = viewOf(ll, viewFaces(settings.view));
  return {
    id: nextId++,
    caseId,
    ll,
    orient: randomOrientation(settings.crossColors, rand),
    exacts,
    algs: algTextsFor(settings.algs, caseId),
    expected: expectedFor(ll, exacts),
    pre: asksPre(settings),
    post: asksPost(settings),
    letter: !settings.fullNames,
    view: settings.view,
    pattern,
    patternKey: viewKey(pattern),
    group: groupOf(pattern).group,
    variation: randomVariation(rand),
  };
}

/** Sides shown, as [left face, right face] side indices, for the visible and the hidden view. */
export function viewFaces(view: View, hidden = false): [number, number] {
  const a = (view === 'FR' ? 0 : 1) + (hidden ? 2 : 0);
  return [a % 4, (a + 3) % 4];
}

export const SIDE_NAME = ['Front', 'Left', 'Back', 'Right'] as const;
