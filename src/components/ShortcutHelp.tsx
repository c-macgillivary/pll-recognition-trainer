import { useEffect, useRef, type ReactNode } from 'react';
import { asksPost, asksPre, misclickKeyWorks, type Settings } from '../lib/settings';

/** Every keyboard shortcut, opened with `?`. */
export function ShortcutHelp({ settings, onClose }: { settings: Settings; onClose: () => void }) {
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    close.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === '?') {
        e.preventDefault();
        e.stopImmediatePropagation();
        onClose();
      }
    };
    // Capture, so Esc closes this before the trainer sees it.
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  const k = settings.aufKeys;
  const rows: ([string, ReactNode, string] | false)[] = [
    ['Anywhere', <><kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd></>, 'Train / Stats / Settings'],
    ['', <kbd>?</kbd>, 'Show or hide this list'],
    ['Train', <kbd>Space</kbd>, 'Start, continue, or submit'],
    ['', <kbd>Enter</kbd>, 'Submit; on an empty answer, don’t know'],
    ['', <kbd>Esc</kbd>, 'Pause'],
    settings.misclick && misclickKeyWorks(settings) && ['', <kbd>m</kbd>, 'After a wrong answer: it was a misclick'],
    ['', <><kbd>Shift</kbd> <kbd>N</kbd></>, 'After a miss: write in your notes for the case (Esc to leave)'],
    (asksPre(settings) || asksPost(settings)) && ['', <><kbd>{k.ccw}</kbd> <kbd>{k.cw}</kbd>{k.half && <> <kbd>{k.half}</kbd></>}</>, `AUF keys: U′, U${k.half ? ', U2' : ''}`],
    ['', <kbd>`</kbd>, 'Switch between Random and Targeted'],
    ['Settings', <><kbd>[</kbd> <kbd>]</kbd></>, 'Previous / next section'],
    ['Stats', <><kbd>[</kbd> <kbd>]</kbd></>, 'Previous / next AUF filter'],
  ];

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal shortcut-help" role="dialog" aria-modal="true" aria-labelledby="shortcut-help-title">
        <h3 id="shortcut-help-title">Keyboard shortcuts</h3>
        <table>
          <tbody>
            {rows.filter((r) => r !== false).map(([where, keys, what], i) => (
              <tr key={i} className={where && i ? 'first' : ''}>
                <th scope="row">{where}</th>
                <td className="keys">{keys}</td>
                <td>{what}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="hint">Shortcuts don't work while you're typing in a text box.</p>
        <div className="modal-actions">
          <button ref={close} onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
