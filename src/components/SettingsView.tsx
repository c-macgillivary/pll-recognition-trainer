import { useEffect, useId, useState, type ReactNode } from 'react';
import { AUF_LABEL, CASE_IDS, CASES, normalize, type CaseId } from '../cube/pll';
import { GROUPS, groupPicture, type GroupId } from '../cube/recognition';
import { MiniStrip } from './RecognitionHelp';
import { viewOptions } from '../lib/trial';
import { analyseAlg, splitAlgs } from '../cube/algs';
import { COLOR_KEYS, COLOR_NAMES, DEFAULT_COLORS, opposite, orientation, type ColorKey, type Orientation } from '../cube/colors';
import { keysFor, validAufKeys, type AufKeys } from '../lib/input';
import { asksPost, asksPre, misclickKeyWorks, VARY_MAX, VARY_MIN, type Settings } from '../lib/settings';
import type { Attempt } from '../lib/stats';
import { TopView } from './TopView';
import { useIconOrientation } from './StatsView';
import { ButtonHelp, KeyHelp } from './Trainer';
import { DataSection } from './DataSection';
import { noteText, type Notes } from '../lib/notes';
import { NoteBox } from './NoteBox';
import { SyncSection } from './SyncSection';
import type { SyncController, SyncState } from '../sync/controller';
import { NumberField } from './NumberField';
import { Slider } from './Slider';
import { cycle, useShortcuts } from '../lib/shortcuts';
import { PLATFORM } from '../lib/device';
import { FeedbackSection } from './FeedbackSection';

interface Props {
  settings: Settings;
  update: (patch: Partial<Settings>) => void;
  replaceSettings: (s: Settings) => void;
  attempts: Attempt[];
  replaceAttempts: (a: Attempt[], reset: boolean) => void;
  notes: Notes;
  setNote: (id: CaseId, text: string) => void;
  importNotes: (n: Notes) => void;
  syncState: SyncState;
  sync: SyncController;
  section: SettingsSection;
  onSection: (section: SettingsSection) => void;
}

export type SettingsSection = 'cases' | 'input' | 'cube' | 'algs' | 'data' | 'feedback';

const SECTIONS: [SettingsSection, string][] = [
  ['cases', 'Case selection'],
  ['input', 'Input'],
  ['cube', 'Appearance'],
  ['algs', 'Your algorithms'],
  ['data', 'Data'],
  ['feedback', 'Feedback'],
];

/** One section at a time, picked from the menu (a sidebar, or a row on narrow screens). */
export function SettingsView({
  settings,
  update,
  replaceSettings,
  attempts,
  replaceAttempts,
  notes,
  setNote,
  importNotes,
  syncState,
  sync,
  section,
  onSection,
}: Props) {
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [section]);
  // [ and ] step through the sections.
  useShortcuts((key) => {
    if (key !== '[' && key !== ']') return;
    onSection(cycle(SECTIONS.map(([id]) => id), section, key === ']' ? 1 : -1));
    return true;
  });

  return (
    <div className="settings-layout">
      <nav className="settings-nav" aria-label="Settings sections">
        {SECTIONS.map(([id, label]) => (
          <button key={id} className={section === id ? 'on' : ''} aria-current={section === id ? 'page' : undefined} onClick={() => onSection(id)}>
            {label}
          </button>
        ))}
      </nav>
      <div className="settings-panel">
        {section === 'cases' && <CasesSection settings={settings} update={update} />}
        {section === 'input' && <InputSection settings={settings} update={update} />}
        {section === 'cube' && <AppearanceSection settings={settings} update={update} />}
        {section === 'algs' && <AlgsSection settings={settings} update={update} notes={notes} setNote={setNote} />}
        {section === 'data' && (
          <DataSection
            settings={settings}
            attempts={attempts}
            notes={notes}
            replaceSettings={replaceSettings}
            replaceAttempts={replaceAttempts}
            importNotes={importNotes}
          >
            <SyncSection state={syncState} sync={sync} />
          </DataSection>
        )}
        {section === 'feedback' && <FeedbackSection />}
      </div>
    </div>
  );
}

type SectionProps = { settings: Settings; update: (patch: Partial<Settings>) => void };

