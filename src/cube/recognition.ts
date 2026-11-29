/**
 * Two-sided recognition: what you see on the two visible faces, sorted into groups, with
 * the rules that tell the cases in each group apart.
 *
 * A view is the 6 last-layer stickers you can see: left face a b c, right face d e f, where
 * c and d are the two stickers of the front corner. Colours are stored relative to each other
 * (0-3 around the cube), so "same", "opposite" and "adjacent" are all that matter.
 *
 * Every one of the 71 possible views belongs to exactly one group and is identified by the
 * first rule that matches it (checked for all of them in recognition.test.ts). Rules for
 * groups that have a side (lights on the left / right, ...) are written for the left and
 * mirrored for the right, where each case becomes its mirror (Ga <-> Gc, ...).
 */
import { CASE_IDS, CASES, makeState, mod4, type CaseId, type LLState } from './pll';

export type Six = readonly [number, number, number, number, number, number];
export type Side = 'left' | 'right';

export type GroupId =
  | 'full-bar'
  | 'double-lights'
  | 'lights-bar'
  | 'lone-lights'
  | 'double-bars'
  | 'outside-bar'
  | 'inside-bar'
  | 'bookends'
  | 'nothing';

export interface GroupInfo {
  id: GroupId;
  name: string;
  /** What you see, in a few words. */
  look: string;
}

export const GROUPS: GroupInfo[] = [
  { id: 'full-bar', name: 'Full bar', look: 'a whole side solved (3-bar)' },
  { id: 'double-lights', name: 'Double lights', look: 'headlights on both sides' },
  { id: 'lights-bar', name: 'Lights + bar', look: 'headlights on one side, a 2-bar on the other' },
  { id: 'lone-lights', name: 'Lone lights', look: 'headlights on one side, no bar on the other' },
  { id: 'double-bars', name: 'Double bars', look: 'a 2-bar on each side' },
  { id: 'outside-bar', name: 'Outside bar', look: 'one 2-bar, on the outer edge' },
  { id: 'inside-bar', name: 'Inside bar', look: 'one 2-bar, touching the front corner' },
  { id: 'bookends', name: 'Bookends', look: 'no lights or bars, the two outer corners match' },
  { id: 'nothing', name: 'Nothing', look: 'no lights, bars or bookends' },
];

export const groupInfo = (id: GroupId) => GROUPS.find((g) => g.id === id)!;

const same = (x: number, y: number) => mod4(x - y) === 0;
const opp = (x: number, y: number) => mod4(x - y) === 2;

/** Mirror a view left-right: the faces swap and colours run the other way round. */
export const mirrorSix = (p: Six): Six => [mod4(-p[5]), mod4(-p[4]), mod4(-p[3]), mod4(-p[2]), mod4(-p[1]), mod4(-p[0])];

const MIRROR_CASE: Partial<Record<CaseId, CaseId>> = {
  Aa: 'Ab', Ab: 'Aa', Ga: 'Gc', Gc: 'Ga', Gb: 'Gd', Gd: 'Gb', Ja: 'Jb', Jb: 'Ja',
  Na: 'Nb', Nb: 'Na', Ra: 'Rb', Rb: 'Ra', Ua: 'Ub', Ub: 'Ua',
};
export const mirrorCase = (id: CaseId): CaseId => MIRROR_CASE[id] ?? id;

// Features of a view.
const lightsL = ([a, b, c]: Six) => same(a, c) && !same(a, b);
const lightsR = ([, , , d, e, f]: Six) => same(d, f) && !same(d, e);
const fullL = ([a, b, c]: Six) => same(a, b) && same(b, c);
const fullR = ([, , , d, e, f]: Six) => same(d, e) && same(e, f);
const outerBarL = ([a, b, c]: Six) => same(a, b) && !same(b, c);
const innerBarL = ([a, b, c]: Six) => same(b, c) && !same(a, b);
const innerBarR = ([, , , d, e, f]: Six) => same(d, e) && !same(e, f);
const outerBarR = ([, , , d, e, f]: Six) => same(e, f) && !same(d, e);
const barL = (p: Six) => outerBarL(p) || innerBarL(p);
const barR = (p: Six) => outerBarR(p) || innerBarR(p);
const bookends = ([a, , , , , f]: Six) => same(a, f);

interface RuleDef {
  /** What to look for (for the left-hand version when the group has a side). */
  text: string;
  /** Wording for the mirrored (right-hand) version, when "left / right / front" words change. */
  rightText?: string;
  result: CaseId;
  test: (p: Six) => boolean;
  /** Which of the 6 stickers the rule is about; the others are greyed out in its picture. */
  shows: string;
}

const r = (text: string, result: CaseId, shows: string, test: (p: Six) => boolean, rightText?: string): RuleDef => ({
  text,
  rightText,
  result,
  test,
  shows,
});
const always = () => true;

