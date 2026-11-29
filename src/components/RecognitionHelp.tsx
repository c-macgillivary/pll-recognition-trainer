import { groupInfo, recognise, type Six } from '../cube/recognition';
import type { ColorKey, Orientation } from '../cube/colors';

/** Two little rows of 3 stickers: the two visible sides. Stickers that don't matter are grey. */
export function MiniStrip({
  view,
  shows,
  base,
  orient,
  colors,
}: {
  view: Six;
  shows: boolean[];
  base: number;
  orient: Orientation;
  colors: Record<ColorKey, string>;
}) {
  const cell = (i: number) => (
    <span
      key={i}
      className={`mini-sticker ${shows[i] ? '' : 'off'}`}
      style={shows[i] ? { background: colors[orient.sides[(base + view[i]) % 4]] } : undefined}
    />
  );
  return (
    <span className="mini-strip" aria-hidden>
      <span className="mini-face">{[0, 1, 2].map(cell)}</span>
      <span className="mini-face">{[3, 4, 5].map(cell)}</span>
    </span>
  );
}

/**
 * The recognition group of what was shown, and the rules that tell its cases apart, with the
 * one that applies highlighted.
 */
export function RecognitionHelp({
  view,
  base,
  orient,
  colors,
}: {
  view: Six;
  /** Actual colour (side index) of the first visible sticker, so the pictures match the cube. */
  base: number;
  orient: Orientation;
  colors: Record<ColorKey, string>;
}) {
  const rec = recognise(view);
  const info = groupInfo(rec.group);
  const side = rec.side ? (rec.group === 'full-bar' ? ` · 3-bar on the ${rec.side}` : rec.group.includes('lights') ? ` · lights on the ${rec.side}` : ` · bar on the ${rec.side}`) : '';
  return (
    <div className="recog">
      <div className="recog-head">
        <MiniStrip view={view} shows={[true, true, true, true, true, true]} base={base} orient={orient} colors={colors} />
        <div>
          <div className="recog-name">
            {info.name}
            <span className="muted">{side}</span>
          </div>
          <div className="muted small">{info.look}</div>
        </div>
      </div>
      <ul className="recog-rules">
        {rec.rules.map((rule, i) => (
          <li key={i} className={i === rec.match ? 'match' : ''}>
            <MiniStrip view={rule.example} shows={rule.shows} base={base} orient={orient} colors={colors} />
            <span className="recog-text">{rule.text}</span>
            <span className="recog-result">{rule.result}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