function CasesSection({ settings, update }: SectionProps) {
  return (
    <section className="card">
      <h3>Case selection</h3>

      <RecognitionGroups settings={settings} update={update} />

      <div className="field">
        <div className="field-label">Random mode</div>
        <Radio
          value={settings.distribution}
          onChange={(distribution) => update({ distribution })}
          options={[
            ['equal', 'Every case equally often'],
            ['realistic', 'As often as in real solves (H and N perms rarer)'],
          ]}
        />
      </div>

      <div className="field">
        <Slider
          id="focus"
          label="Targeted mode focus"
          min={0.5}
          max={4}
          step={0.25}
          value={settings.focus}
          format={focusLabel}
          ends={['Gentle', 'Very strong']}
          onChange={(focus) => update({ focus })}
        />
        <div className="hint">
          How much more often slow and missed cases come up. Each case is tracked separately from every angle you can see
          it from; angles you haven't had yet count as hard, and everything keeps showing up now and then.
        </div>
      </div>

      <Check checked={settings.avoidRepeat} onChange={(avoidRepeat) => update({ avoidRepeat })}>
        Never show the same case twice in a row
      </Check>

      <div className="field">
        <label className="field-label">
          Cases per session{' '}
          <NumberField
            value={settings.sessionLength || 0}
            min={0}
            max={1000}
            onCommit={(n) => update({ sessionLength: n })}
            ariaLabel="Cases per session (0 = endless)"
          />
        </label>
        <div className="hint">0 = endless. Otherwise a session ends after that many cases with a summary.</div>
      </div>
    </section>
  );
}

/** The group pictures show the pattern, not a real cube: blue for the first colour, red for the next. */
const GROUP_PICTURE_ORIENT = orientation('Y', 'B');

function RecognitionGroups({ settings, update }: SectionProps) {
  const orient = GROUP_PICTURE_ORIENT;
  const on = new Set(settings.groups);
  const ids = GROUPS.map((g) => g.id);
  const allOn = ids.every((id) => on.has(id));
  const toggle = (id: GroupId) => {
    const next = new Set(on);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    update({ groups: ids.filter((g) => next.has(g)) });
  };
  const views = viewOptions(settings).length;
  return (
    <div className="field">
      <div className="field-label">Recognition groups</div>
      <div className="hint">
        Practise only cases that look a certain way from the two sides you see. The pictures show what defines each
        group.
      </div>
      <div className="button-row group-actions">
        <button className="chip-btn" onClick={() => update({ groups: allOn ? [] : ids })}>
          {allOn ? 'Deselect all' : 'Select all'}
        </button>
      </div>
      <div className="group-grid">
        {GROUPS.map((g) => {
          const pic = groupPicture(g.id);
          return (
            <button key={g.id} className={`group-toggle ${on.has(g.id) ? 'on' : ''}`} onClick={() => toggle(g.id)} aria-pressed={on.has(g.id)} title={g.look}>
              <MiniStrip view={pic.view} shows={pic.shows} base={0} orient={orient} colors={settings.colors} />
              <span>{g.name}</span>
            </button>
          );
        })}
      </div>
      <div className="hint">
        {on.size === 0
          ? 'None selected, so every group comes up. Pick the ones you want to practise.'
          : allOn
            ? 'Every group comes up. Deselect all, then pick the groups you want to practise.'
            : `${views} different views to practise. Random and targeted work within these groups.`}
      </div>
    </div>
  );
}

const focusLabel = (f: number) => (f <= 1 ? 'Gentle' : f <= 2 ? 'Normal' : f <= 3 ? 'Strong' : 'Very strong');

