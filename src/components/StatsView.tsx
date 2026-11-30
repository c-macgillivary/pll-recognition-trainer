import { useMemo, useRef, useState } from 'react';
import { cycle, useShortcuts } from '../lib/shortcuts';
import { AUF_LABEL, CASE_IDS, normalize, type CaseId } from '../cube/pll';
import { exactsFor } from '../cube/algs';
import { GROUPS, groupOf, type GroupId, type Six } from '../cube/recognition';
import { adjacentColors, opposite, orientation, type Orientation } from '../cube/colors';
import { confusions, formatMs, formatPct, perCase, summarize, type Attempt, type CaseStats } from '../lib/stats';
import { caseProbabilities } from '../lib/trial';
import { aufModeOf, type Settings } from '../lib/settings';
import { TopView } from './TopView';

type Scope = 'session' | 'all';
type AufFilter = 'all' | 0 | 1 | 2 | 3 | 4;

const MODE_NAMES: [AufFilter, string][] = [
  [0, 'No AUF'],
  [1, 'Pre-AUF'],
  [2, 'AUF'],
  [3, 'Both'],
  [4, 'Full name off'],
  ['all', 'All'],
];
type SortKey = 'case' | 'n' | 'accuracy' | 'mean' | 'median' | 'best' | 'recent' | 'next';

interface Props {
  attempts: Attempt[];
  settings: Settings;
  sessionId: number;
}

export function useIconOrientation(settings: Settings): Orientation {
  return useMemo(() => {
    const up = opposite(settings.crossColors[0] ?? 'W');
    const fronts = adjacentColors(up);
    return orientation(up, fronts.includes('G') ? 'G' : fronts[0]);
  }, [settings.crossColors]);
}

export function CaseIcon({ id, settings, orient }: { id: CaseId; settings: Settings; orient: Orientation }) {
  const c = normalize(exactsFor(settings.algs, id)[0]);
  return <TopView ll={c} orient={orient} colors={settings.colors} arrows={c} className="case-icon" title={`${id} perm`} />;
}

