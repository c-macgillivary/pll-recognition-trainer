import { CASE_IDS, type CaseId } from '../cube/pll';

/**
 * Your own recognition notes, one per case, shown after a miss on that case. Notes are shared by
 * all your devices (unlike settings), so each one carries the time it was last edited and the
 * newer edit wins when two copies are merged. A cleared note keeps its time (with empty text) so
 * that clearing it syncs too.
 */
export interface Note {
  text: string;
  /** When it was last edited (ms since epoch). */
  at: number;
}

export type Notes = Partial<Record<CaseId, Note>>;

export const MAX_NOTE_LENGTH = 2000;

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Notes from storage, a backup or the cloud, dropping anything malformed. */
export function sanitizeNotes(raw: unknown): Notes {
  const out: Notes = {};
  if (!isObj(raw)) return out;
  for (const id of CASE_IDS) {
    const n = raw[id];
    if (isObj(n) && typeof n.text === 'string' && typeof n.at === 'number' && Number.isFinite(n.at)) {
      out[id] = { text: n.text.slice(0, MAX_NOTE_LENGTH), at: n.at };
    }
  }
  return out;
}

/** Combine two copies case by case: the newer edit of each note wins (the first copy on a tie). */
export function mergeNotes(a: Notes, b: Notes): Notes {
  const out: Notes = { ...a };
  for (const id of CASE_IDS) {
    const theirs = b[id];
    const mine = out[id];
    if (theirs && (!mine || theirs.at > mine.at)) out[id] = theirs;
  }
  return out;
}

export const sameNotes = (a: Notes, b: Notes) =>
  a === b || CASE_IDS.every((id) => a[id]?.text === b[id]?.text && a[id]?.at === b[id]?.at);

export const noteText = (notes: Notes, id: CaseId) => notes[id]?.text ?? '';

/** How many cases have a note. */
export const noteCount = (notes: Notes) => CASE_IDS.filter((id) => noteText(notes, id).trim()).length;
