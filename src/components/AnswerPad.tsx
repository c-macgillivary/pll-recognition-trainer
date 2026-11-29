import { CASE_IDS, type CaseId } from '../cube/pll';
import { FAMILIES } from '../lib/input';
import type { Settings } from '../lib/settings';
import { CaseIcon, useIconOrientation } from './StatsView';

export type PadPhase = 'idle' | 'running' | 'correct' | 'wrong' | 'paused' | 'summary';

interface Props {
  settings: Settings;
  phase: PadPhase;
  /** Label for the button that starts or continues (idle, paused, summary). */
  startLabel: string;
  /** A case (or, without full names, a letter) was tapped; `ts` is when the finger went down. */
  onCase: (name: string, ts: number) => void;
  onDontKnow: (ts: number) => void;
  onStart: () => void;
  onNext: () => void;
  onPause: () => void;
}

/**
 * On-screen answer buttons: one per case (or per letter without full names), and a row for
 * start / don't know / next / pause. Buttons react on press, not release, so the time is
 * taken when the finger goes down.
 */
export function AnswerPad({ settings, phase, startLabel, onCase, onDontKnow, onStart, onNext, onPause }: Props) {
  const orient = useIconOrientation(settings);
  const names: readonly string[] = settings.fullNames ? CASE_IDS : FAMILIES;
  const pictures = settings.buttonImages && settings.fullNames;
  const retyping = phase === 'wrong' && settings.afterMistake === 'retype';
  const casesLive = phase === 'running' || retyping;

  const action = (label: string, run: () => void, primary = false) => (
    <button key={label} className={primary ? 'primary' : ''} tabIndex={-1} onMouseDown={(e) => e.preventDefault()} onClick={run}>
      {label}
    </button>
  );
  let actions;
  if (phase === 'idle' || phase === 'paused' || phase === 'summary') actions = [action(startLabel, onStart, true)];
  else if (phase === 'running') actions = [action("Don't know", () => onDontKnow(performance.now())), action('Pause', onPause)];
  else if (phase === 'wrong') actions = [action(retyping ? 'Skip' : 'Next', onNext, !retyping), action('Pause', onPause)];
  else actions = [action('Pause', onPause)];

  return (
    <div className={`answer-pad ${pictures ? 'pictures' : ''}`}>
      {phase !== 'summary' && (
        <div className={`pad-cases ${settings.fullNames ? '' : 'letters'}`} role="group" aria-label="Answer">
          {names.map((name) => (
            <button
              key={name}
              tabIndex={-1}
              disabled={!casesLive}
              aria-label={settings.fullNames ? `${name} perm` : `${name} perm (any)`}
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                e.preventDefault();
                onCase(name.toLowerCase(), e.timeStamp > 0 ? e.timeStamp : performance.now());
              }}
            >
              {pictures && <CaseIcon id={name as CaseId} settings={settings} orient={orient} />}
              <span>{name}</span>
            </button>
          ))}
        </div>
      )}
      <div className="pad-actions">{actions}</div>
    </div>
  );
}