function InputSection({ settings, update }: SectionProps) {
  const [keys, setKeys] = useState<AufKeys>(settings.aufKeys);
  const keysOk = validAufKeys(keys);
  const setKey = (k: keyof AufKeys, v: string) => {
    const next = { ...keys, [k]: v.toLowerCase().slice(-1) };
    setKeys(next);
    if (validAufKeys(next)) update({ aufKeys: next });
  };
  /** Buttons can't give an AUF, so they turn the AUFs off. On a phone, warn before turning them off. */
  const setButtons = (on: boolean) => {
    if (on) return update({ answerButtons: true, preAuf: false, postAuf: false });
    if (
      PLATFORM === 'mobile' &&
      !confirm("Without on-screen buttons you'll need an external keyboard to answer cases on this device. Turn them off?")
    ) {
      return;
    }
    update({ answerButtons: false });
  };
  // AUFs can only be asked for when typing full case names; their settings show only when used.
  const aufsPossible = settings.fullNames && !settings.answerButtons;
  const anyAuf = asksPre(settings) || asksPost(settings);
  return (
    <section className="card">
      <h3>Input</h3>
      <Check checked={settings.answerButtons} onChange={setButtons}>
        <strong>On-screen buttons</strong>: tap the case instead of typing it
      </Check>
      <div className="sub-check">
        <Check checked={settings.buttonImages} onChange={(buttonImages) => update({ buttonImages })} disabled={!settings.answerButtons}>
          Show each case's picture on its button{!settings.fullNames && settings.answerButtons ? ' (in full name mode; a letter covers several cases)' : ''}
        </Check>
      </div>
      <Check checked={settings.fullNames} onChange={(fullNames) => update({ fullNames })}>
        <strong>Full name mode</strong>: type the whole case name (<kbd>ga</kbd>, <kbd>jb</kbd>). Turn it off to type just
        the letter (<kbd>g</kbd> for any G perm), which submits straight away.
      </Check>
      {aufsPossible && (
        <>
          <Check checked={settings.preAuf} onChange={(preAuf) => update({ preAuf })}>
            Require the <strong>pre-AUF</strong>: the U turn before your algorithm, typed before the name (
            <kbd>{keysFor('Ga', 1, null, settings.aufKeys)}</kbd>)
          </Check>
          <Check checked={settings.postAuf} onChange={(postAuf) => update({ postAuf })}>
            Require the <strong>AUF</strong>: the U turn after your algorithm, typed after the name (
            <kbd>{keysFor('Ga', null, 3, settings.aufKeys)}</kbd>)
          </Check>
        </>
      )}

      {anyAuf && (
      <div className="field">
        <div className="field-label">AUF keys</div>
        <div className="key-inputs">
          <label>
            U′ <input value={keys.ccw} onChange={(e) => setKey('ccw', e.target.value)} maxLength={2} />
          </label>
          <label>
            U <input value={keys.cw} onChange={(e) => setKey('cw', e.target.value)} maxLength={2} />
          </label>
          <label>
            U2 <input value={keys.half} onChange={(e) => setKey('half', e.target.value)} maxLength={2} placeholder="–" />
          </label>
        </div>
        {!keysOk && <div className="hint bad">Use single letters, all different (U2 may be empty).</div>}
        <div className="hint">Double-tapping the U or U′ key also gives U2.</div>
      </div>
      )}
      {asksPost(settings) ? (
        <>
          <Check checked={settings.instantAuf} onChange={(instantAuf) => update({ instantAuf })}>
            Instant AUF: the AUF key after the name submits right away (Space = no AUF; U2 uses its own key)
          </Check>
          {settings.instantAuf && !settings.aufKeys.half && <div className="hint bad">Set a U2 key, or U2 can't be typed.</div>}
        </>
      ) : (
        <Check checked={settings.autoSubmit} onChange={(autoSubmit) => update({ autoSubmit })}>
          Submit as soon as the answer is complete (otherwise press Space)
        </Check>
      )}

      <div className="field">
        <Slider
          id="cooldown"
          label="Pause after a correct answer"
          min={0}
          max={3000}
          step={100}
          value={settings.cooldownMs}
          format={(ms) => `${(ms / 1000).toFixed(1)}s`}
          ends={['0s', '3s']}
          onChange={(cooldownMs) => update({ cooldownMs })}
        />
      </div>

      <div className="field">
        <div className="field-label">After a wrong answer</div>
        <Radio
          value={settings.afterMistake}
          onChange={(afterMistake) => update({ afterMistake })}
          options={[
            ['key', 'Show the answer, press Space to go on'],
            ['retype', 'Show the answer, type it to go on (Enter skips)'],
          ]}
        />
      </div>

      <Check checked={settings.misclick} onChange={(misclick) => update({ misclick })}>
        Misclick: after a wrong answer, press <kbd>M</kbd> or tap <strong>Misclick</strong> if you hit the wrong key or
        button by accident
      </Check>
      <div className="field sub-field">
        <div className={`field-label ${settings.misclick ? '' : 'disabled'}`}>A misclick counts as</div>
        <Radio
          value={settings.misclickAs}
          onChange={(misclickAs) => update({ misclickAs })}
          disabled={!settings.misclick}
          options={[
            ['correct', 'A correct answer, with the time you took'],
            ['ignore', 'Nothing: it’s left out of your stats'],
          ]}
        />
        {settings.misclick && !misclickKeyWorks(settings) && (
          <div className="hint bad">M is one of your AUF keys, so use the Misclick button instead.</div>
        )}
      </div>

      <Check checked={settings.showTimer} onChange={(showTimer) => update({ showTimer })}>
        Show the running timer (times are always recorded)
      </Check>

      <div className="field">
        <div className="field-label">How to answer right now</div>
        {settings.answerButtons ? <ButtonHelp settings={settings} /> : <KeyHelp settings={settings} />}
      </div>
    </section>
  );
}

function AppearanceSection({ settings, update }: SectionProps) {
  const cross = new Set(settings.crossColors);
  const toggleCross = (c: ColorKey) => {
    const next = new Set(cross);
    if (next.has(c)) next.delete(c);
    else next.add(c);
    if (next.size) update({ crossColors: COLOR_KEYS.filter((k) => next.has(k)) });
  };
  return (
    <section className="card">
      <h3>Appearance</h3>
      <div className="field">
        <div className="field-label">Cross colour (bottom)</div>
        <div className="swatch-row">
          {COLOR_KEYS.map((c) => (
            <button
              key={c}
              className={`swatch ${cross.has(c) ? 'on' : ''}`}
              style={{ background: settings.colors[c] }}
              onClick={() => toggleCross(c)}
              aria-pressed={cross.has(c)}
              title={`${COLOR_NAMES[c]} cross`}
            >
              <span className="sr-only">{COLOR_NAMES[c]}</span>
            </button>
          ))}
        </div>
        <div className="hint">
          Top colour: {settings.crossColors.map((c) => COLOR_NAMES[opposite(c)]).join(', ')}. Pick several to practise colour
          neutral. The front colour is random.
        </div>
      </div>

      <div className="field">
        <div className="field-label">Sticker colours</div>
        <div className="color-inputs">
          {COLOR_KEYS.map((c) => (
            <label key={c}>
              <input
                type="color"
                value={settings.colors[c]}
                onChange={(e) => update({ colors: { ...settings.colors, [c]: e.target.value } })}
              />
              {COLOR_NAMES[c]}
            </label>
          ))}
          <button className="link" onClick={() => update({ colors: DEFAULT_COLORS })}>
            Reset
          </button>
        </div>
      </div>

      <div className="field">
        <div className="field-label">Sides shown</div>
        <Radio
          value={settings.view}
          onChange={(view) => update({ view })}
          options={[
            ['FR', 'Front and right'],
            ['LF', 'Left and front'],
          ]}
        />
      </div>
      <div className="field">
        <div className="field-label">Cube angle</div>
        <Radio
          value={settings.cubeAngle}
          onChange={(cubeAngle) => update({ cubeAngle })}
          options={[
            ['front', 'Front-facing: the front face turned towards you'],
            ['corner', 'Corner-on: both sides equally'],
          ]}
        />
      </div>
      <Check checked={settings.varyCube} onChange={(varyCube) => update({ varyCube })}>
        Move and turn the cube a little for each case, like picking up a real cube mid-solve
      </Check>
      <div className="field sub-field">
        <Slider
          id="vary-amount"
          label="How much it moves and turns"
          min={VARY_MIN}
          max={VARY_MAX}
          step={0.25}
          value={settings.varyAmount}
          format={(v) => `${v}×`}
          ends={['Subtle', 'A lot']}
          disabled={!settings.varyCube}
          onChange={(varyAmount) => update({ varyAmount })}
        />
      </div>
      <Check checked={settings.faceLabels} onChange={(faceLabels) => update({ faceLabels })}>
        Label the faces under the cube (Front / Right)
      </Check>
      <div className="field">
        <div className="field-label">First two layers</div>
        <Radio
          value={settings.f2l}
          onChange={(f2l) => update({ f2l })}
          options={[
            ['color', 'Coloured (like a real solve)'],
            ['gray', 'Gray (last layer only)'],
          ]}
        />
      </div>
      <div className="field">
        <div className="field-label">Theme</div>
        <Radio
          value={settings.theme}
          onChange={(theme) => update({ theme })}
          options={[
            ['auto', 'Match system'],
            ['dark', 'Dark'],
            ['light', 'Light'],
          ]}
        />
      </div>
    </section>
  );
}

type NoteProps = { notes: Notes; setNote: (id: CaseId, text: string) => void };

function AlgsSection({ settings, update, notes, setNote }: SectionProps & NoteProps) {
  const orient = useIconOrientation(settings);
  const changed = CASE_IDS.filter((id) => (settings.algs[id] ?? []).length > 0).length;
  return (
    <section className="card">
      <h3>Your algorithms</h3>
      <p className="hint">
        Pre-AUF and AUF answers are checked against the algs you actually use, because two algs for the same case
        don't always behave alike. They can start from different sides, and plenty of them (lots of G, J and R perm
        algs, some Z, N and F perms, etc.) finish with the top layer turned, which changes the AUF you need at the end.
        List the algs you use below, one per line, and the trainer works out where each one starts and how it
        finishes. If you know more than one for a case, add them all: any of them counts. To do an alg from a
        different side, add it again with <code>y</code>, <code>y2</code> or <code>y'</code> in front.
      </p>
      <p className="hint">
        Each case can also have your own recognition note, shown whenever you miss that case. Edit a case to write or
        change it.
      </p>
      {changed > 0 && (
        <button className="link" onClick={() => update({ algs: {} })}>
          Reset all to defaults ({changed} changed)
        </button>
      )}
      <div className="alg-list">
        {CASE_IDS.map((id) => (
          <AlgRow key={id} id={id} settings={settings} update={update} orient={orient} notes={notes} setNote={setNote} />
        ))}
      </div>
    </section>
  );
}