/** Rules per group, in the order they're checked. Sided groups: written for the left. */
const RULES: Record<GroupId, RuleDef[]> = {
  'full-bar': [
    r('other side: lights around the opposite colour', 'Ub', '111111', (p) => lightsR(p) && opp(p[3], p[4])),
    r('other side: lights around an adjacent colour', 'Ua', '111111', lightsR),
    r('a bar next to the 3-bar (2x3 block)', 'Ja', '111110', innerBarR),
    r('a bar on the far edge', 'Jb', '111011', outerBarR),
    r('nothing else', 'F', '111111', always),
  ],
  'double-lights': [
    r('both lights around the opposite colour', 'H', '111111', ([a, b, , d, e]) => opp(a, b) && opp(d, e)),
    r('only the right lights around the opposite colour', 'Ua', '111111', ([, , , d, e]) => opp(d, e)),
    r('only the left lights around the opposite colour', 'Ub', '111111', ([a, b]) => opp(a, b)),
    r("left middle is the right lights' colour (only one way)", 'Ua', '111111', ([a, b, , d, e]) => same(b, d) && !same(e, a)),
    r("right middle is the left lights' colour (only one way)", 'Ub', '111111', ([a, b, , d, e]) => same(e, a) && !same(b, d)),
    r('both ways (checkerboard) or neither', 'Z', '111111', always),
  ],
  'lights-bar': [
    r('bar touches the front corner, lights around the opposite colour', 'T', '111110', (p) => innerBarR(p) && opp(p[0], p[1])),
    r('bar touches the front corner, lights around an adjacent colour', 'Ra', '111110', innerBarR),
    r('bar on the far edge, 4-checker (corner matches the middle)', 'Aa', '111111', ([, b, , d]) => same(b, d)),
    r('bar on the far edge, no checker', 'Ga', '111111', always),
  ],
  'lone-lights': [
    r('5-checker', 'Rb', '111110', ([a, b, , d, e]) => same(b, d) && same(e, a)),
    r('4-checker', 'Gc', '111100', ([, b, , d]) => same(b, d)),
    // The edge and front-corner sticker on the side without lights: opposite colours or not.
    r(
      'lights around the opposite colour, right edge and front corner are opposite',
      'Gb',
      '111110',
      ([a, b, , d, e]) => opp(a, b) && opp(d, e),
      'lights around the opposite colour, front edge and front corner are opposite',
    ),
    r(
      "lights around the opposite colour, right edge and front corner aren't opposite",
      'Gd',
      '111110',
      ([a, b]) => opp(a, b),
      "lights around the opposite colour, front edge and front corner aren't opposite",
    ),
    r('lights around an adjacent colour, no checker', 'Ab', '111100', always),
  ],
  'double-bars': [
    r('both bars on the outer edges', 'Y', '111111', (p) => outerBarL(p) && outerBarR(p)),
    r('both bars touch the front corner, no bookends', 'V', '111111', (p) => innerBarL(p) && innerBarR(p) && !bookends(p)),
    r("both touch the corner, bookends, right bar is the bookends' opposite colour", 'Aa', '111111', (p) => innerBarL(p) && innerBarR(p) && opp(p[4], p[0])),
    r("both touch the corner, bookends, left bar is the bookends' opposite colour", 'Ab', '111111', (p) => innerBarL(p) && innerBarR(p)),
    r('outer bar on the left, inner bar on the right, bookends', 'Ja', '111111', (p) => outerBarL(p) && bookends(p)),
    r('outer bar on the left, inner bar on the right, no bookends', 'Nb', '111111', outerBarL),
    r('inner bar on the left, outer bar on the right, bookends', 'Jb', '111111', bookends),
    r('inner bar on the left, outer bar on the right, no bookends', 'Na', '111111', always),
  ],
  'outside-bar': [
    r('no bookends', 'V', '110001', (p) => !bookends(p)),
    r("next to the bar is its opposite colour, other side's middle matches it", 'Gd', '111011', ([a, , c, , e]) => opp(a, c) && same(c, e)),
    r('next to the bar is its opposite colour', 'Aa', '111011', ([a, , c]) => opp(a, c)),
    r("next to the bar is an adjacent colour, other side's middle matches it", 'Ra', '111011', ([, , c, , e]) => same(c, e)),
    r('next to the bar is an adjacent colour', 'T', '111011', always),
  ],
  'inside-bar': [
    r('no bookends', 'Y', '011101', (p) => !bookends(p)),
    r("the bar is the bookends' opposite colour", 'Gb', '111001', ([a, b]) => opp(a, b)),
    r("the bar is an adjacent colour to the bookends", 'Ga', '111001', always),
  ],
  bookends: [
    r('4-checker between the bookends', 'F', '111111', ([, b, c, d, e]) => same(b, d) && same(c, e)),
    r("3-checker from the left middle, its colour opposite the bookends'", 'Gc', '111101', ([a, b, , d]) => same(b, d) && opp(b, a)),
    r('3-checker from the left middle, an adjacent colour', 'Ra', '111101', ([, b, , d]) => same(b, d)),
    r("3-checker from the right middle, its colour opposite the bookends'", 'Ga', '101111', ([, , c, , e, f]) => same(c, e) && opp(c, f)),
    r('3-checker from the right middle, an adjacent colour', 'Rb', '101111', always),
  ],
  nothing: [
    r('4-checker', 'V', '011110', ([, b, c, d, e]) => same(b, d) && same(c, e)),
    r('3-checker', 'E', '011110', ([, b, c, d, e]) => same(b, d) || same(c, e)),
    r('no checker', 'Y', '111111', always),
  ],
};

