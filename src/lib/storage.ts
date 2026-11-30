/**
 * Everything is kept in the browser's localStorage, per site address. It survives closing
 * the tab or the browser; it's lost in private windows, when site data is cleared, and in
 * other browsers / devices / addresses. Export files move it between those.
 */
import { DEFAULT_SETTINGS, sanitizeSettings, type Settings } from './settings';
import { isAttempt, migrateAttempt, type Attempt } from './stats';
import { sanitizeNotes, type Notes } from './notes';

const SETTINGS_KEY = 'pll-trainer.settings.v1';
const ATTEMPTS_KEY = 'pll-trainer.attempts.v1';
const SYNC_KEY = 'pll-trainer.sync.v1';
const NOTES_KEY = 'pll-trainer.notes.v1';

/** Keep localStorage comfortably under browser limits (~70 bytes per attempt). */
export const MAX_ATTEMPTS = 30000;

function read(key: string): unknown {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : undefined;
  } catch {
    return undefined;
  }
}

function write(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function loadSettings(): Settings {
  const raw = read(SETTINGS_KEY);
  return raw === undefined ? DEFAULT_SETTINGS : sanitizeSettings(raw);
}

export const saveSettings = (s: Settings) => write(SETTINGS_KEY, s);

export function loadAttempts(): Attempt[] {
  const raw = read(ATTEMPTS_KEY);
  return Array.isArray(raw) ? raw.map(migrateAttempt).filter(isAttempt) : [];
}

export const saveAttempts = (a: Attempt[]) => write(ATTEMPTS_KEY, a.slice(-MAX_ATTEMPTS));

export const loadNotes = (): Notes => sanitizeNotes(read(NOTES_KEY));
export const saveNotes = (n: Notes) => write(NOTES_KEY, n);

/** Timestamps Google sync uses to merge this browser's copy with the cloud copy. */
export interface SyncMeta {
  /** When the settings were last changed here (or taken from the cloud). */
  settingsAt: number;
  /** When the stats were last cleared or replaced. */
  resetAt: number;
}

export function loadSyncMeta(): SyncMeta {
  const raw = read(SYNC_KEY) as Partial<SyncMeta> | undefined;
  return {
    settingsAt: typeof raw?.settingsAt === 'number' ? raw.settingsAt : 0,
    resetAt: typeof raw?.resetAt === 'number' ? raw.resetAt : 0,
  };
}

export const saveSyncMeta = (m: SyncMeta) => write(SYNC_KEY, m);

/**
 * The mobile notice is remembered in sessionStorage: it stays dismissed through reloads,
 * but comes back once the tab is closed.
 */
const MOBILE_NOTICE_KEY = 'pll-trainer.mobile-notice';

export function mobileNoticeDismissed(): boolean {
  try {
    return sessionStorage.getItem(MOBILE_NOTICE_KEY) === 'dismissed';
  } catch {
    return false;
  }
}

export function dismissMobileNotice(): void {
  try {
    sessionStorage.setItem(MOBILE_NOTICE_KEY, 'dismissed');
  } catch {
    // Storage is blocked: the notice just shows again on the next load.
  }
}

/** An export file: settings, stats, or both. */
export interface Backup {
  app: 'pll-trainer';
  version: 2;
  exportedAt: string;
  settings?: Settings;
  attempts?: Attempt[];
  /** Saved with the settings. */
  notes?: Notes;
}

export function makeBackup(parts: { settings?: Settings; attempts?: Attempt[]; notes?: Notes }): Backup {
  return { app: 'pll-trainer', version: 2, exportedAt: new Date().toISOString(), ...parts };
}

export function backupFileName(b: Backup): string {
  const date = b.exportedAt.slice(0, 10);
  const what = b.settings && b.attempts ? 'backup' : b.settings ? 'settings' : 'stats';
  return `pll-trainer-${what}-${date}.json`;
}

export interface ImportFile {
  settings: Settings | null;
  attempts: Attempt[] | null;
  notes: Notes | null;
  exportedAt: string | null;
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Read an export file (any version). Throws a readable error if it isn't one. */
export function parseBackup(text: string): ImportFile {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("That file isn't a PLL trainer export.");
  }
  if (!isObj(data) || data.app !== 'pll-trainer') throw new Error("That file isn't a PLL trainer export.");
  const settings = isObj(data.settings) ? sanitizeSettings(data.settings) : null;
  const attempts = Array.isArray(data.attempts) ? data.attempts.map(migrateAttempt).filter(isAttempt) : null;
  const notes = isObj(data.notes) ? sanitizeNotes(data.notes) : null;
  if (!settings && !attempts) throw new Error('That export has nothing in it.');
  return { settings, attempts, notes, exportedAt: typeof data.exportedAt === 'string' ? data.exportedAt : null };
}

const attemptKey = (a: Attempt) => `${a.t}|${a.c}|${a.ms}`;

/** Add imported answers to the current ones, skipping any that are already there. */
export function mergeAttempts(current: Attempt[], incoming: Attempt[]): { attempts: Attempt[]; added: number } {
  const seen = new Set(current.map(attemptKey));
  const fresh = incoming.filter((a) => {
    const k = attemptKey(a);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  const merged = [...current, ...fresh].sort((a, b) => a.t - b.t);
  return { attempts: merged.slice(-MAX_ATTEMPTS), added: fresh.length };
}
