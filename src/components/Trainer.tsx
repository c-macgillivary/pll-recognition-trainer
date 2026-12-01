import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { applyU, AUF_LABEL, describeAufs, makeState, normalize, type CaseId, type LLState } from '../cube/pll';
import { orientation, topRow, type Orientation } from '../cube/colors';
import { describeAnswer, isAufMistake, keysFor, parseInput, prettyCase, type Answer, type InputOptions, type Parsed } from '../lib/input';
import { generateTrial, judge, perAlg, scaleVariation, solutionFor, SIDE_NAME, VARIATION_LIMITS, viewFaces, type Judgement, type Trial } from '../lib/trial';
import { asMisclickCorrect, formatMs, formatPct, summarize, type Attempt } from '../lib/stats';
import { asksPost, asksPre, aufModeOf, misclickKeyWorks, type Settings } from '../lib/settings';
import { IsoCube, viewAngles, type FaceSpec } from './IsoCube';
import { TopView } from './TopView';
import { SessionSummary } from './SessionSummary';
import { NumberField } from './NumberField';
import { RecognitionHelp } from './RecognitionHelp';
import { AnswerPad } from './AnswerPad';
import { PLATFORM } from '../lib/device';
import { noteText, type Notes } from '../lib/notes';
import { NoteBox } from './NoteBox';

type Phase = 'idle' | 'running' | 'correct' | 'wrong' | 'paused' | 'summary';

interface Outcome {
  ms: number;
  judgement: Judgement;
  /** null means "don't know". */
  answer: Answer | null;
}

interface Props {
  settings: Settings;
  update: (patch: Partial<Settings>) => void;
  attempts: Attempt[];
  addAttempt: (a: Attempt) => void;
  /** Your recognition notes, shown (and editable) after a miss on that case. */
  notes: Notes;
  setNote: (id: CaseId, text: string) => void;
  sessionId: number;
  newSession: () => void;
  active: boolean;
}

/** The notes box after a miss, which Shift+N jumps to. */
const MISS_NOTE_ID = 'miss-note';

/** The plain cube on the start and pause screens: yellow top, blue front, red right. */
const IDLE_ORIENT: Orientation = orientation('Y', 'B');

/** How long a complete answer that could still grow waits before it submits by itself. */
const GRACE_MS = 450;
const SOLVED: LLState = { cp: [0, 1, 2, 3], ep: [0, 1, 2, 3] };

const inputOptions = (s: Settings): InputOptions => ({
  letter: !s.fullNames,
  pre: asksPre(s),
  post: asksPost(s),
  keys: s.aufKeys,
  instant: s.instantAuf,
});

/** Complete answers that may submit without Space: depends on which AUFs are typed. */
function autoCandidates(p: Parsed, s: Settings): Answer[] {
  if (p.kind !== 'complete') return [];
  if (asksPost(s)) return s.instantAuf ? p.answers.filter((a) => a.postKeys) : [];
  return s.autoSubmit ? p.answers : [];
}

/** Keyboard event time on the same clock as requestAnimationFrame / performance.now(). */
const eventTime = (e: Event) => (e.timeStamp > 0 && e.timeStamp < 1e11 ? e.timeStamp : performance.now());

const isTyping = (el: EventTarget | null) =>
  el instanceof HTMLElement && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);

/** Face labels and viewing angle for the main view (or the view from behind). */
function viewSetup(s: Settings, hidden = false) {
  const [l, r] = viewFaces(s.view, hidden);
  const angles = viewAngles(s.view === 'FR', s.cubeAngle);
  const labels: [string, string] | undefined = s.faceLabels ? [SIDE_NAME[l], SIDE_NAME[r]] : undefined;
  const frontLabel = hidden ? undefined : s.view === 'FR' ? 0 : 1;
  return { faces: [l, r] as const, ...angles, labels, frontLabel: frontLabel as 0 | 1 | undefined };
}

const faceSpec = (ll: LLState | null, o: Orientation, d: number): FaceSpec => ({
  top: ll ? topRow(ll, o, d) : [o.sides[d], o.sides[d], o.sides[d]],
  base: o.sides[d],
});

