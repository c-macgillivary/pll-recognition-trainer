import type { SyncController, SyncState } from '../sync/controller';

export function timeAgo(at: number | null): string {
  if (!at) return 'not yet';
  const s = Math.round((Date.now() - at) / 1000);
  if (s < 10) return 'just now';
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  return new Date(at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

/** Short status for the header, or null when not signed in. */
export function syncBadge(state: SyncState): { text: string; tone: '' | 'bad' } | null {
  if (state.kind === 'syncing') return { text: 'Syncing…', tone: '' };
  if (state.kind === 'synced') return { text: 'Synced', tone: '' };
  if (state.kind === 'error') return { text: 'Sync problem', tone: 'bad' };
  return null;
}

/** The Google sync part of the Data settings. */
export function SyncSection({ state, sync }: { state: SyncState; sync: SyncController }) {
  return (
    <div className="field sync-field">
      <div className="field-label">Google sync</div>
      {state.kind === 'off' && (
        <p className="hint">
          Sync isn't set up for this copy of the trainer. Whoever hosts it can turn it on with a free Firebase project:
          see <code>docs/google-sync-setup.md</code>.
        </p>
      )}
      {state.kind === 'starting' && <p className="hint">Checking whether you're signed in…</p>}
      {state.kind === 'signed-out' && (
        <>
          <p className="hint">
            Sign in with Google to keep your settings and stats the same in every browser and on every device. This
            browser's data is merged with what's already in your account.
          </p>
          <button className="primary" onClick={() => void sync.signIn()}>
            Sign in with Google
          </button>
          {state.error && <div className="hint bad">{state.error}</div>}
        </>
      )}
      {(state.kind === 'syncing' || state.kind === 'synced' || state.kind === 'error') && (
        <>
          <p>
            Signed in as <strong>{state.user.name ?? state.user.email ?? 'you'}</strong>
            {state.user.name && state.user.email && <span className="muted"> ({state.user.email})</span>}
          </p>
          <p className={`hint ${state.kind === 'error' ? 'bad' : ''}`}>
            {state.kind === 'syncing'
              ? 'Syncing…'
              : state.kind === 'synced'
                ? `Synced ${timeAgo(state.at)}. Changes sync automatically.`
                : `${state.message} Last synced ${timeAgo(state.at)}.`}
          </p>
          <div className="button-row">
            <button onClick={() => void sync.syncNow()} disabled={state.kind === 'syncing'}>
              Sync now
            </button>
            <button onClick={() => void sync.signOut()}>Sign out</button>
            <button
              className="danger"
              onClick={() => {
                if (confirm('Delete the copy of your settings and stats stored in your Google account? This browser keeps its own copy.')) {
                  void sync.deleteCloudCopy();
                }
              }}
            >
              Delete cloud copy
            </button>
          </div>
          <div className="hint">Signing out keeps everything in this browser too.</div>
        </>
      )}
    </div>
  );
}
