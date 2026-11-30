import type { Settings } from '../lib/settings';
import type { Attempt } from '../lib/stats';
import { sameNotes, type Notes } from '../lib/notes';
import { loadSyncMeta, saveSyncMeta, type SyncMeta } from '../lib/storage';
import { syncConfigured } from './config';
import { mergeSnapshots, sameAttempts, sameSettings, sameSnapshot, type Snapshot } from './merge';
import type { CloudUser } from './cloud';

type Cloud = typeof import('./cloud');

export type SyncState =
  /** Not configured in this build. */
  | { kind: 'off' }
  | { kind: 'starting' }
  | { kind: 'signed-out'; error?: string }
  | { kind: 'syncing'; user: CloudUser; at: number | null }
  | { kind: 'synced'; user: CloudUser; at: number }
  | { kind: 'error'; user: CloudUser; message: string; at: number | null };

/** settings: settings changed. stats: answers added. reset: stats cleared or replaced. notes: a note edited. */
export type ChangeKind = 'settings' | 'stats' | 'reset' | 'notes';

/** Everything that syncs, as the app holds it. */
export interface LocalData {
  settings: Settings;
  attempts: Attempt[];
  notes: Notes;
}

/**
 * Keeps this browser in sync with the user's cloud copy: syncs on sign-in, a few seconds
 * after local changes, when the tab comes back into view, and when the browser comes back
 * online. Each sync merges both copies (see mergeSnapshots), so nothing is lost when two
 * devices are used.
 */
export class SyncController {
  state: SyncState = syncConfigured ? { kind: 'starting' } : { kind: 'off' };
  private cloud: Cloud | null = null;
  private user: CloudUser | null = null;
  private meta: SyncMeta = loadSyncMeta();
  private busy = false;
  private again = false;
  private dirty = false;
  private timer: number | undefined;
  private lastAt: number | null = null;
  private unsubscribe: (() => void) | null = null;
  private generation = 0;

  constructor(
    private local: () => LocalData,
    private apply: (data: LocalData) => void,
    private onState: (s: SyncState) => void,
  ) {}

  private set(s: SyncState) {
    this.state = s;
    this.onState(s);
  }

  async start() {
    if (!syncConfigured) return;
    const gen = ++this.generation;
    let cloud: Cloud;
    try {
      cloud = await import('./cloud');
    } catch {
      if (gen === this.generation) this.set({ kind: 'signed-out', error: "Couldn't load Google sync." });
      return;
    }
    if (gen !== this.generation) return; // stopped while loading
    this.cloud = cloud;
    this.unsubscribe = cloud.watchUser((u) => {
      this.user = u;
      if (u) void this.syncNow();
      else {
        window.clearTimeout(this.timer);
        this.set({ kind: 'signed-out' });
      }
    });
    document.addEventListener('visibilitychange', this.onVisibility);
    window.addEventListener('online', this.onOnline);
  }

  stop() {
    this.generation++;
    this.unsubscribe?.();
    this.unsubscribe = null;
    document.removeEventListener('visibilitychange', this.onVisibility);
    window.removeEventListener('online', this.onOnline);
    window.clearTimeout(this.timer);
  }

  private onVisibility = () => {
    if (!this.user) return;
    if (document.hidden) {
      if (this.dirty) void this.syncNow();
    } else this.schedule(300); // pick up changes made on other devices
  };

  private onOnline = () => {
    if (this.user) this.schedule(300);
  };

  /** Call on every change the user makes (not for data that came from the cloud). */
  markChanged(kind: ChangeKind) {
    if (kind === 'settings') this.meta.settingsAt = Date.now();
    if (kind === 'reset') this.meta.resetAt = Date.now();
    if (kind === 'settings' || kind === 'reset') saveSyncMeta(this.meta);
    this.dirty = true;
    if (this.user) this.schedule(kind === 'stats' ? 4000 : 1500);
  }

  private schedule(ms: number) {
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => void this.syncNow(), ms);
  }

  private snapshot(): Snapshot {
    const { settings, attempts, notes } = this.local();
    return { settings, attempts, notes, ...this.meta };
  }

  async syncNow() {
    const cloud = this.cloud;
    const user = this.user;
    if (!cloud || !user) return;
    if (this.busy) {
      this.again = true;
      return;
    }
    this.busy = true;
    window.clearTimeout(this.timer);
    this.dirty = false;
    this.set({ kind: 'syncing', user, at: this.lastAt });
    try {
      const merged = await cloud.syncWith(user.uid, this.snapshot());
      // Keep anything that changed here while the sync was in flight.
      const final = mergeSnapshots(this.snapshot(), merged);
      this.meta = { settingsAt: final.settingsAt, resetAt: final.resetAt };
      saveSyncMeta(this.meta);
      const cur = this.local();
      if (!sameSettings(cur.settings, final.settings) || !sameAttempts(cur.attempts, final.attempts) || !sameNotes(cur.notes, final.notes)) {
        this.apply({ settings: final.settings, attempts: final.attempts, notes: final.notes });
      }
      if (!sameSnapshot(final, merged)) this.dirty = true;
      this.lastAt = Date.now();
      this.set({ kind: 'synced', user, at: this.lastAt });
    } catch (e) {
      // Try again on the next change, tab switch or reconnect rather than in a tight loop.
      this.dirty = true;
      this.set({ kind: 'error', user, message: cloud.describeError(e), at: this.lastAt });
      this.busy = false;
      return;
    }
    this.busy = false;
    if (this.again || this.dirty) {
      this.again = false;
      this.schedule(this.dirty ? 3000 : 300);
    }
  }

  async signIn() {
    if (!this.cloud) return;
    try {
      await this.cloud.signIn();
    } catch (e) {
      if (!this.cloud.isCancelled(e)) this.set({ kind: 'signed-out', error: this.cloud.describeError(e) });
    }
  }

  async signOut() {
    if (!this.cloud) return;
    if (this.dirty) await this.syncNow();
    await this.cloud.signOut();
  }

  /** Delete the cloud copy and sign out. This browser's copy stays. */
  async deleteCloudCopy() {
    const cloud = this.cloud;
    const user = this.user;
    if (!cloud || !user) return;
    try {
      await cloud.deleteCloudCopy(user.uid);
      await cloud.signOut();
    } catch (e) {
      this.set({ kind: 'error', user, message: cloud.describeError(e), at: this.lastAt });
    }
  }
}
