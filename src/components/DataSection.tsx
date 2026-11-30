import { useEffect, useRef, useState, type ReactNode } from 'react';
import { DEFAULT_SETTINGS, type Settings } from '../lib/settings';
import { backupFileName, makeBackup, mergeAttempts, parseBackup, type ImportFile } from '../lib/storage';
import type { Attempt } from '../lib/stats';
import { noteCount, type Notes } from '../lib/notes';

interface Props {
  settings: Settings;
  attempts: Attempt[];
  notes: Notes;
  replaceSettings: (s: Settings) => void;
  /** Notes from a file are added, the newer edit of each one winning. */
  importNotes: (n: Notes) => void;
  /** `reset`: the old stats are gone (cleared / replaced), not just added to. */
  replaceAttempts: (a: Attempt[], reset: boolean) => void;
  /** Shown after the intro: the Google sync controls. */
  children?: ReactNode;
}

const fmtDate = (t: number | string) => new Date(t).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
const plural = (n: number, word: string) => `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`;

function download(text: string, name: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function DataSection({ settings, attempts, notes, replaceSettings, replaceAttempts, importNotes, children }: Props) {
  const [withSettings, setWithSettings] = useState(true);
  const [withStats, setWithStats] = useState(true);
  const [pending, setPending] = useState<ImportFile | null>(null);
  const [message, setMessage] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const exportFile = () => {
    const b = makeBackup({
      settings: withSettings ? settings : undefined,
      notes: withSettings ? notes : undefined,
      attempts: withStats ? attempts : undefined,
    });
    download(JSON.stringify(b), backupFileName(b));
    setMessage(`Saved ${backupFileName(b)}.`);
  };

  const openFile = async (file: File) => {
    try {
      setPending(parseBackup(await file.text()));
      setMessage('');
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Could not read that file.');
    }
  };

  return (
    <section className="card">
      <h3>Data</h3>
      <p className="hint">
        Your settings and {plural(attempts.length, 'answer')} are saved in this browser, for this site address. They stay
        after you close the tab or the browser, but not in private windows or if you clear the site's data, and other
        browsers and devices have their own. Use an export file to back up or move them.
      </p>

      {children}

      <div className="field">
        <div className="field-label">Export</div>
        <label className="check">
          <input type="checkbox" checked={withSettings} onChange={(e) => setWithSettings(e.target.checked)} />
          <span>
            Settings: cases, keys, colours, AUF options, your algorithms
            {noteCount(notes) ? ` and ${noteCount(notes) === 1 ? '1 note' : `${noteCount(notes)} notes`}` : ''}
          </span>
        </label>
        <label className="check">
          <input type="checkbox" checked={withStats} onChange={(e) => setWithStats(e.target.checked)} />
          <span>Stats: {plural(attempts.length, 'answer')}</span>
        </label>
        <button onClick={exportFile} disabled={!withSettings && !withStats}>
          Export file
        </button>
      </div>

      <div className="field">
        <div className="field-label">Import</div>
        <button onClick={() => fileRef.current?.click()}>Import a file…</button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void openFile(f);
            e.target.value = '';
          }}
        />
        <div className="hint">Settings, stats or both, from an export file. Nothing changes until you confirm.</div>
      </div>

      <div className="field">
        <div className="field-label">Start over</div>
        <div className="button-row">
          <button
            className="danger"
            onClick={() => {
              if (confirm(`Delete all ${plural(attempts.length, 'recorded answer')}? This can't be undone.`)) {
                replaceAttempts([], true);
                setMessage('Statistics cleared.');
              }
            }}
          >
            Clear statistics
          </button>
          <button
            className="danger"
            onClick={() => {
              if (confirm('Reset all settings (cases, keys, colours, AUF options, algorithms) to the defaults?')) {
                replaceSettings(DEFAULT_SETTINGS);
                setMessage('Settings reset.');
              }
            }}
          >
            Reset settings
          </button>
        </div>
      </div>
      {message && <div className="hint">{message}</div>}

      {pending && (
        <ImportDialog
          file={pending}
          attempts={attempts}
          onCancel={() => setPending(null)}
          onConfirm={(mode) => {
            const done: string[] = [];
            if (pending.settings) {
              replaceSettings(pending.settings);
              done.push('settings replaced');
            }
            if (pending.notes && noteCount(pending.notes)) {
              importNotes(pending.notes);
              done.push('notes added');
            }
            if (pending.attempts) {
              if (mode === 'add') {
                const { attempts: merged, added } = mergeAttempts(attempts, pending.attempts);
                replaceAttempts(merged, false);
                done.push(`${plural(added, 'answer')} added`);
              } else {
                replaceAttempts(pending.attempts, true);
                done.push(`stats replaced with ${plural(pending.attempts.length, 'answer')}`);
              }
            }
            setPending(null);
            setMessage(`Imported: ${done.join(', ')}.`);
          }}
        />
      )}
    </section>
  );
}

function ImportDialog({
  file,
  attempts,
  onCancel,
  onConfirm,
}: {
  file: ImportFile;
  attempts: Attempt[];
  onCancel: () => void;
  onConfirm: (mode: 'add' | 'replace') => void;
}) {
  const [mode, setMode] = useState<'add' | 'replace'>('add');
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onCancel();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  const stats = file.attempts;
  const title = file.settings && stats ? 'Import your settings and stats?' : file.settings ? 'Import your settings?' : 'Import your stats?';
  const added = stats ? mergeAttempts(attempts, stats).added : 0;
  const times = stats?.map((a) => a.t) ?? [];
  const range = times.length ? ` from ${fmtDate(Math.min(...times))} to ${fmtDate(Math.max(...times))}` : '';

  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="import-title" onClick={(e) => e.stopPropagation()}>
        <h3 id="import-title">{title}</h3>
        {file.exportedAt && <p className="muted small">Exported {fmtDate(file.exportedAt)}.</p>}
        <ul className="import-parts">
          {file.settings && (
            <li>
              <strong>Settings</strong> will replace yours: cases, keys, colours, AUF options and algorithms.
            </li>
          )}
          {file.notes && noteCount(file.notes) > 0 && (
            <li>
              <strong>Notes</strong>: {plural(noteCount(file.notes), 'note')}, added to yours (where both have a note for a
              case, the newer one is kept).
            </li>
          )}
          {stats && (
            <li>
              <strong>Stats</strong>: {plural(stats.length, 'answer')}
              {range}.
            </li>
          )}
        </ul>
        {stats && (
          <div className="radio-group import-mode">
            <label className={`radio ${mode === 'add' ? 'on' : ''}`}>
              <input type="radio" name="import-mode" checked={mode === 'add'} onChange={() => setMode('add')} />
              <span>
                <strong>Add to my stats</strong>
                <span className="hint">
                  {' '}
                  Keeps your {plural(attempts.length, 'answer')} and adds {plural(added, 'new one')}
                  {stats.length > added ? ` (${stats.length - added} already here)` : ''}.
                </span>
              </span>
            </label>
            <label className={`radio ${mode === 'replace' ? 'on' : ''}`}>
              <input type="radio" name="import-mode" checked={mode === 'replace'} onChange={() => setMode('replace')} />
              <span>
                <strong>Replace my stats</strong>
                <span className="hint"> Deletes your current {plural(attempts.length, 'answer')} first.</span>
              </span>
            </label>
          </div>
        )}
        <div className="modal-actions">
          <button onClick={onCancel}>Cancel</button>
          <button className="primary" autoFocus onClick={() => onConfirm(mode)}>
            Import
          </button>
        </div>
      </div>
    </div>
  );
}
