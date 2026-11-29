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
        <h3 id="mobile-notice-title">Mobile isn't supported yet</h3>
        <div id="mobile-notice-text">
          <p>
            PLL Recognition Trainer is designed for desktop and laptop computers, since each answer is typed on a
            keyboard. Support for phones and tablets is planned for a future update.
          </p>
          <p className="muted">You're welcome to continue, but some features may not work as expected on this device.</p>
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
