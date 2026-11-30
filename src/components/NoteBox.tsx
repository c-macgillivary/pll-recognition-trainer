import { useLayoutEffect, useRef } from 'react';
import type { CaseId } from '../cube/pll';
import { MAX_NOTE_LENGTH } from '../lib/notes';

/**
 * Your notes for the case, editable in place and saved as you type. The trainer ignores keys while
 * it's focused; Esc leaves it so Space goes on again.
 */
export function NoteBox({
  caseId,
  text,
  onChange,
  id,
  shortcut,
}: {
  caseId: CaseId;
  text: string;
  onChange: (text: string) => void;
  id?: string;
  /** The key that jumps to the box, shown in the empty box. */
  shortcut?: string;
}) {
  const box = useRef<HTMLTextAreaElement>(null);
  // Exactly as tall as the text: one line when empty, growing line by line.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [text]);
  return (
    <label className="note-box">
      <span className="note-label">Your notes for {caseId}</span>
      <textarea
        ref={box}
        id={id}
        value={text}
        rows={1}
        maxLength={MAX_NOTE_LENGTH}
        spellCheck
        placeholder={shortcut ? `Add note (${shortcut})` : 'Add note'}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            e.currentTarget.blur();
          }
        }}
      />
    </label>
  );
}
