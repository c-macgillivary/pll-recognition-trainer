/**
 * Everything that talks to Firebase. Loaded lazily (dynamic import) only when sync is
 * configured, so the Firebase SDK isn't downloaded otherwise.
 *
 * Data: one Firestore document per user at users/{uid}, readable and writable only by that
 * user (see firestore.rules).
 */
import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type Auth,
} from 'firebase/auth';
import { Bytes, deleteDoc, doc, getFirestore, runTransaction, serverTimestamp, type Firestore } from 'firebase/firestore';
import { firebaseConfig } from './config';
import { decodeSnapshot, encodeSnapshot, type CloudCopy, type StoredSnapshot } from './encode';
import { PLATFORM } from '../lib/device';
import { mergeSnapshots, sameSnapshot, type Snapshot } from './merge';

export interface CloudUser {
  uid: string;
  name: string | null;
  email: string | null;
}

let app: FirebaseApp | undefined;
let auth: Auth;
let db: Firestore;

function init() {
  if (app) return;
  if (!firebaseConfig) throw new Error('Google sync is not configured.');
  app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
}

export function watchUser(onChange: (user: CloudUser | null) => void): () => void {
  init();
  return onAuthStateChanged(auth, (u) => onChange(u ? { uid: u.uid, name: u.displayName, email: u.email } : null));
}

export async function signIn(): Promise<void> {
  init();
  await signInWithPopup(auth, new GoogleAuthProvider());
}

export async function signOut(): Promise<void> {
  init();
  await firebaseSignOut(auth);
}

interface CloudDoc {
  v: 1;
  settingsAt: number;
  mobileSettingsAt?: number;
  resetAt: number;
  gz?: Bytes;
  json?: string;
}

async function fromDoc(d: CloudDoc): Promise<CloudCopy> {
  const stored: StoredSnapshot = { v: 1, settingsAt: d.settingsAt, mobileSettingsAt: d.mobileSettingsAt, resetAt: d.resetAt };
  if (d.gz) stored.gz = d.gz.toUint8Array();
  if (d.json) stored.json = d.json;
  return decodeSnapshot(stored, PLATFORM);
}

/**
 * Merge this browser's copy with the cloud copy in a transaction (so two devices syncing at
 * once can't overwrite each other), write the result back if it changed, and return it.
 */
export async function syncWith(uid: string, local: Snapshot): Promise<Snapshot> {
  init();
  const ref = doc(db, 'users', uid);
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    const remote = snap.exists() ? await fromDoc(snap.data() as CloudDoc) : null;
    // This device's settings merge with the cloud's settings for the same kind of device; the
    // other kind's settings are written back as they were.
    const merged = mergeSnapshots(local, remote?.snapshot ?? null);
    if (!remote || !sameSnapshot(merged, remote.snapshot)) {
      const stored = await encodeSnapshot(merged, PLATFORM, remote?.other ?? null);
      tx.set(ref, {
        v: 1,
        settingsAt: stored.settingsAt,
        ...(stored.mobileSettingsAt !== undefined ? { mobileSettingsAt: stored.mobileSettingsAt } : {}),
        resetAt: stored.resetAt,
        ...(stored.gz ? { gz: Bytes.fromUint8Array(stored.gz) } : { json: stored.json }),
        updatedAt: serverTimestamp(),
      });
    }
    return merged;
  });
}

export async function deleteCloudCopy(uid: string): Promise<void> {
  init();
  await deleteDoc(doc(db, 'users', uid));
}

/** Turn Firebase errors into something a user can act on. */
export function describeError(e: unknown): string {
  const code = typeof e === 'object' && e && 'code' in e ? String((e as { code: unknown }).code) : '';
  switch (code) {
    case 'auth/popup-blocked':
      return 'The browser blocked the sign-in window. Allow pop-ups for this site and try again.';
    case 'auth/unauthorized-domain':
      return "This site's address isn't on the Firebase project's list of authorised domains.";
    case 'auth/network-request-failed':
    case 'unavailable':
      return "Can't reach Google right now. It will try again when you're back online.";
    case 'permission-denied':
      return 'The cloud database refused the request. Check the Firestore security rules.';
    default:
      return e instanceof Error ? e.message : 'Something went wrong while syncing.';
  }
}

/** Closing the sign-in window isn't an error worth showing. */
export const isCancelled = (e: unknown) =>
  typeof e === 'object' && !!e && 'code' in e && ['auth/popup-closed-by-user', 'auth/cancelled-popup-request'].includes(String((e as { code: unknown }).code));