function AlgRow({ id, settings, update, orient, notes, setNote }: SectionProps & NoteProps & { id: CaseId; orient: Orientation }) {
  const mine = settings.algs[id] ?? [];
  const note = noteText(notes, id);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState('');
  const shown = editing ? splitAlgs(text) : mine.length ? mine : [CASES[id].alg];
  const infos = shown.map(analyseAlg);
  const usable = infos.filter((i) => i.ok && i.caseId === id).length;
  const save = (value: string) => {
    const list = splitAlgs(value);
    const next = { ...settings.algs };
    if (list.length) next[id] = list;
    else delete next[id];
    update({ algs: next });
  };
  return (
    <div className="alg-row">
      <div className="alg-row-head">
        <strong>{id}</strong>
        {!mine.length && <span className="hint">default</span>}
        {mine.length > 0 && usable === 0 && !editing && <span className="hint bad">none of these work, using the default</span>}
        <span className="spacer" />
        {editing && mine.length > 0 && (
          <button
            className="link"
            onClick={() => {
              setText('');
              save('');
              setEditing(false);
            }}
          >
            Use default
          </button>
        )}
        <button
          className="link"
          onClick={() => {
            if (!editing) setText((mine.length ? mine : [CASES[id].alg]).join('\n'));
            setEditing(!editing);
          }}
        >
          {editing ? 'Done' : 'Edit'}
        </button>
      </div>
      {editing && (
        <textarea
          className="alg-input"
          value={text}
          rows={Math.max(2, splitAlgs(text).length + 1)}
          placeholder="One algorithm per line"
          spellCheck={false}
          autoFocus
          onChange={(e) => {
            setText(e.target.value);
            save(e.target.value);
          }}
        />
      )}
      <ul className="alg-items">
        {infos.map((info, i) => (
          <li key={i} className={info.ok && info.caseId === id ? '' : 'bad'}>
            {info.ok && info.caseId === id ? (
              <>
                <TopView ll={normalize(info.exact)} orient={orient} colors={settings.colors} arrows={normalize(info.exact)} className="alg-icon" />
                <code className="alg">{info.alg}</code>
                <span className="hint">{info.leaves ? `then ${AUF_LABEL[info.leaves]}` : 'ends solved'}</span>
              </>
            ) : (
              <>
                <code className="alg">{info.alg}</code>
                <span className="hint bad">{info.ok ? `that's a ${info.caseId} perm alg` : info.error}</span>
              </>
            )}
          </li>
        ))}
      </ul>
      {editing ? (
        <NoteBox caseId={id} text={note} onChange={(text) => setNote(id, text)} />
      ) : (
        note.trim() && (
          <p className="alg-note">
            <span className="muted">Note:</span> {note}
          </p>
        )
      )}
    </div>
  );
}

function Radio<T extends string>({
  value,
  onChange,
  options,
  disabled = false,
}: {
  value: T;
  onChange: (v: T) => void;
  options: [T, string][];
  disabled?: boolean;
}) {
  const name = useId();
  return (
    <div className={`radio-group ${disabled ? 'disabled' : ''}`}>
      {options.map(([v, label]) => (
        <label key={v} className={`radio ${v === value ? 'on' : ''}`}>
          <input type="radio" name={name} checked={v === value} disabled={disabled} onChange={() => onChange(v)} />
          {label}
        </label>
      ))}
    </div>
  );
}

function Check({
  checked,
  onChange,
  children,
  disabled = false,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  children: ReactNode;
  disabled?: boolean;
}) {
  return (
    <label className={`check ${disabled ? 'disabled' : ''}`}>
      <input type="checkbox" checked={checked && !disabled} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span>{children}</span>
    </label>
  );
}
