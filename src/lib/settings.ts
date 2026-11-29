import { CASE_IDS, isCaseId, mod4, REFERENCE_ALGS, type CaseId } from '../cube/pll';
import { GROUPS, type GroupId } from '../cube/recognition';
import { COLOR_KEYS, DEFAULT_COLORS, type ColorKey } from '../cube/colors';
import { DEFAULT_AUF_KEYS, validAufKeys, type AufKeys } from './input';

export type Mode = 'random' | 'targeted';
export type View = 'FR' | 'LF';

export interface Settings {
  mode: Mode;
  /** Type the pre-AUF (U turn before the algorithm) before the case name. */
  preAuf: boolean;
  /** Type the AUF (U turn after the algorithm) after the case name. */
  postAuf: boolean;
  /** Cases to practise. All or none = every case. */
  cases: CaseId[];
  /** Recognition groups to practise (what the two visible sides show). All or none = no restriction. */
  groups: GroupId[];
  /** Type the whole case name (Ga). Off: just the letter (G), and no AUFs. */
  fullNames: boolean;
  /** Random mode: every case equally often, or as often as in real solves. */
  distribution: 'equal' | 'realistic';
  /** Targeted mode: how strongly slow / missed cases are favoured. */
  focus: number;
  avoidRepeat: boolean;
  /** Cases per session; 0 = endless. A finished session shows a summary. */
  sessionLength: number;
  aufKeys: AufKeys;
  /** The AUF key after the name submits immediately (U2 needs its own key). */
  instantAuf: boolean;
  /** Without an AUF after the name: submit as soon as the answer is complete. */
  autoSubmit: boolean;
  cooldownMs: number;
  afterMistake: 'key' | 'retype';
  showTimer: boolean;
  /** Colours that may be on the bottom (cross colour). The top colour is the opposite one. */
  crossColors: ColorKey[];
  colors: Record<ColorKey, string>;
  view: View;
  /** Turn the picture so the front face is seen more head-on, or show it corner-on. */
  cubeAngle: 'front' | 'corner';
  faceLabels: boolean;
  f2l: 'color' | 'gray';
  theme: 'auto' | 'dark' | 'light';
  /**
   * Per case: the algorithms you use (any of them counts). Their angle and how they leave
   * the U layer decide the pre-AUF and AUF. Empty means the reference algorithm.
   */
  algs: Partial<Record<CaseId, string[]>>;
}

export const DEFAULT_SETTINGS: Settings = {
  mode: 'random',
  preAuf: false,
  postAuf: false,
  // Nothing picked = everything comes up, so a first click picks just that case or group.
  cases: [],
  groups: [],
  fullNames: true,
  distribution: 'equal',
  focus: 2,
  avoidRepeat: false,
  sessionLength: 0,
  aufKeys: DEFAULT_AUF_KEYS,
  instantAuf: false,
  autoSubmit: true,
  cooldownMs: 1000,
  afterMistake: 'key',
  showTimer: true,
  crossColors: ['W'],
  colors: DEFAULT_COLORS,
  view: 'FR',
  cubeAngle: 'front',
  faceLabels: true,
  f2l: 'color',
  theme: 'auto',
  algs: {},
};

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const pick = <T,>(v: unknown, allowed: readonly T[], fallback: T): T =>
  allowed.includes(v as T) ? (v as T) : fallback;
const num = (v: unknown, min: number, max: number, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);

