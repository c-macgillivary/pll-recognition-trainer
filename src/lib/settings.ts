import { CASE_IDS, isCaseId, mod4, REFERENCE_ALGS, type CaseId } from '../cube/pll';
import { GROUPS, type GroupId } from '../cube/recognition';
import { COLOR_KEYS, DEFAULT_COLORS, type ColorKey } from '../cube/colors';
import { DEFAULT_AUF_KEYS, validAufKeys, type AufKeys } from './input';
import { PLATFORM, type Platform } from './device';

export type Mode = 'random' | 'targeted';
export type View = 'FR' | 'LF';

export interface Settings {
  mode: Mode;
  /** Type the pre-AUF (U turn before the algorithm) before the case name. */
  preAuf: boolean;
  /** Type the AUF (U turn after the algorithm) after the case name. */
  postAuf: boolean;
  /** Recognition groups to practise (what the two visible sides show). All or none = every case. */
  groups: GroupId[];
  /** Type the whole case name (Ga). Off: just the letter (G), and no AUFs. */
  fullNames: boolean;
  /** Answer by tapping on-screen case buttons. No AUFs can be asked for while they're on. */
  answerButtons: boolean;
  /** Show each case's picture on its button. */
  buttonImages: boolean;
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
  /** After a wrong answer, M (or the Misclick button) says it was a slip of the finger. */
  misclick: boolean;
  /** What a misclick becomes: a correct answer with the time taken, or nothing at all. */
  misclickAs: 'correct' | 'ignore';
  showTimer: boolean;
  /** Colours that may be on the bottom (cross colour). The top colour is the opposite one. */
  crossColors: ColorKey[];
  colors: Record<ColorKey, string>;
  view: View;
  /** Turn the picture so the front face is seen more head-on, or show it corner-on. */
  cubeAngle: 'front' | 'corner';
  /** Shift and turn the picture a little for each case, like a real cube in your hands. */
  varyCube: boolean;
  /** How far the picture moves and turns when `varyCube` is on: 1 is the standard amount. */
  varyAmount: number;
  faceLabels: boolean;
  f2l: 'color' | 'gray';
  theme: 'auto' | 'dark' | 'light';
  /**
   * Per case: the algorithms you use (any of them counts). Their angle and how they leave
   * the U layer decide the pre-AUF and AUF. Empty means the reference algorithm.
   */
  algs: Partial<Record<CaseId, string[]>>;
}

/**
 * Defaults differ by device: phones and tablets start with on-screen buttons (without
 * pictures, to leave room for the cube); computers start with the keyboard.
 */
export const defaultSettings = (platform: Platform): Settings => ({
  ...BASE_DEFAULTS,
  answerButtons: platform === 'mobile',
  buttonImages: platform !== 'mobile',
});

const BASE_DEFAULTS: Omit<Settings, 'answerButtons' | 'buttonImages'> = {
  mode: 'random',
  preAuf: false,
  postAuf: false,
  // Nothing picked = every group comes up, so a first click picks just that group.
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
  misclick: true,
  misclickAs: 'correct',
  showTimer: true,
  crossColors: ['W'],
  colors: DEFAULT_COLORS,
  view: 'FR',
  cubeAngle: 'front',
  varyCube: false,
  varyAmount: 1,
  faceLabels: true,
  f2l: 'color',
  theme: 'auto',
  algs: {},
};

/** The range of the cube picture variation slider, as multiples of the standard amount. */
export const VARY_MIN = 0.5;
export const VARY_MAX = 3;

/** This device's defaults. */
export const DEFAULT_SETTINGS: Settings = defaultSettings(PLATFORM);

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const pick = <T,>(v: unknown, allowed: readonly T[], fallback: T): T =>
  allowed.includes(v as T) ? (v as T) : fallback;
const num = (v: unknown, min: number, max: number, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);

/** Merge stored / imported settings over the defaults, dropping anything malformed. */
export function sanitizeSettings(raw: unknown, platform: Platform = PLATFORM): Settings {
  const d = defaultSettings(platform);
  if (!isObj(raw)) return d;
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
  // The oldest settings (the ones with a list of `enabledCases`) had every group on by default:
  // that becomes none picked, which deals the same cases.
  if (Array.isArray(raw.enabledCases) && groups.length === groupIds.length) groups = [];
  const answerButtons = bool(raw.answerButtons, d.answerButtons);
  return {
    mode: pick(raw.mode, ['random', 'targeted'] as const, d.mode),
    groups,
    // Older versions stored the opposite: letterOnly.
    fullNames: bool(raw.fullNames, typeof raw.letterOnly === 'boolean' ? !raw.letterOnly : d.fullNames),
    answerButtons,
    buttonImages: bool(raw.buttonImages, d.buttonImages),
    // On-screen buttons can't give an AUF, so they turn the AUFs off.
    preAuf: !answerButtons && bool(raw.preAuf, d.preAuf),
    postAuf: !answerButtons && bool(raw.postAuf, d.postAuf),
    distribution: pick(raw.distribution, ['equal', 'realistic'] as const, d.distribution),
    focus: num(raw.focus, 0.5, 4, d.focus),
    avoidRepeat: bool(raw.avoidRepeat, d.avoidRepeat),
    sessionLength: Math.round(num(raw.sessionLength, 0, 1000, d.sessionLength)),
    aufKeys,
    instantAuf: bool(raw.instantAuf, d.instantAuf),
    autoSubmit: bool(raw.autoSubmit, d.autoSubmit),
    cooldownMs: num(raw.cooldownMs, 0, 10000, d.cooldownMs),
    afterMistake: pick(raw.afterMistake, ['key', 'retype'] as const, d.afterMistake),
    misclick: bool(raw.misclick, d.misclick),
    misclickAs: pick(raw.misclickAs, ['correct', 'ignore'] as const, d.misclickAs),
    showTimer: bool(raw.showTimer, d.showTimer),
    crossColors: cross.length ? COLOR_KEYS.filter((c) => cross.includes(c)) : d.crossColors,
    colors,
    view: pick(raw.view, ['FR', 'LF'] as const, d.view),
    cubeAngle: pick(raw.cubeAngle, ['front', 'corner'] as const, d.cubeAngle),
    varyCube: bool(raw.varyCube, d.varyCube),
    varyAmount: num(raw.varyAmount, VARY_MIN, VARY_MAX, d.varyAmount),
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

/** M undoes a wrong answer, unless M is an AUF key that has to be typed to go on. */
export const misclickKeyWorks = (s: Settings) =>
  s.afterMistake === 'key' || ![s.aufKeys.ccw, s.aufKeys.cw, s.aufKeys.half].includes('m');
