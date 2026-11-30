import { useMemo, useRef, useState } from 'react';
import { AUF_LABEL, type CaseId } from '../cube/pll';
import { bestAverageOf, formatMs, formatPct, mean, perCase, summarize, type Attempt } from '../lib/stats';
import type { Settings } from '../lib/settings';
import { CaseIcon, niceStep, useIconOrientation } from './StatsView';

interface Props {
  /** Answers in the finished session, in order. */
  run: Attempt[];
  /** All answers, to compare against what came before. */
  all: Attempt[];
  settings: Settings;
}

const MODE_TEXT = ['', ' · pre-AUF', ' · AUF', ' · pre-AUF and AUF', ' · full name off'];

function fmtDuration(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`;
}

function missText(a: Attempt, verb: string): string {
  if (a.a === '?') return "didn't know";
  if (a.a) return `${verb} ${a.a}`;
  const parts = [a.pw && `pre-AUF ${AUF_LABEL[a.tp ?? 0]}, not ${AUF_LABEL[a.ep ?? 0]}`, a.uw && `AUF ${AUF_LABEL[a.tu ?? 0]}, not ${AUF_LABEL[a.eu ?? 0]}`];
  return parts.filter(Boolean).join('; ') || 'wrong AUF';
}

export function SessionSummary({ run, all, settings }: Props) {
  const orient = useIconOrientation(settings);
  const verb = settings.answerButtons ? 'pressed' : 'typed';
  const sum = useMemo(() => summarize(run), [run]);
  if (!run.length) return null;
  const first = run[0];
  const last = run[run.length - 1];
  const mode = first.q ?? 0;
  const before = all.filter((a) => a.t < first.t && (a.q ?? 0) === mode && a.ok).map((a) => a.ms);
  const prevMean = before.length >= 10 ? mean(before) : NaN;
  const delta = sum.mean - prevMean;
  const cases = Object.values(perCase(run)).filter((c) => c.n > 0);
  const slowest = cases
    .filter((c) => !Number.isNaN(c.mean))
    .sort((a, b) => b.mean - a.mean)
    .slice(0, 3);
  const misses = run.filter((a) => !a.ok);
  const ao5 = bestAverageOf(run, 5);
  const ao12 = bestAverageOf(run, 12);

  return (
    <div className="summary">
      <div className="summary-head">
        <div>
          <div className="summary-title">Session complete</div>
          <div className="muted">
            {run.length} cases · {fmtDuration(last.t - first.t + first.ms)}
            {MODE_TEXT[mode]}
          </div>
        </div>
        <div className="summary-hero">
          <div className="hero-value">
            {formatMs(sum.mean)}
            <span className="hero-unit">s</span>
          </div>
          <div className="hero-label">mean recognition time</div>
        </div>
      </div>

      {!Number.isNaN(delta) && (
        <div className={`summary-compare ${delta <= 0 ? 'good' : ''}`}>
          {Math.abs(delta) < 5
            ? `Right on your usual pace (${formatMs(prevMean)}s).`
            : `${formatMs(Math.abs(delta))}s ${delta < 0 ? 'faster' : 'slower'} than your average before this session (${formatMs(prevMean)}s).`}
        </div>
      )}

      <div className="tiles summary-tiles">
        <Tile label="Accuracy" value={formatPct(sum.accuracy)} sub={`${sum.correct} of ${sum.count}`} />
        <Tile label="Median" value={formatMs(sum.median)} unit="s" />
        <Tile label="Best" value={formatMs(sum.best)} unit="s" />
        <Tile label="Best ao5" value={formatMs(ao5)} unit={ao5 !== null && ao5 !== Infinity ? 's' : ''} />
        <Tile label="Best ao12" value={formatMs(ao12)} unit={ao12 !== null && ao12 !== Infinity ? 's' : ''} />
        <Tile label="Best streak" value={String(sum.bestStreak)} />
      </div>

      <div className="card">
        <h3>Every case, in order</h3>
        <RunChart run={run} meanMs={sum.mean} verb={verb} />
      </div>

      <div className="two-col">
        <div className="card">
          <h3>Slowest this session</h3>
          {slowest.length ? (
            <ul className="summary-list">
              {slowest.map((c) => (
                <li key={c.id}>
                  <CaseIcon id={c.id as CaseId} settings={settings} orient={orient} />
                  <span className="mix-case">{c.id}</span>
                  <span className="muted small">{c.n === 1 ? 'once' : `${c.n} times`}</span>
                  <span className="mix-count">{formatMs(c.mean)}s</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">No correct answers to compare.</p>
          )}
        </div>
        <div className="card">
          <h3>Missed</h3>
          {misses.length ? (
            <ul className="summary-list">
              {misses.map((a) => (
                <li key={a.t}>
                  <CaseIcon id={a.c} settings={settings} orient={orient} />
                  <span className="mix-case">{a.c}</span>
                  <span className="muted small">{missText(a, verb)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">Nothing. Clean session!</p>
          )}
        </div>
      </div>

      <div className="summary-foot">
        Press <kbd>Space</kbd> for another {run.length}-case session
      </div>
    </div>
  );
}

function Tile({ label, value, unit, sub }: { label: string; value: string; unit?: string; sub?: string }) {
  return (
    <div className="tile">
      <div className="tile-label">{label}</div>
      <div className="tile-value">
        {value}
        {unit && value !== '–' && <span className="tile-unit">{unit}</span>}
      </div>
      {sub && <div className="tile-sub muted small">{sub}</div>}
    </div>
  );
}

/** One column per answer (time), with misses marked; hover for details. */
function RunChart({ run, meanMs, verb }: { run: Attempt[]; meanMs: number; verb: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const W = 640;
  const H = 180;
  const padL = 36;
  const padR = 10;
  const padT = 10;
  const padB = 24;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const okTimes = run.filter((a) => a.ok).map((a) => a.ms);
  const max = Math.max(1000, ...okTimes);
  const step = niceStep(max, 4);
  const top = Math.ceil(max / step) * step;
  const y = (v: number) => padT + plotH - (v / top) * plotH;
  const slot = plotW / run.length;
  const barW = Math.min(24, Math.max(2, slot - 3));
  const base = padT + plotH;
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
  const labelEvery = run.length <= 15 ? 1 : run.length <= 60 ? 10 : 25;
  const h = hover === null ? null : run[hover];

  return (
    <div className="run-chart" ref={wrap} onPointerLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Recognition time for each case in the session">
        {ticks.map((tk) => (
          <g key={tk}>
            <line x1={padL} x2={W - padR} y1={y(tk)} y2={y(tk)} className="grid" />
            <text x={padL - 6} y={y(tk)} className="tick" textAnchor="end" dominantBaseline="central">
              {(tk / 1000).toFixed(step < 1000 ? 1 : 0)}s
            </text>
          </g>
        ))}
        {run.map((a, i) => {
          const cx = padL + slot * (i + 0.5);
          const x = cx - barW / 2;
          const label = (i + 1) % labelEvery === 0 || i === 0;
          let mark;
          if (a.ok) {
            const t = y(Math.min(a.ms, top));
            const r = Math.min(4, barW / 2, base - t);
            mark = (
              <path
                d={`M${x},${base} V${t + r} a${r},${r} 0 0 1 ${r},${-r} H${x + barW - r} a${r},${r} 0 0 1 ${r},${r} V${base} Z`}
                className={`bar ${hover === i ? 'hover' : ''}`}
              />
            );
          } else {
            mark = (
              <text x={cx} y={base - 6} textAnchor="middle" className="miss-mark">
                ✗
              </text>
            );
          }
          return (
            <g key={i} onPointerEnter={() => setHover(i)}>
              <rect x={padL + slot * i} y={padT} width={slot} height={plotH} fill="transparent" />
              {mark}
              {label && (
                <text x={cx} y={H - 6} textAnchor="middle" className="tick">
                  {i + 1}
                </text>
              )}
            </g>
          );
        })}
        {!Number.isNaN(meanMs) && (
          <g className="mean-line">
            <line x1={padL} x2={W - padR} y1={y(meanMs)} y2={y(meanMs)} />
            <text x={W - padR} y={y(meanMs) - 4} textAnchor="end">
              mean {formatMs(meanMs)}s
            </text>
          </g>
        )}
      </svg>
      {h && hover !== null && (
        <div className="tooltip" style={{ left: `${((padL + slot * (hover + 0.5)) / W) * 100}%`, top: 0 }}>
          <div className="tt-value">{h.ok ? `${formatMs(h.ms)}s` : 'Missed'}</div>
          <div className="tt-name">
            #{hover + 1} · {h.c}
            {!h.ok && ` · ${missText(h, verb)}`}
          </div>
        </div>
      )}
      <div className="chart-legend muted small">
        <span className="legend-bar" /> correct (time) <span className="miss-mark">✗</span> missed
      </div>
    </div>
  );
}
