import { useCallback, useEffect, useState } from 'react';
import { Trainer } from './components/Trainer';
import { StatsView } from './components/StatsView';
import { SettingsView } from './components/SettingsView';
import { syncBadge } from './components/SyncSection';
import { loadAttempts, loadSettings, MAX_ATTEMPTS, saveAttempts, saveSettings } from './lib/storage';
import type { Settings } from './lib/settings';
import type { Attempt } from './lib/stats';
import { useSync } from './sync/useSync';

type Tab = 'train' | 'stats' | 'settings';
const TABS: [Tab, string][] = [
  ['train', 'Train'],
  ['stats', 'Stats'],
  ['settings', 'Settings'],
];

export default function App() {
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [attempts, setAttempts] = useState<Attempt[]>(loadAttempts);
  const [sessionId, setSessionId] = useState(() => Date.now());
  const [tab, setTab] = useState<Tab>('train');

  // Data merged in from the cloud replaces what's here without counting as a local change.
  const { state: syncState, sync } = useSync(settings, attempts, (s, a) => {
    setSettings(s);
    setAttempts(a);
  });

  const update = useCallback(
    (patch: Partial<Settings>) => {
      setSettings((s) => ({ ...s, ...patch }));
      sync.markChanged('settings');
    },
    [sync],
  );
  const replaceSettings = useCallback(
    (s: Settings) => {
      setSettings(s);
      sync.markChanged('settings');
    },
    [sync],
  );
  const addAttempt = useCallback(
    (a: Attempt) => {
      setAttempts((prev) => {
        const next = [...prev, a];
        return next.length > MAX_ATTEMPTS ? next.slice(-MAX_ATTEMPTS) : next;
      });
      sync.markChanged('stats');
    },
    [sync],
  );
  /** `reset`: the old stats are gone (cleared / replaced), not just added to. */
  const replaceAttempts = useCallback(
    (a: Attempt[], reset: boolean) => {
      setAttempts(a);
      sync.markChanged(reset ? 'reset' : 'stats');
    },
    [sync],
  );

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);
  useEffect(() => {
    saveAttempts(attempts);
  }, [attempts]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [tab]);
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'auto') delete root.dataset.theme;
    else root.dataset.theme = settings.theme;
  }, [settings.theme]);

  const badge = syncBadge(syncState);

  return (
    <div className="app">
      <header className="app-header">
        <button
          className="brand"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setTab('train')}
          aria-label="PLL Recognition Trainer: go to training"
        >
          <img src="./favicon.svg" alt="" width={22} height={22} />
          <span>PLL Recognition Trainer</span>
        </button>
        <div className="header-right">
          {badge && (
            <span className={`sync-badge ${badge.tone}`} title="Google sync (see Settings)">
              {badge.text}
            </span>
          )}
          <nav className="tabs" aria-label="Views">
            {TABS.map(([id, label]) => (
              <button
                key={id}
                className={tab === id ? 'on' : ''}
                aria-current={tab === id ? 'page' : undefined}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setTab(id)}
              >
                {label}
              </button>
            ))}
          </nav>
        </div>
      </header>
      <main>
        <div hidden={tab !== 'train'}>
          <Trainer
            settings={settings}
            update={update}
            attempts={attempts}
            addAttempt={addAttempt}
            sessionId={sessionId}
            newSession={() => setSessionId(Date.now())}
            active={tab === 'train'}
          />
        </div>
        {tab === 'stats' && <StatsView attempts={attempts} settings={settings} sessionId={sessionId} />}
        {tab === 'settings' && (
          <SettingsView
            settings={settings}
            update={update}
            replaceSettings={replaceSettings}
            attempts={attempts}
            replaceAttempts={replaceAttempts}
            syncState={syncState}
            sync={sync}
          />
        )}
      </main>
    </div>
  );
}