/** Group of a view, and the side its feature is on when the group has one. */
export function groupOf(p: Six): { group: GroupId; side: Side | null } {
  if (fullL(p)) return { group: 'full-bar', side: 'left' };
  if (fullR(p)) return { group: 'full-bar', side: 'right' };
  const ll = lightsL(p);
  const lr = lightsR(p);
  if (ll && lr) return { group: 'double-lights', side: null };
  if (ll && barR(p)) return { group: 'lights-bar', side: 'left' };
  if (lr && barL(p)) return { group: 'lights-bar', side: 'right' };
  if (ll) return { group: 'lone-lights', side: 'left' };
  if (lr) return { group: 'lone-lights', side: 'right' };
  if (barL(p) && barR(p)) return { group: 'double-bars', side: null };
  if (outerBarL(p)) return { group: 'outside-bar', side: 'left' };
  if (outerBarR(p)) return { group: 'outside-bar', side: 'right' };
  if (innerBarL(p)) return { group: 'inside-bar', side: 'left' };
  if (innerBarR(p)) return { group: 'inside-bar', side: 'right' };
  if (bookends(p)) return { group: 'bookends', side: null };
  return { group: 'nothing', side: null };
}

export interface Rule {
  text: string;
  result: CaseId;
  /** A view this rule picks out, as seen (already mirrored for right-hand groups). */
  example: Six;
  /** Which stickers of the example matter. */
  shows: boolean[];
}

export interface Recognition {
  group: GroupId;
  side: Side | null;
  rules: Rule[];
  /** Index of the rule that identifies this view. */
  match: number;
}

/** Every view that can come up (all cases from all four sides), front-right faces. */
const ALL_VIEWS: Six[] = CASE_IDS.flatMap((id) => [0, 1, 2, 3].map((x) => viewOf(makeState(CASES[id].exact, x, 0), [0, 3])));

function examplesFor(group: GroupId): Map<number, Six> {
  const out = new Map<number, Six>();
  for (const v of ALL_VIEWS) {
    const g = groupOf(v);
    if (g.group !== group || g.side === 'right') continue;
    const idx = RULES[group].findIndex((rule) => rule.test(v));
    if (!out.has(idx)) out.set(idx, v);
  }
  return out;
}

/** Group, rules and the matching rule for a view. */
export function recognise(view: Six): Recognition {
  const { group, side } = groupOf(view);
  const mirrored = side === 'right';
  const p = mirrored ? mirrorSix(view) : view;
  const defs = RULES[group];
  const match = defs.findIndex((rule) => rule.test(p));
  const examples = examplesFor(group);
  const rules = defs.map((d, i) => {
    const ex = examples.get(i) ?? p;
    const shows = [...d.shows].map((ch) => ch === '1');
    return {
      text: mirrored && d.rightText ? d.rightText : d.text,
      result: mirrored ? mirrorCase(d.result) : d.result,
      example: mirrored ? mirrorSix(ex) : ex,
      shows: mirrored ? shows.reverse() : shows,
    };
  });
  return { group, side, rules, match };
}

/** The view of a last-layer state, from the faces shown: [left face index, right face index]. */
export function viewOf(ll: LLState, faces: readonly [number, number]): Six {
  const row = (d: number) => [ll.cp[mod4(d)], ll.ep[mod4(d)], mod4(ll.cp[mod4(d - 1)] + 1)];
  const raw = [...row(faces[0]), ...row(faces[1])];
  return raw.map((v) => mod4(v - raw[0])) as unknown as Six;
}

export const viewKey = (v: Six) => v.join('');

/** For each group: which stickers define it, and which view to show as its picture. */
const PICTURES: Record<GroupId, { mask: string; pick: (p: Six) => boolean }> = {
  'full-bar': { mask: '111000', pick: fullL },
  'double-lights': { mask: '101101', pick: () => true },
  'lights-bar': { mask: '101110', pick: (p) => lightsL(p) && innerBarR(p) },
  'lone-lights': { mask: '101000', pick: lightsL },
  'double-bars': { mask: '110011', pick: (p) => outerBarL(p) && outerBarR(p) },
  'outside-bar': { mask: '110000', pick: outerBarL },
  'inside-bar': { mask: '011000', pick: innerBarL },
  bookends: { mask: '100001', pick: () => true },
  nothing: { mask: '000000', pick: () => true },
};

/** A picture of a group: an example view with only the stickers that define the group shown. */
export function groupPicture(group: GroupId): { view: Six; shows: boolean[] } {
  const def = PICTURES[group];
  const view = ALL_VIEWS.find((v) => groupOf(v).group === group && def.pick(v))!;
  return { view, shows: [...def.mask].map((ch) => ch === '1') };
}
