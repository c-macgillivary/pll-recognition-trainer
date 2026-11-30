import { sanitizeSettings } from '../lib/settings';
import { isAttempt, migrateAttempt } from '../lib/stats';
import { sanitizeNotes } from '../lib/notes';
import type { Platform } from '../lib/device';
import type { Snapshot } from './merge';

/**
 * The cloud copy is one document per user. Stats are gzipped JSON so even 30,000 answers
 * stay well under Firestore's 1 MiB document limit.
 *
 * Stats are shared, but phones / tablets and computers keep their own settings (on-screen
 * buttons and so on): `settings` is the computer one (as it was before there were two),
 * `mobileSettings` the phone / tablet one, each with its own timestamp.
 */
export interface StoredSnapshot {
  v: 1;
  settingsAt: number;
  mobileSettingsAt?: number;
  resetAt: number;
  /** gzip of JSON { settings, mobileSettings, attempts, notes } */
  gz?: Uint8Array;
  /** Plain JSON, used only where the browser can't gzip. */
  json?: string;
}

const MAX_BYTES = 900_000;

async function gzip(text: string): Promise<Uint8Array> {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function gunzip(bytes: Uint8Array): Promise<string> {
  const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).text();
}

/** The other kind of device's settings, carried through untouched. */
export interface OtherSettings {
  settings: unknown;
  settingsAt: number;
}

/** A cloud copy as seen from one kind of device. */
export interface CloudCopy {
  snapshot: Snapshot;
  other: OtherSettings | null;
}

export async function encodeSnapshot(s: Snapshot, platform: Platform = 'desktop', other: OtherSettings | null = null): Promise<StoredSnapshot> {
  const mine = { settings: s.settings, settingsAt: s.settingsAt };
  const desktop = platform === 'desktop' ? mine : other;
  const mobile = platform === 'mobile' ? mine : other;
  let attempts = s.attempts;
  for (;;) {
    const json = JSON.stringify({ settings: desktop?.settings, mobileSettings: mobile?.settings, attempts, notes: s.notes });
    const base = {
      v: 1 as const,
      settingsAt: desktop?.settingsAt ?? 0,
      ...(mobile ? { mobileSettingsAt: mobile.settingsAt } : {}),
      resetAt: s.resetAt,
    };
    const stored: StoredSnapshot = typeof CompressionStream === 'function' ? { ...base, gz: await gzip(json) } : { ...base, json };
    const size = stored.gz ? stored.gz.byteLength : json.length * 2;
    if (size <= MAX_BYTES || attempts.length === 0) return stored;
    // Far beyond normal use: keep the newest answers that fit.
    attempts = attempts.slice(Math.ceil(attempts.length * 0.1));
  }
}

export async function decodeSnapshot(stored: StoredSnapshot, platform: Platform = 'desktop'): Promise<CloudCopy> {
  const text = stored.gz ? await gunzip(stored.gz) : (stored.json ?? '{}');
  const data = JSON.parse(text) as { settings?: unknown; mobileSettings?: unknown; attempts?: unknown; notes?: unknown };
  const time = (v: unknown) => (typeof v === 'number' ? v : 0);
  const desktop = data.settings !== undefined ? { settings: data.settings, settingsAt: time(stored.settingsAt) } : null;
  const mobile = data.mobileSettings !== undefined ? { settings: data.mobileSettings, settingsAt: time(stored.mobileSettingsAt) } : null;
  const [mine, other] = platform === 'mobile' ? [mobile, desktop] : [desktop, mobile];
  return {
    snapshot: {
      // No settings stored for this kind of device yet: its defaults, older than any change here.
      settings: sanitizeSettings(mine?.settings, platform),
      settingsAt: mine?.settingsAt ?? 0,
      attempts: Array.isArray(data.attempts) ? data.attempts.map(migrateAttempt).filter(isAttempt) : [],
      notes: sanitizeNotes(data.notes),
      resetAt: time(stored.resetAt),
    },
    other,
  };
}
