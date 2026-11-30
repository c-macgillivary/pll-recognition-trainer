import type { Settings } from '../lib/settings';
import type { Attempt } from '../lib/stats';
import { mergeAttempts } from '../lib/storage';
import { mergeNotes, sameNotes, type Notes } from '../lib/notes';

/** Everything that syncs, with the timestamps needed to merge two copies. */
export interface Snapshot {
  settings: Settings;
  attempts: Attempt[];
  /** Shared by every device; merged note by note (see mergeNotes). */
  notes: Notes;
  /** When the settings were last changed (ms since epoch). The newer settings win. */
  settingsAt: number;
  /**
   * When the stats were last cleared or replaced (ms since epoch). Answers from before then
   * only survive if they're in the copy that did the clearing / replacing.
   */
  resetAt: number;
}

/**
 * Combine this browser's copy with the cloud copy. Answers are merged (duplicates dropped),
 * except that a clear / replace on one side removes the other side's older answers.
 */
export function mergeSnapshots(local: Snapshot, remote: Snapshot | null): Snapshot {
  if (!remote) return local;
  let attempts: Attempt[];
  if (local.resetAt > remote.resetAt) {
    attempts = mergeAttempts(local.attempts, remote.attempts.filter((a) => a.t >= local.resetAt)).attempts;
  } else if (remote.resetAt > local.resetAt) {
    attempts = mergeAttempts(remote.attempts, local.attempts.filter((a) => a.t >= remote.resetAt)).attempts;
  } else {
    attempts = mergeAttempts(local.attempts, remote.attempts).attempts;
  }
  return {
    settings: local.settingsAt > remote.settingsAt ? local.settings : remote.settings,
    settingsAt: Math.max(local.settingsAt, remote.settingsAt),
    attempts,
    notes: mergeNotes(local.notes, remote.notes),
    resetAt: Math.max(local.resetAt, remote.resetAt),
  };
}

export const sameAttempts = (a: Attempt[], b: Attempt[]) =>
  a === b || (a.length === b.length && a.every((x, i) => x.t === b[i].t && x.c === b[i].c && x.ms === b[i].ms));

/** JSON with object keys sorted, so key order doesn't matter when comparing. */
function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stable(o[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(v) ?? 'null';
}

export const sameSettings = (a: Settings, b: Settings) => a === b || stable(a) === stable(b);

export const sameSnapshot = (a: Snapshot, b: Snapshot) =>
  a.settingsAt === b.settingsAt && a.resetAt === b.resetAt && sameSettings(a.settings, b.settings) && sameAttempts(a.attempts, b.attempts) && sameNotes(a.notes, b.notes);