/** Merge stored / imported settings over the defaults, dropping anything malformed. */
export function sanitizeSettings(raw: unknown): Settings {
  const d = DEFAULT_SETTINGS;
  if (!isObj(raw)) return d;
  const caseList = (v: unknown) => (Array.isArray(v) ? CASE_IDS.filter((c) => v.includes(c)) : undefined);
  // `cases` replaced `enabledCases`, which had every case switched on by default. Every case
  // on means the same as none picked, so that becomes the new default of none picked.
  const oldCases = caseList(raw.enabledCases);
  const cases = caseList(raw.cases) ?? (oldCases && oldCases.length < CASE_IDS.length ? oldCases : d.cases);
  const cross = Array.isArray(raw.crossColors)
    ? raw.crossColors.filter((c): c is ColorKey => COLOR_KEYS.includes(c as ColorKey))
    : d.crossColors;
  const colors = { ...d.colors };
  if (isObj(raw.colors)) {
    for (const k of COLOR_KEYS) {
      const v = raw.colors[k];
      if (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)) colors[k] = v;
    }
  }
  let aufKeys = d.aufKeys;
  if (isObj(raw.aufKeys)) {
    const k = raw.aufKeys;
    const candidate: AufKeys = {
      ccw: typeof k.ccw === 'string' ? k.ccw.toLowerCase() : d.aufKeys.ccw,
      cw: typeof k.cw === 'string' ? k.cw.toLowerCase() : d.aufKeys.cw,
      half: typeof k.half === 'string' ? k.half.toLowerCase() : d.aufKeys.half,
    };
    if (validAufKeys(candidate)) aufKeys = candidate;
  }
  const algs: Settings['algs'] = {};
  if (isObj(raw.algs)) {
    for (const [k, v] of Object.entries(raw.algs)) {
      if (!isCaseId(k) || !Array.isArray(v)) continue;
      const list = v.filter((a): a is string => typeof a === 'string').map((a) => a.slice(0, 200)).slice(0, 8);
      if (list.length) algs[k] = list;
    }
  }
  // The previous version stored an angle and an ending per case instead of algorithms.
  const turn = (n: number) => ['', 'U', 'U2', "U'"][mod4(n)];
  for (const id of CASE_IDS) {
    const angle = isObj(raw.angles) && typeof raw.angles[id] === 'number' ? (raw.angles[id] as number) : 0;
    const end = isObj(raw.endAufs) && typeof raw.endAufs[id] === 'number' ? (raw.endAufs[id] as number) : 0;
    if (!algs[id] && (mod4(angle) || mod4(end))) {
      algs[id] = [`${turn(angle)} ${REFERENCE_ALGS[id]} ${turn(-angle - end)}`.trim()];
    }
  }
  const groupIds = GROUPS.map((g) => g.id);
  let groups = Array.isArray(raw.groups) ? groupIds.filter((g) => (raw.groups as unknown[]).includes(g)) : d.groups;
  // Settings from before `cases` had every group on by default too: that also becomes none picked.
  if (raw.cases === undefined && groups.length === groupIds.length) groups = [];
  return {
    mode: pick(raw.mode, ['random', 'targeted'] as const, d.mode),
    groups,
    // Older versions stored the opposite: letterOnly.
    fullNames: bool(raw.fullNames, typeof raw.letterOnly === 'boolean' ? !raw.letterOnly : d.fullNames),
    preAuf: bool(raw.preAuf, d.preAuf),
    postAuf: bool(raw.postAuf, d.postAuf),
    cases,
    distribution: pick(raw.distribution, ['equal', 'realistic'] as const, d.distribution),
    focus: num(raw.focus, 0.5, 4, d.focus),
    avoidRepeat: bool(raw.avoidRepeat, d.avoidRepeat),
    sessionLength: Math.round(num(raw.sessionLength, 0, 1000, d.sessionLength)),
    aufKeys,
    instantAuf: bool(raw.instantAuf, d.instantAuf),
    autoSubmit: bool(raw.autoSubmit, d.autoSubmit),
    cooldownMs: num(raw.cooldownMs, 0, 10000, d.cooldownMs),
    afterMistake: pick(raw.afterMistake, ['key', 'retype'] as const, d.afterMistake),
    showTimer: bool(raw.showTimer, d.showTimer),
    crossColors: cross.length ? COLOR_KEYS.filter((c) => cross.includes(c)) : d.crossColors,
    colors,
    view: pick(raw.view, ['FR', 'LF'] as const, d.view),
    cubeAngle: pick(raw.cubeAngle, ['front', 'corner'] as const, d.cubeAngle),
    faceLabels: bool(raw.faceLabels, d.faceLabels),
    f2l: pick(raw.f2l, ['color', 'gray'] as const, d.f2l),
    theme: pick(raw.theme, ['auto', 'dark', 'light'] as const, d.theme),
    algs,
  };
}

/** What's typed: 0 case only, 1 pre-AUF, 2 AUF after, 3 both, 4 full name mode off (just the letter). */
export const aufModeOf = (s: Pick<Settings, 'preAuf' | 'postAuf' | 'fullNames'>) =>
  !s.fullNames ? 4 : (s.preAuf ? 1 : 0) | (s.postAuf ? 2 : 0);

/** The AUFs actually asked for: only in full name mode. */
export const asksPre = (s: Pick<Settings, 'preAuf' | 'fullNames'>) => s.preAuf && s.fullNames;
export const asksPost = (s: Pick<Settings, 'postAuf' | 'fullNames'>) => s.postAuf && s.fullNames;
