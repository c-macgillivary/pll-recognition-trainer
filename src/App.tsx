import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Trainer } from './components/Trainer';
import { StatsView } from './components/StatsView';
import { SettingsView, type SettingsSection } from './components/SettingsView';
import { syncBadge } from './components/SyncSection';
import { MobileNotice } from './components/MobileNotice';
import { ShortcutHelp } from './components/ShortcutHelp';
import { useShortcuts } from './lib/shortcuts';
import { REPO_URL } from './lib/links';
import logoUrl from './assets/logo.svg';
import { currentDevice, isMobile } from './lib/device';
import {
  dismissMobileNotice,
  loadAttempts,
  loadNotes,
  loadSettings,
  MAX_ATTEMPTS,
  mobileNoticeDismissed,
  saveAttempts,
  saveNotes,
  saveSettings,
} from './lib/storage';
import type { Settings } from './lib/settings';
import type { Attempt } from './lib/stats';
import { mergeNotes, MAX_NOTE_LENGTH, type Notes } from './lib/notes';
import type { CaseId } from './cube/pll';
import { useSync } from './sync/useSync';

type Tab = 'train' | 'stats' | 'settings';
const TABS: [Tab, string][] = [
  ['train', 'Train'],
  ['stats', 'Stats'],
  ['settings', 'Settings'],
];

/** GitHub's mark, from Octicons (MIT). */
function GitHubMark() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor" aria-hidden="true">
      <path d="M8 0c4.42 0 8 3.58 8 8a8.013 8.013 0 0 1-5.45 7.59c-.4.08-.55-.17-.55-.38 0-.27.01-1.13.01-2.2 0-.75-.25-1.23-.54-1.48 1.78-.2 3.65-.88 3.65-3.95 0-.88-.31-1.59-.82-2.15.08-.2.36-1.02-.08-2.12 0 0-.67-.22-2.2.82-.64-.18-1.32-.27-2-.27-.68 0-1.36.09-2 .27-1.53-1.03-2.2-.82-2.2-.82-.44 1.1-.16 1.92-.08 2.12-.51.56-.82 1.28-.82 2.15 0 3.06 1.86 3.75 3.64 3.95-.23.2-.44.55-.51 1.07-.46.21-1.61.55-2.33-.66-.15-.24-.6-.83-1.23-.82-.67.01-.27.38.01.53.34.19.73.9.82 1.13.16.45.68 1.31 2.69.94 0 .67.01 1.3.01 1.49 0 .21-.15.45-.55.38A7.995 7.995 0 0 1 0 8c0-4.42 3.58-8 8-8Z" />
    </svg>
  );
}

export default function App() {
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [attempts, setAttempts] = useState<Attempt[]>(loadAttempts);
  const [notes, setNotes] = useState<Notes>(loadNotes);
  const [sessionId, setSessionId] = useState(() => Date.now());
  const [tab, setTab] = useState<Tab>('train');
  const [settingsSection, setSettingsSection] = useState<SettingsSection>('cases');
  const [mobileNotice, setMobileNotice] = useState(() => isMobile(currentDevice()) && !mobileNoticeDismissed());
  const [shortcutHelp, setShortcutHelp] = useState(false);

  // Data merged in from the cloud replaces what's here without counting as a local change.
  const { state: syncState, sync } = useSync({ settings, attempts, notes }, (d) => {
    setSettings(d.settings);
    setAttempts(d.attempts);
    setNotes(d.notes);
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
  const setNote = useCallback(
    (id: CaseId, text: string) => {
      setNotes((n) => ({ ...n, [id]: { text: text.slice(0, MAX_NOTE_LENGTH), at: Date.now() } }));
      sync.markChanged('notes');
    },
    [sync],
  );
  /** Notes from an imported file: added to these, the newer edit of each one winning. */
  const importNotes = useCallback(
    (imported: Notes) => {
      setNotes((n) => mergeNotes(n, imported));
      sync.markChanged('notes');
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
    saveNotes(notes);
  }, [notes]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [tab]);
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'auto') delete root.dataset.theme;
    else root.dataset.theme = settings.theme;
  }, [settings.theme]);

  // 1 / 2 / 3 switch views, ? lists every shortcut, ` switches Random / Targeted while training.
  useShortcuts((key) => {
    const to = TABS[Number(key) - 1];
    if (/^[1-3]$/.test(key) && to) {
      setTab(to[0]);
      return true;
    }
    if (key === '?') {
      setShortcutHelp(true);
      return true;
    }
    if (key === '`' && tab === 'train') {
      update({ mode: settings.mode === 'random' ? 'targeted' : 'random' });
      return true;
    }
  }, !mobileNotice);
  const closeShortcutHelp = useCallback(() => setShortcutHelp(false), []);

  // The trainer sizes itself to the screen below the header (with on-screen buttons on).
  const header = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const el = header.current;
    if (!el) return;
    const set = () => document.documentElement.style.setProperty('--header-h', `${el.offsetHeight}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const badge = syncBadge(syncState);

  return (
    <div className="app">
      <header className="app-header" ref={header}>
        <div className="header-left">
          <button
            className="brand"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setTab('train')}
            aria-label="PLL Recognition Trainer: go to training"
          >
            <img src={logoUrl} alt="" width={40} height={40} />
            <span>PLL Recognition Trainer</span>
          </button>
        </div>
        <div className="header-right">
          {badge && (
            <span className={`sync-badge ${badge.tone}`} title="Google sync (see Settings → Data)">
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
            notes={notes}
            setNote={setNote}
            sessionId={sessionId}
            newSession={() => setSessionId(Date.now())}
            active={tab === 'train' && !mobileNotice && !shortcutHelp}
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
            notes={notes}
            setNote={setNote}
            importNotes={importNotes}
            syncState={syncState}
            sync={sync}
            section={settingsSection}
            onSection={setSettingsSection}
          />
        )}
        <footer className="app-footer">
          <button
            className="link"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setSettingsSection('feedback');
              setTab('settings');
            }}
          >
            Have feedback or found a bug?
          </button>
          <a
            className="oss-tag"
            href={REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Open source on GitHub"
            title="View the source code on GitHub"
          >
            <GitHubMark />
            <span>Open source</span>
          </a>
        </footer>
      </main>
      {shortcutHelp && <ShortcutHelp settings={settings} onClose={closeShortcutHelp} />}
      {mobileNotice && (
        <MobileNotice
          onContinue={() => {
            dismissMobileNotice();
            setMobileNotice(false);
          }}
        />
      )}
    </div>
  );
}
