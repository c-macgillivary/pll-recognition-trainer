import type { CSSProperties } from 'react';

interface Props {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  /** How the value reads, both on screen and to screen readers. */
  format: (value: number) => string;
  /** Words under the two ends of the track. */
  ends?: [string, string];
  /** Grayed out and not movable. */
  disabled?: boolean;
}

/** A labelled range input: the value sits at the right of the label, the track fills up to the thumb. */
export function Slider({ id, label, value, min, max, step, onChange, format, ends, disabled = false }: Props) {
  const text = format(value);
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div className={`slider-field ${disabled ? 'disabled' : ''}`}>
      <div className="slider-head">
        <label className="field-label" htmlFor={id}>
          {label}
        </label>
        <output className="slider-value" htmlFor={id}>
          {text}
        </output>
      </div>
      <input
        id={id}
        className="slider"
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-valuetext={text}
        style={{ '--pct': `${pct}%` } as CSSProperties}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      {ends && (
        <div className="slider-ends" aria-hidden="true">
          <span>{ends[0]}</span>
          <span>{ends[1]}</span>
        </div>
      )}
    </div>
  );
}
