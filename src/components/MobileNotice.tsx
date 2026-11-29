import { useEffect, useRef } from 'react';

/** Shown on phones and tablets when the site is opened: the trainer is answered on a keyboard. */
export function MobileNotice({ onContinue }: { onContinue: () => void }) {
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    button.current?.focus();
  }, []);

  return (
    <div className="modal-backdrop">
      <div
        className="modal mobile-notice"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="mobile-notice-title"
        aria-describedby="mobile-notice-text"
      >
        <h3 id="mobile-notice-title">Mobile support is still in progress</h3>
        <div id="mobile-notice-text">
          <p>
            You can answer with the on-screen buttons under the cube. A few things still need a keyboard: practising the
            pre-AUF and AUF, and the keyboard shortcuts.
          </p>
          <p className="muted">Some parts of the site may not look their best on a small screen yet.</p>
        </div>
        <div className="modal-actions">
          <button ref={button} className="primary" onClick={onContinue}>
            Continue
          </button>
        </div>
      </div>
    </div>
  );
}
