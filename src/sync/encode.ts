import { sanitizeSettings } from '../lib/settings';
import { isAttempt, migrateAttempt } from '../lib/stats';
import type { Snapshot } from './merge';

/**
 * The cloud copy is one document per user. Stats are gzipped JSON so even 30,000 answers
 * stay well under Firestore's 1 MiB document limit.
 */
export interface StoredSnapshot {
  v: 1;
  settingsAt: number;
  resetAt: number;
  /** gzip of JSON { settings, attempts } */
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

export async function encodeSnapshot(s: Snapshot): Promise<StoredSnapshot> {
  let attempts = s.attempts;
  for (;;) {
    const json = JSON.stringify({ settings: s.settings, attempts });
    const base = { v: 1 as const, settingsAt: s.settingsAt, resetAt: s.resetAt };
    const stored: StoredSnapshot = typeof CompressionStream === 'function' ? { ...base, gz: await gzip(json) } : { ...base, json };
    const size = stored.gz ? stored.gz.byteLength : json.length * 2;
    if (size <= MAX_BYTES || attempts.length === 0) return stored;
    // Far beyond normal use: keep the newest answers that fit.
    attempts = attempts.slice(Math.ceil(attempts.length * 0.1));
  }
}

export async function decodeSnapshot(stored: StoredSnapshot): Promise<Snapshot> {
  const text = stored.gz ? await gunzip(stored.gz) : (stored.json ?? '{}');
  const data = JSON.parse(text) as { settings?: unknown; attempts?: unknown };
  return {
    settings: sanitizeSettings(data.settings),
    attempts: Array.isArray(data.attempts) ? data.attempts.map(migrateAttempt).filter(isAttempt) : [],
    settingsAt: typeof stored.settingsAt === 'number' ? stored.settingsAt : 0,
    resetAt: typeof stored.resetAt === 'number' ? stored.resetAt : 0,
  };
}
