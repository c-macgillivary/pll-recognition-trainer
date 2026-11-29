import { useEffect, useRef } from 'react';

const TEXT_FREE = new Set(['checkbox', 'radio', 'range', 'button', 'submit', 'reset', 'color', 'file']);

/**
 * The key, if this keypress can be a shortcut: no Ctrl / Alt / Cmd, not held down, not typed
 * into a text box, and no dialog open.
 */
export function shortcutKey(e: KeyboardEvent): string | null {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return null;
  const t = e.target;
  if (t instanceof HTMLElement) {
    if (t.isContentEditable || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement) return null;
    if (t instanceof HTMLInputElement && !TEXT_FREE.has(t.type)) return null;
  }
  if (document.querySelector('[aria-modal="true"]')) return null;
  return e.key;
}

/** Listen for shortcut keys while `enabled`. Return true from `onKey` to claim the key. */
export function useShortcuts(onKey: (key: string) => boolean | void, enabled = true) {
  const latest = useRef(onKey);
  latest.current = onKey;
  useEffect(() => {
    if (!enabled) return;
    const listener = (e: KeyboardEvent) => {
      const key = shortcutKey(e);
      if (key !== null && latest.current(key)) e.preventDefault();
    };
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, [enabled]);
}

/** One step through a list, wrapping round at either end. */
export const cycle = <T,>(list: readonly T[], current: T, step: number): T =>
  list[(list.indexOf(current) + step + list.length) % list.length];