export function Trainer(props: Props) {
  const { settings, attempts, sessionId, update } = props;
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  const latest = useRef(props);
  latest.current = props;

  // Mutable trainer state; keystrokes can arrive faster than React re-renders.
  const st = useRef({
    phase: 'idle' as Phase,
    trial: null as Trial | null,
    input: '',
    retype: '',
    outcome: null as Outcome | null,
    shownAt: 0,
    lastKeyAt: 0,
    last: null as CaseId | null,
    timeout: undefined as number | undefined,
    grace: undefined as number | undefined,
    shake: 0,
    /** Answers so far in the current fixed-length session. */
    runCount: 0,
    /** Phase we paused from, so Space can go back to it. */
    pausedFrom: null as Phase | null,
    /** Time already spent on the current case before it was (re)shown, in ms. */
    elapsed: 0,
    /** Bumped whenever a case is (re)shown; restarts the clock on the frame it's painted. */
    showToken: 0,
    /** Readings of a complete answer that is waiting out the grace period. */
    graceAnswers: null as Answer[] | null,
    /**
     * A wrong answer not saved yet, while it can still be called a misclick. It's saved when you
     * move on, so an undo never has to take back something already synced to other devices.
     */
    pending: null as Attempt | null,
  }).current;
  const timerEl = useRef<HTMLSpanElement>(null);

  const clearTimers = () => {
    if (st.timeout !== undefined) window.clearTimeout(st.timeout);
    if (st.grace !== undefined) window.clearTimeout(st.grace);
    st.timeout = undefined;
    st.grace = undefined;
    st.graceAnswers = null;
  };

  /** Save the wrong answer that's waiting in case it was a misclick. */
  const flushPending = () => {
    const a = st.pending;
    st.pending = null;
    if (a) latest.current.addAttempt(a);
  };

  const start = useCallback(() => {
    flushPending();
    clearTimers();
    const { settings, attempts } = latest.current;
    st.trial = generateTrial(settings, attempts, st.last);
    st.last = st.trial.caseId;
    st.input = '';
    st.retype = '';
    st.outcome = null;
    st.phase = 'running';
    st.shownAt = 0;
    st.elapsed = 0;
    st.showToken++;
    st.pausedFrom = null;
    st.shake = 0;
    rerender();
  }, []);

  /** After an answer: the next case, or the summary when a fixed-length session is done. */
  const next = useCallback(() => {
    flushPending();
    const n = latest.current.settings.sessionLength;
    if (n > 0 && st.runCount >= n) {
      clearTimers();
      st.phase = 'summary';
      st.trial = null;
      st.outcome = null;
      st.input = '';
      rerender();
    } else start();
  }, [start]);

  /** Judge and record. `answers` are the possible readings of the input; null means "don't know". */
  const finish = useCallback(
    (ts: number, answers: Answer[] | null) => {
      const { settings, addAttempt, sessionId } = latest.current;
      const t = st.trial;
      if (!t || st.phase !== 'running') return;
      clearTimers();
      const ms = Math.max(0, ts - st.shownAt);
      // An ambiguous input (only F perm next to f keys) counts if any reading of it is right.
      const answer = answers ? (answers.find((a) => judge(t, a).ok) ?? answers[0]) : null;
      const j = judge(t, answer);
      const attempt: Attempt = { t: Date.now(), s: sessionId, c: t.caseId, ms: Math.round(ms), ok: j.ok, m: settings.mode === 'targeted' ? 't' : 'r' };
      attempt.v = t.patternKey;
      if (!j.caseOk) attempt.a = answer ? (t.letter ? answer.family : (answer.caseId ?? answer.family)) : '?';
      const q = t.letter ? 4 : (t.pre ? 1 : 0) | (t.post ? 2 : 0);
      if (q) {
        attempt.q = q;
      }
      if (t.pre || t.post) {
        const rep = solutionFor(t, answer);
        if (t.pre) {
          attempt.ep = rep.pre;
          if (answer) attempt.tp = answer.pre;
          if (j.caseOk && !j.preOk) attempt.pw = 1;
        }
        if (t.post) {
          attempt.eu = rep.post;
          if (answer) attempt.tu = answer.post;
          if (j.caseOk && !j.postOk) attempt.uw = 1;
        }
      }
      if (!j.ok && settings.misclick) st.pending = attempt;
      else addAttempt(attempt);
      st.runCount++;
      st.outcome = { ms, judgement: j, answer };
      if (j.ok) {
        st.phase = 'correct';
        st.timeout = window.setTimeout(() => {
          st.timeout = undefined;
          if (st.phase === 'correct') next();
        }, settings.cooldownMs);
      } else {
        st.phase = 'wrong';
      }
      rerender();
    },
    [next],
  );

  /** The wrong answer was a slip: count it as right (same time) or leave it out, then move on. */
  const misclick = useCallback(() => {
    const a = st.pending;
    if (st.phase !== 'wrong' || !a) return;
    st.pending = null;
    if (latest.current.settings.misclickAs === 'correct') latest.current.addAttempt(asMisclickCorrect(a));
    else st.runCount--;
    next();
  }, [next]);

  /** Hide the case and stop the clock; Space brings back the same case. */
  const pause = useCallback(() => {
    if (st.phase === 'idle' || st.phase === 'paused' || st.phase === 'summary') return;
    // A complete answer only waiting out the grace period was already typed: count it.
    if (st.phase === 'running' && st.grace !== undefined && st.graceAnswers) finish(st.lastKeyAt, st.graceAnswers);
    clearTimers();
    if (st.phase === 'running') st.elapsed = performance.now() - st.shownAt;
    st.pausedFrom = st.phase;
    st.phase = 'paused';
    rerender();
  }, [finish]);

  const resume = useCallback(() => {
    const from = st.pausedFrom;
    st.pausedFrom = null;
    // The paused case was already answered (or was dropped by a settings change): move on.
    if (!st.trial || from === 'correct' || from === null) return next();
    if (from === 'wrong') {
      st.phase = 'wrong';
      rerender();
      return;
    }
    st.phase = 'running';
    st.showToken++; // the clock continues from st.elapsed
    rerender();
  }, [next]);

  /** Space on the start screen, a pause or a summary. A new fixed-length session starts fresh. */
  const begin = useCallback(() => {
    if (st.phase === 'paused') return resume();
    if (latest.current.settings.sessionLength > 0) {
      latest.current.newSession();
      st.runCount = 0;
    }
    start();
  }, [start, resume]);

  const typeChar = useCallback(
    (ch: string, ts: number) => {
      const s = latest.current.settings;
      const next = st.input + ch;
      const p = parseInput(next, inputOptions(s));
      if (p.kind === 'invalid') {
        // Letters that can't continue a case name are just ignored; a wrong AUF key shakes.
        if (isAufMistake(st.input, ch, inputOptions(s))) {
          st.shake++;
          rerender();
        }
        return;
      }
      if (st.grace !== undefined) window.clearTimeout(st.grace);
      st.grace = undefined;
      st.graceAnswers = null;
      st.input = next;
      st.lastKeyAt = ts;
      const candidates = autoCandidates(p, s);
      if (candidates.length) {
        if (!p.extendable) return finish(ts, candidates);
        // e.g. "ja" could still become "j aa": wait a moment, but time it from this key.
        st.graceAnswers = candidates;
        st.grace = window.setTimeout(() => {
          st.grace = undefined;
          st.graceAnswers = null;
          finish(st.lastKeyAt, candidates);
        }, GRACE_MS);
      }
      rerender();
    },
    [finish],
  );

  const submit = useCallback(
    (ts: number, isEnter: boolean) => {
      const p = parseInput(st.input, inputOptions(latest.current.settings));
      if (p.kind === 'complete') return finish(ts, p.answers);
      if (p.kind === 'empty' && isEnter) return finish(ts, null);
      st.shake++;
      rerender();
    },
    [finish],
  );

  const retypeChar = useCallback(
    (ch: string) => {
      const t = st.trial;
      if (!t) return;
      const typed = st.retype + ch;
      const opts = { ...inputOptions(latest.current.settings), pre: t.pre, post: t.post, letter: t.letter, instant: false };
      const p = parseInput(typed, opts);
      if (p.kind === 'invalid') {
        if (isAufMistake(st.retype, ch, opts)) {
          st.shake++;
          rerender();
        }
        return;
      }
      st.retype = typed;
      if (p.answers.some((a) => judge(t, a).ok)) return next();
      rerender();
    },
    [next],
  );

  /** An on-screen button: the whole answer at once. */
  const tapCase = useCallback(
    (name: string, ts: number) => {
      const s = latest.current.settings;
      const t = st.trial;
      if (!t) return;
      if (st.phase === 'running') {
        const p = parseInput(name, inputOptions(s));
        if (p.kind !== 'complete') return;
        st.input = name;
        return finish(ts, p.answers);
      }
      if (st.phase === 'wrong' && s.afterMistake === 'retype') {
        const opts = { ...inputOptions(s), pre: t.pre, post: t.post, letter: t.letter, instant: false };
        const p = parseInput(name, opts);
        if (p.kind === 'complete' && p.answers.some((a) => judge(t, a).ok)) return next();
        st.shake++;
        rerender();
      }
    },
    [finish, next],
  );

  // Keyboard handling.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!latest.current.active || e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return;
      const key = e.key;
      const isSubmit = key === 'Enter' || key === ' ';
      const isLetter = key.length === 1 && /^[a-z]$/i.test(key);
      if (isSubmit || isLetter || key === 'Backspace' || key === 'Escape') e.preventDefault();
      if (e.repeat) return;
      const ts = eventTime(e);
      switch (st.phase) {
        case 'idle':
        case 'paused':
        case 'summary':
          if (isSubmit) begin();
          return;
        case 'running':
          if (key === 'Escape') return pause();
          if (key === 'Backspace') {
            if (st.grace !== undefined) window.clearTimeout(st.grace);
            st.grace = undefined;
            st.graceAnswers = null;
            st.input = st.input.slice(0, -1);
            rerender();
            return;
          }
          if (isSubmit) return submit(ts, key === 'Enter');
          if (isLetter) return typeChar(key.toLowerCase(), ts);
          return;
        case 'correct':
          if (key === 'Escape') pause();
          return;
        case 'wrong': {
          if (key === 'Escape') return pause();
          if (key === 'N' && e.shiftKey) {
            document.getElementById(MISS_NOTE_ID)?.focus();
            return;
          }
          const s = latest.current.settings;
          if (key.toLowerCase() === 'm' && s.misclick && misclickKeyWorks(s)) return misclick();
          if (latest.current.settings.afterMistake === 'key' || key === 'Enter') {
            if (isSubmit) next();
            return;
          }
          if (key === 'Backspace') {
            st.retype = st.retype.slice(0, -1);
            rerender();
            return;
          }
          if (isLetter) retypeChar(key.toLowerCase());
          return;
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [begin, next, pause, submit, typeChar, retypeChar, misclick]);

  // A wrong answer still waiting on a possible misclick is saved if the page closes.
  useEffect(() => {
    const save = () => flushSync(flushPending);
    window.addEventListener('pagehide', save);
    return () => {
      window.removeEventListener('pagehide', save);
      flushPending();
    };
  }, []);

  // Pause when the tab / window loses focus, or the user switches to another view.
  useEffect(() => {
    const onAway = () => {
      if (document.hidden || !document.hasFocus()) {
        if (st.phase === 'running' || st.phase === 'correct') pause();
      }
    };
    document.addEventListener('visibilitychange', onAway);
    window.addEventListener('blur', onAway);
    return () => {
      document.removeEventListener('visibilitychange', onAway);
      window.removeEventListener('blur', onAway);
    };
  }, [pause]);

  useEffect(() => {
    if (!props.active) pause();
  }, [props.active, pause]);

  // Changing what an answer means (AUFs, keys, cases, algorithms, colours) invalidates the
  // current case: a running one is replaced, a paused one is dropped.
  const trialKey = JSON.stringify([
    settings.preAuf,
    settings.postAuf,
    settings.fullNames,
    settings.instantAuf,
    settings.aufKeys,
    settings.algs,
    settings.crossColors,
  ]);
  const firstSettings = useRef(true);
  useEffect(() => {
    if (firstSettings.current) {
      firstSettings.current = false;
      return;
    }
    if (st.phase === 'running') start();
    else if (st.phase === 'paused' && st.pausedFrom === 'running') {
      st.trial = null;
      st.pausedFrom = null;
    }
  }, [trialKey]);

  // Changing the session length ends the current session.
  const firstLength = useRef(true);
  useEffect(() => {
    if (firstLength.current) {
      firstLength.current = false;
      return;
    }
    flushPending();
    clearTimers();
    st.phase = 'idle';
    st.trial = null;
    st.outcome = null;
    st.runCount = 0;
    rerender();
  }, [settings.sessionLength]);

  const newSession = () => {
    flushPending();
    props.newSession();
    st.runCount = 0;
    if (settings.sessionLength > 0) {
      clearTimers();
      st.phase = 'idle';
      st.trial = null;
      st.outcome = null;
    }
    rerender();
  };

  useEffect(() => () => clearTimers(), []);

  // Start (or continue) the clock on the frame where the case is painted.
  const showToken = st.showToken;
  useLayoutEffect(() => {
    if (st.phase !== 'running' || !st.trial) return;
    const token = st.showToken;
    const already = st.elapsed;
    st.shownAt = performance.now() - already;
    const raf = requestAnimationFrame((ts) => {
      if (st.showToken === token && st.phase === 'running') st.shownAt = ts - already;
    });
    return () => cancelAnimationFrame(raf);
  }, [showToken]);

  // Running timer display (updated outside React).
  const running = st.phase === 'running';
  useEffect(() => {
    if (!running || !settings.showTimer) return;
    let raf = 0;
    const tick = () => {
      if (timerEl.current) timerEl.current.textContent = formatMs(performance.now() - st.shownAt, 1);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [running, showToken, settings.showTimer]);

  const session = useMemo(
    () => summarize(attempts.filter((a) => a.s === sessionId && (a.q ?? 0) === aufModeOf(settings))),
    [attempts, sessionId, settings],
  );
  const runAttempts = useMemo(
    () => (st.phase === 'summary' ? attempts.filter((a) => a.s === sessionId) : []),
    [attempts, sessionId, st.phase],
  );
  const length = Number.isFinite(settings.sessionLength) ? settings.sessionLength : 0;

  const t = st.trial;
  // While paused the case is hidden behind a plain cube.
  const shown = st.phase === 'paused' ? null : t;
  const orient = shown?.orient ?? IDLE_ORIENT;
  const main = viewSetup(settings);
  const hiddenFaces = viewFaces(settings.view, true);
  // The picture's turn and shift belong to the case, so they stay put through a reveal or pause.
  // The amount is applied here, so moving the slider changes the case on screen too.
  const vary = settings.varyCube && shown?.variation ? scaleVariation(shown.variation, settings.varyAmount) : undefined;
  // With variation on, the cube is drawn in a frame with room for the largest one, so the
  // picture keeps its size and place from case to case (even paused, with no case shown).
  const frame = settings.varyCube
    ? { yaw: main.yaw, pitch: main.pitch, slack: scaleVariation(VARIATION_LIMITS, settings.varyAmount) }
    : undefined;
  // On-screen buttons: the cube, answer and buttons are sized to fit the screen together.
  const pad = settings.answerButtons;
  const fit = pad && st.phase !== 'summary';
  // On a phone with buttons there's no keyboard to describe or to show typing.
  const touchOnly = pad && PLATFORM === 'mobile';
  const startLabel =
    st.phase === 'paused'
      ? st.pausedFrom === 'running' && st.trial
        ? 'Back to the case'
        : 'Continue'
      : st.phase === 'summary'
        ? 'Start a new session'
        : length > 0
          ? `Start a ${length}-case session`
          : 'Start';

  return (
    <div className={`trainer ${fit ? 'fit' : ''}`}>
      <div className="trainer-fit">
      <div className="toolbar">
        <div className="segmented" role="group" aria-label="Mode">
          {(['random', 'targeted'] as const).map((mode) => (
            <button
              key={mode}
              className={settings.mode === mode ? 'on' : ''}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => update({ mode })}
            >
              {mode === 'random' ? 'Random' : 'Targeted'}
            </button>
          ))}
        </div>
      </div>

      {st.phase === 'summary' ? (
        <SessionSummary run={runAttempts} all={attempts} settings={settings} />
      ) : (
      <div className={`play phase-${st.phase} ${st.phase === 'wrong' && st.outcome && !st.outcome.answer ? 'unknown' : ''}`}>
        <div className="cube-col">
          <IsoCube
            key={shown?.id ?? 'idle'}
            left={faceSpec(shown?.ll ?? null, orient, main.faces[0])}
            right={faceSpec(shown?.ll ?? null, orient, main.faces[1])}
            up={orient.up}
            colors={settings.colors}
            f2lGray={settings.f2l === 'gray'}
            yaw={main.yaw + (vary?.yaw ?? 0)}
            pitch={main.pitch + (vary?.pitch ?? 0)}
            roll={vary?.roll}
            shift={vary && { x: vary.x, y: vary.y }}
            frame={frame}
            labels={main.labels}
            frontLabel={main.frontLabel}
            flaps={
              st.phase === 'wrong' && t
                ? { left: topRow(t.ll, t.orient, hiddenFaces[0]), right: topRow(t.ll, t.orient, hiddenFaces[1]) }
                : null
            }
            reserveFlaps
            shadow
            className={`cube-main ${shown ? '' : 'dim'}`}
            title={shown ? 'PLL case' : 'Cube'}
          />
        </div>

        <div className="side-col">
          {(st.phase === 'idle' || st.phase === 'paused') && (
            <div className="start-card">
              <div className="start-title">{st.phase === 'paused' ? 'Paused' : 'Ready?'}</div>
              <div className="press">
                {pad ? (
                  <>
                    Tap <strong>{startLabel}</strong>
                    {!touchOnly && (
                      <>
                        {' '}or press <kbd>Space</kbd>
                      </>
                    )}
                  </>
                ) : (
                  <>
                    Press <kbd>Space</kbd> to{' '}
                    {st.phase === 'paused'
                      ? st.pausedFrom === 'running' && st.trial
                        ? 'go back to the case'
                        : 'continue'
                      : length > 0
                        ? `start a ${length}-case session`
                        : 'start'}
                  </>
                )}
              </div>
              {st.phase === 'paused' && (
                <div className="muted small paused-note">
                  {st.pausedFrom === 'running' && st.trial
                    ? `The case is hidden and the timer stopped at ${formatMs(st.elapsed, 1)}s.`
                    : 'The next case comes up when you continue.'}
                  {length > 0 && ` ${st.runCount} of ${length} done.`}
                </div>
              )}
              {pad ? (
                <ButtonHelp settings={settings} />
              ) : (
                <>
                  <KeyHelp settings={settings} />
                  <div className="muted small">
                    <kbd>?</kbd> shows every keyboard shortcut
                  </div>
                </>
              )}
            </div>
          )}
          {length > 0 && (st.phase === 'running' || st.phase === 'correct' || st.phase === 'wrong') && (
            <div className="run-progress" aria-label={`Case ${Math.min(st.runCount + (st.phase === 'running' ? 1 : 0), length)} of ${length}`}>
              <div className="run-progress-text">
                Case {Math.min(st.runCount + (st.phase === 'running' ? 1 : 0), length)} <span className="muted">of {length}</span>
              </div>
              <div className="run-progress-bar">
                <div style={{ width: `${(Math.min(st.runCount, length) / length) * 100}%` }} />
              </div>
            </div>
          )}
          {st.phase === 'running' && (
            <>
              <div className={`timer ${settings.showTimer ? '' : 'hidden'}`}>
                <span ref={timerEl}>0.0</span>
              </div>
              {!touchOnly && <InputDisplay key={st.shake} text={st.input} settings={settings} shake={st.shake > 0} />}
            </>
          )}
          {st.phase === 'correct' && st.outcome && (
            <div className="verdict good">
              <span className="verdict-mark">✓</span> Correct
              <span className="verdict-time">{formatMs(st.outcome.ms)}s</span>
            </div>
          )}
          {st.phase === 'wrong' && st.outcome && t && (
            <>
              <WrongVerdict
                trial={t}
                outcome={st.outcome}
                onMisclick={settings.misclick && st.pending ? misclick : undefined}
                verb={settings.answerButtons ? 'pressed' : 'typed'}
                showKey={!touchOnly && misclickKeyWorks(settings)}
              />
              <Reveal
                trial={t}
                settings={settings}
                retype={st.retype}
                shake={st.shake}
                caseWrong={!st.outcome.judgement.caseOk}
                answer={st.outcome.answer}
                note={noteText(props.notes, t.caseId)}
                setNote={(text) => props.setNote(t.caseId, text)}
                // An AUF that was given wrong: its correct value is shown in green.
                preWrong={!!st.outcome.answer && !st.outcome.judgement.preOk}
                postWrong={!!st.outcome.answer && !st.outcome.judgement.postOk}
              />
            </>
          )}
        </div>
      </div>
      )}

      {pad && (
        <AnswerPad
          settings={settings}
          phase={st.phase}
          startLabel={startLabel}
          onCase={tapCase}
          onDontKnow={(ts) => finish(ts, null)}
          onStart={begin}
          onNext={next}
          onPause={pause}
        />
      )}
      </div>

      <div className="session-bar">
        <Stat label="Solves" value={String(session.count)} />
        <Stat label="Accuracy" value={formatPct(session.accuracy)} />
        <Stat label="Mean" value={formatMs(session.mean)} />
        <Stat label="ao5" value={formatMs(session.ao5)} />
        <Stat label="ao12" value={formatMs(session.ao12)} />
        <Stat label="Best" value={formatMs(session.best)} />
        <Stat label="Streak" value={String(session.streak)} />
        <label className="session-length" title="Cases per session. 0 = endless">
          <span className="muted">Cases per session</span>
          <NumberField value={length} min={0} max={1000} onCommit={(n) => update({ sessionLength: n })} ariaLabel="Cases per session (0 = endless)" />
          {length === 0 && <span className="muted">(endless)</span>}
        </label>
        <button className="link" onMouseDown={(e) => e.preventDefault()} onClick={newSession} title="Start a new session (all-time stats are kept)">
          New session
        </button>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="stat">
      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
    </div>
  );
}

function AufChip({ value, kind, faded }: { value: number; kind: 'pre' | 'post'; faded?: boolean }) {
  return (
    <span className={`auf ${kind} ${faded ? 'none' : ''}`} title={kind === 'pre' ? 'Pre-AUF (before the algorithm)' : 'AUF after the algorithm'}>
      <span className="auf-tag">{kind === 'pre' ? 'pre' : 'after'}</span>
      {AUF_LABEL[value]}
    </span>
  );
}

function InputDisplay({ text, settings, shake }: { text: string; settings: Settings; shake: boolean }) {
  const p = parseInput(text, inputOptions(settings));
  let body: ReactNode;
  if (p.kind === 'empty') {
    const parts = [asksPre(settings) && 'pre-AUF', 'case', asksPost(settings) && 'AUF'].filter(Boolean).join(' + ');
    body = (
      <span className="placeholder">
        {settings.answerButtons ? 'tap or type the ' : !settings.fullNames || parts === 'case' ? 'type the ' : ''}
        {!settings.fullNames ? 'letter…' : parts === 'case' ? 'case…' : `${parts}…`}
      </span>
    );
  } else if (p.shown) {
    const complete = p.kind === 'complete';
    body = (
      <>
        {asksPre(settings) && (p.shown.pre !== null || complete) && <AufChip kind="pre" value={p.shown.pre ?? 0} faded={p.shown.pre === null} />}
        {p.shown.caseText && <span className="case">{prettyCase(p.shown.caseText)}</span>}
        {asksPost(settings) && (p.shown.post !== null || complete) && <AufChip kind="post" value={p.shown.post ?? 0} faded={p.shown.post === null} />}
      </>
    );
  } else body = <span>{text}</span>;
  return (
    <div className={`input-display ${shake ? 'shake' : ''}`}>
      {body}
      <span className="caret" />
    </div>
  );
}

/**
 * The answer given with AUFs on, as "none – Ga – U'", with only the wrong parts in red: a wrong
 * AUF, or the part of the case name that's wrong (just the "a" of Ga when it was Gc).
 */
function AnswerParts({ trial, answer, judgement }: { trial: Trial; answer: Answer; judgement: Judgement }) {
  const bad = (text: string) => <span className="wrong-part">{text}</span>;
  const auf = (value: number, ok: boolean) => (ok ? <span>{AUF_LABEL[value]}</span> : bad(AUF_LABEL[value]));
  const typed = answer.caseId ?? answer.family;
  let caseText: ReactNode = typed;
  if (!judgement.caseOk) {
    // Right letter, wrong case (Ga for Gc): only the part after the letter is wrong.
    const sameLetter = !trial.letter && answer.family === trial.caseId[0] && typed.length > answer.family.length;
    caseText = sameLetter ? (
      <>
        {answer.family}
        {bad(typed.slice(answer.family.length))}
      </>
    ) : (
      bad(typed)
    );
  }
  // Separators are their own elements with fixed spacing, so they line up in every browser and font.
  const sep = <span aria-hidden="true">–</span>;
  return (
    <span className="answer-parts">
      {trial.pre && (
        <>
          {auf(answer.pre, judgement.preOk)}
          {sep}
        </>
      )}
      <span>{caseText}</span>
      {trial.post && (
        <>
          {sep}
          {auf(answer.post, judgement.postOk)}
        </>
      )}
    </span>
  );
}

function WrongVerdict({
  trial,
  outcome,
  onMisclick,
  showKey,
  verb,
}: {
  trial: Trial;
  outcome: Outcome;
  /** How answers are given: on-screen buttons are pressed, keys typed. */
  verb: 'pressed' | 'typed';
  /** Set when the answer can still be called a misclick. */
  onMisclick?: () => void;
  showKey: boolean;
}) {
  const misclickButton = onMisclick && (
    <button
      className="misclick"
      onMouseDown={(e) => e.preventDefault()}
      onClick={onMisclick}
      title="It was a slip of the finger: you knew the case"
    >
      Misclick{showKey && <kbd>M</kbd>}
    </button>
  );
  // "Don't know" isn't a wrong answer, so it isn't called one (it still counts as a miss in the stats).
  if (!outcome.answer) {
    return (
      <div className="verdict unknown">
        <div>
          Here's the answer
          <span className="verdict-time">{formatMs(outcome.ms)}s</span>
        </div>
        {misclickButton && <div className="verdict-detail">{misclickButton}</div>}
      </div>
    );
  }
  const j = outcome.judgement;
  const title = !j.caseOk ? 'Not quite' : !j.preOk && !j.postOk ? 'Wrong AUFs' : !j.preOk ? 'Wrong pre-AUF' : 'Wrong AUF';
  return (
    <div className="verdict bad">
      <div>
        <span className="verdict-mark">✗</span> {title}
        <span className="verdict-time">{formatMs(outcome.ms)}s</span>
      </div>
      <div className="verdict-detail">
        <span>
          You {verb}
          {trial.pre || trial.post ? ': ' : ' '}
          <strong>
            {trial.pre || trial.post ? (
              <AnswerParts trial={trial} answer={outcome.answer} judgement={outcome.judgement} />
            ) : (
              describeAnswer(outcome.answer, trial.pre, trial.post)
            )}
          </strong>
        </span>
        {misclickButton}
      </div>
    </div>
  );
}

function Reveal({
  trial,
  settings,
  retype,
  shake,
  caseWrong,
  answer,
  note,
  setNote,
  preWrong,
  postWrong,
}: {
  trial: Trial;
  settings: Settings;
  retype: string;
  shake: number;
  /** Recognition rules only help when the case itself was missed, not just the AUF. */
  caseWrong: boolean;
  /** What was answered: a valid pre-AUF picks the solution shown. */
  answer: Answer | null;
  note: string;
  setNote: (text: string) => void;
  /** The pre-AUF / AUF after was answered wrong: its correct value is shown in green. */
  preWrong: boolean;
  postWrong: boolean;
}) {
  // The most efficient solution, or the one that goes with a valid pre-AUF that was given.
  const rep = solutionFor(trial, answer);
  const anyAuf = trial.pre || trial.post;
  const main = viewSetup(settings);
  const keys = keysFor(trial.caseId, trial.pre ? rep.pre : null, trial.post ? rep.post : null, settings.aufKeys, trial.letter);
  const atAlgAngle = applyU(trial.ll, rep.pre);
  const afterAlg = makeState(SOLVED, 0, rep.post);
  const each = perAlg(trial.expected, trial.algs.length);
  const symmetric = trial.pre && trial.post && trial.expected.pairs.filter((p) => p.alg === rep.alg).length > 1;
  const aufText = (pre: number, post: number) =>
    [trial.pre && `${AUF_LABEL[pre]} before`, trial.post && `${AUF_LABEL[post]} after`].filter(Boolean).join(', ');
  return (
    <div className="reveal">
      <div className="reveal-answer">
        <div className="reveal-case">{trial.caseId}</div>
        {anyAuf && (
          <div className="reveal-aufs">
            {trial.pre && (
              <span>
                before: <strong className={preWrong ? 'right-part' : undefined}>{trial.post ? AUF_LABEL[rep.pre] : describeAufs(trial.expected.pre)}</strong>
              </span>
            )}
            {trial.post && (
              <span>
                after: <strong className={postWrong ? 'right-part' : undefined}>{trial.pre ? AUF_LABEL[rep.post] : describeAufs(trial.expected.post)}</strong>
              </span>
            )}
          </div>
        )}
        {symmetric && <div className="muted small">Symmetric: other angles work too, with a matching AUF after.</div>}
        <ContinueHint settings={settings} keys={keys} button={trial.letter ? keys.toUpperCase() : trial.caseId} retype={retype} shake={shake} />
        <ul className="reveal-algs">
          {each.map((sol) => (
            <li key={sol.alg} className={sol.alg === rep.alg && each.length > 1 ? 'best' : ''}>
              <code className="alg">{trial.algs[sol.alg]}</code>
              {anyAuf && each.length > 1 && <span className="muted small"> — {aufText(sol.pre, sol.post)}</span>}
            </li>
          ))}
        </ul>
      </div>
      <NoteBox
        caseId={trial.caseId}
        text={note}
        onChange={setNote}
        id={MISS_NOTE_ID}
        shortcut={settings.answerButtons && PLATFORM === 'mobile' ? undefined : 'Shift+N'}
      />
      {caseWrong && (
        <RecognitionHelp
          view={trial.pattern}
          base={trial.ll.cp[viewFaces(trial.view)[0]]}
          orient={trial.orient}
          colors={settings.colors}
        />
      )}
      <div className="reveal-figs">
        <figure>
          {anyAuf ? (
            <TopView ll={atAlgAngle} orient={trial.orient} colors={settings.colors} arrows={normalize(atAlgAngle)} className="top-small" title="At your algorithm's angle" />
          ) : (
            <TopView ll={trial.ll} orient={trial.orient} colors={settings.colors} arrows={normalize(trial.ll)} className="top-small" title="Top view" />
          )}
          <figcaption>
            {anyAuf ? (rep.pre ? `After ${AUF_LABEL[rep.pre]}: alg angle` : 'Alg angle, no pre-AUF') : 'From above, front at the bottom'}
          </figcaption>
        </figure>
        {trial.post && (
          <figure>
            <IsoCube
              left={faceSpec(afterAlg, trial.orient, main.faces[0])}
              right={faceSpec(afterAlg, trial.orient, main.faces[1])}
              up={trial.orient.up}
              colors={settings.colors}
              f2lGray={settings.f2l === 'gray'}
              yaw={main.yaw}
              pitch={main.pitch}
              className="cube-small"
              title="Right after the algorithm"
            />
            <figcaption>{rep.post ? `After the alg: ${AUF_LABEL[rep.post]} left` : 'After the alg: solved'}</figcaption>
          </figure>
        )}
      </div>
    </div>
  );
}

/**
 * How to go on after a wrong answer, right under the answer. With on-screen buttons those are
 * what's hinted (typing still works); otherwise the keys, AUFs included.
 */
function ContinueHint({
  settings,
  keys,
  button,
  retype,
  shake,
}: {
  settings: Settings;
  /** What to type to go on. */
  keys: string;
  /** The answer button to tap to go on. */
  button: string;
  retype: string;
  shake: number;
}) {
  const retyping = settings.afterMistake === 'retype';
  if (settings.answerButtons) {
    return (
      <div key={shake} className={`continue ${shake ? 'shake' : ''}`}>
        Press <strong>{retyping ? button : 'Next'}</strong> to continue
      </div>
    );
  }
  if (!retyping) {
    return (
      <div className="continue">
        Press <kbd>Space</kbd> to continue
      </div>
    );
  }
  return (
    <div className="continue">
      Type <kbd>{keys}</kbd> to continue{' '}
      <span key={shake} className={`retype ${shake ? 'shake' : ''}`}>
        {retype}
      </span>
    </div>
  );
}

/** How to answer with the on-screen buttons. Typing still works where there's a keyboard. */
export function ButtonHelp({ settings }: { settings: Settings }) {
  return (
    <ul className="key-help">
      <li>Tap the {settings.fullNames ? 'case' : 'letter'} in the buttons under the cube</li>
      <li>
        <strong>Don't know</strong> and <strong>Pause</strong> are under them
      </li>
      {settings.misclick && (
        <li>
          Tapped the wrong one? <strong>Misclick</strong> takes it back
        </li>
      )}
      {PLATFORM !== 'mobile' && (
        <li>
          Typing works too: <kbd>?</kbd> shows the keyboard shortcuts
        </li>
      )}
    </ul>
  );
}

export function KeyHelp({ settings }: { settings: Settings }) {
  const k = settings.aufKeys;
  const misclickLine = settings.misclick && misclickKeyWorks(settings) && (
    <li>
      <kbd>M</kbd> after a wrong answer = it was a misclick
    </li>
  );
  const u2 = k.half ? (
    <>
      <kbd>{k.half}</kbd>
      {!settings.instantAuf && (
        <>
          {' '}
          or <kbd>{k.cw + k.cw}</kbd>
        </>
      )}
    </>
  ) : (
    <kbd>{k.cw + k.cw}</kbd>
  );
  const keyList = (
    <>
      <kbd>{k.ccw}</kbd> = U′, <kbd>{k.cw}</kbd> = U, {u2} = U2
    </>
  );
  if (!settings.fullNames) {
    return (
      <ul className="key-help">
        <li>
          Type the letter: <kbd>g</kbd> for any G perm, <kbd>j</kbd> for either J, <kbd>v</kbd>…
        </li>
        <li>{settings.autoSubmit ? 'It submits straight away' : 'Then press Space'}</li>
        <li>
          <kbd>Enter</kbd> on an empty answer = don't know · <kbd>Esc</kbd> = pause
        </li>
        {misclickLine}
      </ul>
    );
  }
  const example = keysFor('Ga', settings.preAuf ? 1 : null, settings.postAuf ? 3 : null, k);
  return (
    <ul className="key-help">
      <li>
        Type the case name: <kbd>aa</kbd> <kbd>gd</kbd> <kbd>v</kbd> (capitals optional)
      </li>
      {(settings.preAuf || settings.postAuf) && (
        <li>
          {settings.preAuf && settings.postAuf
            ? 'Pre-AUF before the name, AUF after it'
            : settings.preAuf
              ? 'Pre-AUF (the U turn before your alg) before the name'
              : 'AUF (the U turn after your alg) after the name'}
          : {keyList}. For example <kbd>{example}</kbd>
        </li>
      )}
      <li>
        {settings.postAuf
          ? settings.instantAuf
            ? 'The AUF key submits; Space = no AUF'
            : 'Then press Space'
          : settings.autoSubmit
            ? 'It submits as soon as the answer is complete'
            : 'Then press Space'}
      </li>
      <li>
        <kbd>Enter</kbd> on an empty answer = don't know · <kbd>Esc</kbd> = pause
      </li>
      {misclickLine}
    </ul>
  );
}