export function StatsView({ attempts, settings, sessionId }: Props) {
  const [scope, setScope] = useState<Scope>('all');
  const [chosenFilter, setAufFilter] = useState<AufFilter>(aufModeOf(settings) as AufFilter);
  // Only the kinds of answer you've actually practised (and the current one) are offered; with
  // just one, there's nothing to filter, so the AUF filter is hidden.
  const filterModes = useMemo(() => {
    const used = new Set<AufFilter>(attempts.map((a) => (a.q ?? 0) as AufFilter));
    used.add(aufModeOf(settings) as AufFilter);
    return MODE_NAMES.filter(([m]) => m === 'all' || used.has(m));
  }, [attempts, settings]);
  const showFilter = filterModes.length > 2;
  const aufFilter: AufFilter = showFilter && filterModes.some(([m]) => m === chosenFilter) ? chosenFilter : 'all';
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'mean', dir: -1 });
  // [ and ] step through the AUF filter.
  useShortcuts((key) => {
    if ((key !== '[' && key !== ']') || !showFilter) return;
    setAufFilter(cycle(filterModes.map(([m]) => m), aufFilter, key === ']' ? 1 : -1));
    return true;
  });
  const orient = useIconOrientation(settings);

  const filtered = useMemo(
    () =>
      attempts.filter(
        (a) => (scope === 'all' || a.s === sessionId) && (aufFilter === 'all' || (a.q ?? 0) === aufFilter),
      ),
    [attempts, scope, aufFilter, sessionId],
  );
  const summary = useMemo(() => summarize(filtered), [filtered]);
  const cases = useMemo(() => perCase(filtered), [filtered]);
  const mixups = useMemo(() => confusions(filtered).slice(0, 10), [filtered]);
  const probs = useMemo(
    () => (settings.mode === 'targeted' ? caseProbabilities(settings, attempts, null) : null),
    [settings, attempts],
  );
  const recent = filtered.slice(-30).reverse();
  const anyPre = filtered.some((a) => (a.q ?? 0) & 1);
  const anyPost = filtered.some((a) => (a.q ?? 0) & 2);

  const rows = useMemo(() => {
    const val = (s: CaseStats): number | string => {
      switch (sort.key) {
        case 'case':
          return CASE_IDS.indexOf(s.id);
        case 'next':
          return probs?.[s.id] ?? -1;
        default:
          return s[sort.key];
      }
    };
    return CASE_IDS.map((id) => cases[id]).sort((a, b) => {
      const va = val(a);
      const vb = val(b);
      const na = typeof va === 'number' && Number.isNaN(va);
      const nb = typeof vb === 'number' && Number.isNaN(vb);
      if (na !== nb) return na ? 1 : -1; // empty rows last
      if (va === vb) return CASE_IDS.indexOf(a.id) - CASE_IDS.indexOf(b.id);
      return (va < vb ? -1 : 1) * sort.dir;
    });
  }, [cases, sort, probs]);

  const header = (key: SortKey, label: string, title?: string) => (
    <th
      className={`sortable ${sort.key === key ? 'sorted' : ''}`}
      title={title}
      onClick={() => setSort((s) => ({ key, dir: s.key === key ? (s.dir === 1 ? -1 : 1) : key === 'case' ? 1 : -1 }))}
      aria-sort={sort.key === key ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined}
    >
      {label}
      {sort.key === key ? (sort.dir === 1 ? ' ▲' : ' ▼') : ''}
    </th>
  );

  return (
    <div className="stats-view">
      <div className="filters">
        <div className="segmented" role="group" aria-label="Scope">
          <button className={scope === 'session' ? 'on' : ''} onClick={() => setScope('session')}>
            This session
          </button>
          <button className={scope === 'all' ? 'on' : ''} onClick={() => setScope('all')}>
            All time
          </button>
        </div>
        {showFilter && (
          <div className="segmented" role="group" aria-label="Which AUFs were asked for">
            {filterModes.map(([mode, label]) => (
              <button key={String(mode)} className={aufFilter === mode ? 'on' : ''} onClick={() => setAufFilter(mode)}>
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="empty card">No answers here yet. Go train a bit and come back!</div>
      ) : (
        <>
          <div className="tiles">
            <Tile label="Answers" value={String(summary.count)} />
            <Tile label="Accuracy" value={formatPct(summary.accuracy)} />
            <Tile label="Mean" value={formatMs(summary.mean)} unit="s" />
            <Tile label="Median" value={formatMs(summary.median)} unit="s" />
            <Tile label="Best" value={formatMs(summary.best)} unit="s" />
            <Tile label="Last ao5" value={formatMs(summary.ao5)} unit={summary.ao5 && summary.ao5 !== Infinity ? 's' : ''} />
            <Tile label="Last ao12" value={formatMs(summary.ao12)} unit={summary.ao12 && summary.ao12 !== Infinity ? 's' : ''} />
            <Tile label="Best streak" value={String(summary.bestStreak)} />
          </div>

          <div className="card">
            <h3>Mean recognition time by case</h3>
            <p className="muted small">Correct answers only, slowest first. Hover a bar for details.</p>
            <CaseBars cases={cases} />
          </div>

          <div className="card">
            <h3>Per case</h3>
            <div className="table-scroll">
              <table className="case-table">
                <thead>
                  <tr>
                    {header('case', 'Case')}
                    {header('n', 'Answers')}
                    {header('accuracy', 'Accuracy')}
                    {header('mean', 'Mean')}
                    {header('median', 'Median')}
                    {header('best', 'Best')}
                    {header('recent', 'Recent', 'Recency-weighted time, misses count as slow. Targeted mode uses this.')}
                    <th title="Wrong case given">Case misses</th>
                    {anyPre && <th title="Right case, wrong pre-AUF">Pre-AUF misses</th>}
                    {anyPost && <th title="Right case, wrong AUF after">AUF misses</th>}
                    {probs && header('next', 'Next %', 'Chance of coming up next in targeted mode')}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((s) => (
                    <tr key={s.id} className={s.n ? '' : 'faded'}>
                      <td className="case-cell">
                        <CaseIcon id={s.id} settings={settings} orient={orient} />
                        <span>{s.id}</span>
                      </td>
                      <td>{s.n}</td>
                      <td>{formatPct(s.accuracy)}</td>
                      <td>{formatMs(s.mean)}</td>
                      <td>{formatMs(s.median)}</td>
                      <td>{formatMs(s.best)}</td>
                      <td>{formatMs(s.recent)}</td>
                      <td>{s.n ? s.caseMisses : '–'}</td>
                      {anyPre && <td>{s.n ? s.preMisses : '–'}</td>}
                      {anyPost && <td>{s.n ? s.postMisses : '–'}</td>}
                      {probs && <td>{probs[s.id] !== undefined ? formatPct(probs[s.id]) : 'off'}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <GroupTable attempts={filtered} />

          <div className="two-col">
            <div className="card">
              <h3>Most common mix-ups</h3>
              {mixups.length === 0 ? (
                <p className="muted">No mix-ups. Nice.</p>
              ) : (
                <ul className="mixups">
                  {mixups.map((c) => (
                    <li key={`${c.shown}>${c.typed}`}>
                      <span className="mix-case">{c.shown}</span>
                      <span className="muted">answered as</span>
                      <span className="mix-case">{c.typed}</span>
                      <span className="mix-count">×{c.count}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="card">
              <h3>Recent answers</h3>
              <table className="recent-table">
                <thead>
                  <tr>
                    <th>Case</th>
                    <th>Your answer</th>
                    <th>Time</th>
                    <th aria-label="Result" />
                  </tr>
                </thead>
                <tbody>
                  {recent.map((a) => (
                    <tr key={`${a.t}-${a.c}`}>
                      <td>
                        <AnswerText caseId={a.c} pre={a.ep} post={a.eu} />
                      </td>
                      <td>
                        {a.a === '?' ? (
                          <span className="muted">don't know</span>
                        ) : (
                          <AnswerText caseId={a.a ?? a.c} pre={a.tp} post={a.tu} />
                        )}
                      </td>
                      <td>{formatMs(a.ms)}</td>
                      <td className={a.ok ? 'good' : 'bad'}>{a.ok ? '✓' : '✗'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/** Accuracy and time per recognition group (what the two visible sides showed). */
function GroupTable({ attempts }: { attempts: Attempt[] }) {
  const rows = useMemo(() => {
    const by = new Map<GroupId, Attempt[]>();
    for (const a of attempts) {
      if (!a.v || a.v.length !== 6) continue;
      const g = groupOf([...a.v].map(Number) as unknown as Six).group;
      by.set(g, [...(by.get(g) ?? []), a]);
    }
    return GROUPS.filter((g) => by.has(g.id)).map((g) => ({ g, s: summarize(by.get(g.id)!) }));
  }, [attempts]);
  if (!rows.length) return null;
  return (
    <div className="card">
      <h3>By recognition group</h3>
      <div className="table-scroll">
        <table className="case-table">
          <thead>
            <tr>
              <th>Group</th>
              <th>Answers</th>
              <th>Accuracy</th>
              <th>Mean</th>
              <th>Median</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ g, s }) => (
              <tr key={g.id}>
                <td title={g.look}>{g.name}</td>
                <td>{s.count}</td>
                <td>{formatPct(s.accuracy)}</td>
                <td>{formatMs(s.mean)}</td>
                <td>{formatMs(s.median)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** "U · Ga · U'": pre-AUF, case, AUF after (only the parts that were asked for). */
function AnswerText({ caseId, pre, post }: { caseId: string; pre?: number; post?: number }) {
  return (
    <>
      {pre !== undefined && <span className="muted">{AUF_LABEL[pre]} · </span>}
      {caseId}
      {post !== undefined && <span className="muted"> · {AUF_LABEL[post]}</span>}
    </>
  );
}

function Tile({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div className="tile">
      <div className="tile-label">{label}</div>
      <div className="tile-value">
        {value}
        {unit && value !== '–' && <span className="tile-unit">{unit}</span>}
      </div>
    </div>
  );
}

function CaseBars({ cases }: { cases: Record<CaseId, CaseStats> }) {
  const [hover, setHover] = useState<{ id: CaseId; x: number; y: number } | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const data = CASE_IDS.map((id) => cases[id])
    .filter((s) => !Number.isNaN(s.mean))
    .sort((a, b) => b.mean - a.mean);
  if (!data.length) return <p className="muted">No correct answers yet.</p>;
  const max = Math.max(...data.map((d) => d.mean));
  const step = niceStep(max);
  const top = Math.ceil(max / step) * step;
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
  const rowH = 26;
  const labelW = 40;
  const valueW = 46;
  const width = 640;
  const plotW = width - labelW - valueW;
  const axisH = 22;
  const height = data.length * rowH + axisH;
  const x = (v: number) => labelW + (v / top) * plotW;
  const barH = 16;
  const hovered = hover ? cases[hover.id] : null;
  return (
    <div className="bars-wrap" ref={wrapRef} onPointerLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${width} ${height}`} className="bars" role="img" aria-label="Mean recognition time per case">
        {ticks.map((tk) => (
          <g key={tk}>
            <line x1={x(tk)} x2={x(tk)} y1={0} y2={data.length * rowH} className="grid" />
            <text x={x(tk)} y={data.length * rowH + 15} className="tick" textAnchor="middle">
              {(tk / 1000).toFixed(step < 1000 ? 1 : 0)}s
            </text>
          </g>
        ))}
        {data.map((d, i) => {
          const y = i * rowH + (rowH - barH) / 2;
          const w = Math.max(2, x(d.mean) - labelW);
          const r = Math.min(4, w / 2);
          // Square at the baseline, 4px rounded at the data end.
          const path = `M${labelW},${y} h${w - r} a${r},${r} 0 0 1 ${r},${r} v${barH - 2 * r} a${r},${r} 0 0 1 ${-r},${r} h${-(w - r)} z`;
          const isHover = hover?.id === d.id;
          return (
            <g
              key={d.id}
              tabIndex={0}
              className="bar-row"
              onPointerMove={(e) => {
                const r = wrapRef.current?.getBoundingClientRect();
                if (r) setHover({ id: d.id, x: e.clientX - r.left, y: e.clientY - r.top });
              }}
              onFocus={() => {
                const r = wrapRef.current?.getBoundingClientRect();
                const k = r ? r.width / width : 1;
                setHover({ id: d.id, x: x(d.mean) * k, y: i * rowH * k });
              }}
              onBlur={() => setHover(null)}
            >
              <rect x={0} y={i * rowH} width={width} height={rowH} fill="transparent" />
              <text x={labelW - 8} y={i * rowH + rowH / 2} className="bar-label" textAnchor="end" dominantBaseline="central">
                {d.id}
              </text>
              <path d={path} className={`bar ${isHover ? 'hover' : ''}`} />
              <text x={labelW + w + 6} y={i * rowH + rowH / 2} className="bar-value" dominantBaseline="central">
                {formatMs(d.mean)}
              </text>
            </g>
          );
        })}
      </svg>
      {hover && hovered && (
        <div className="tooltip" style={{ left: hover.x, top: hover.y }}>
          <div className="tt-value">{formatMs(hovered.mean)}s mean</div>
          <div className="tt-name">{hovered.id} perm</div>
          <div className="tt-rows">
            <span>{hovered.n} answers</span>
            <span>{formatPct(hovered.accuracy)} correct</span>
            <span>median {formatMs(hovered.median)}s</span>
            <span>best {formatMs(hovered.best)}s</span>
          </div>
        </div>
      )}
    </div>
  );
}

export function niceStep(max: number, parts = 5): number {
  const target = max / parts;
  const steps = [100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000, 20000];
  return steps.find((s) => s >= target) ?? 50000;
}
