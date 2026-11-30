import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { IsoCube, viewAngles } from './IsoCube';
import { DEFAULT_COLORS } from '../cube/colors';
import { VARY_MAX } from '../lib/settings';

type Pt = [number, number];

/** Every polygon in the drawing: the cube body (no fill attribute) and the stickers (with one). */
function polygons(markup: string) {
  const out: { pts: Pt[]; sticker: boolean }[] = [];
  for (const m of markup.matchAll(/<polygon points="([^"]+)"([^>]*)>/g)) {
    const pts = m[1].split(' ').map((p) => p.split(',').map(Number) as Pt);
    out.push({ pts, sticker: m[2].includes('fill="') });
  }
  return out;
}

const area = (pts: Pt[]) =>
  Math.abs(pts.reduce((s, [x, y], i) => s + x * pts[(i + 1) % pts.length][1] - pts[(i + 1) % pts.length][0] * y, 0)) / 2;

/** Inside (or on the edge of) a convex polygon, either way round. */
function inside(p: Pt, poly: Pt[]) {
  let sign = 0;
  for (let i = 0; i < poly.length; i++) {
    const [ax, ay] = poly[i];
    const [bx, by] = poly[(i + 1) % poly.length];
    const cross = (bx - ax) * (p[1] - ay) - (by - ay) * (p[0] - ax);
    if (Math.abs(cross) < 1e-6) continue;
    if (sign === 0) sign = Math.sign(cross);
    else if (Math.sign(cross) !== sign) return false;
  }
  return true;
}

const face = { top: ['R', 'G', 'B'] as const, base: 'O' as const };

describe('IsoCube', () => {
  it('draws all 27 stickers, each inside its face, at every angle the trainer can show', () => {
    // The base angles, plus the most the cube picture variation can turn them (6° / 4° at 1x).
    const bases = [viewAngles(true, 'front'), viewAngles(false, 'front'), viewAngles(true, 'corner')];
    let checked = 0;
    for (const base of bases) {
      for (let dy = -6 * VARY_MAX; dy <= 6 * VARY_MAX; dy += 1.5) {
        for (let dp = -4 * VARY_MAX; dp <= 4 * VARY_MAX; dp += 1.5) {
          for (const flaps of [null, { left: face.top, right: face.top }]) {
            const markup = renderToStaticMarkup(
              <IsoCube left={face} right={face} up="Y" colors={DEFAULT_COLORS} yaw={base.yaw + dy} pitch={base.pitch + dp} flaps={flaps} reserveFlaps shadow labels={['Front', 'Right']} />,
            );
            const all = polygons(markup);
            const stickers = all.filter((p) => p.sticker);
            const faces = all.filter((p) => !p.sticker).slice(flaps ? 2 : 0);
            expect(faces).toHaveLength(3);
            expect(stickers).toHaveLength(flaps ? 33 : 27);
            for (const s of stickers.slice(flaps ? 6 : 0)) {
              expect(s.pts.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y))).toBe(true);
              expect(area(s.pts)).toBeGreaterThan(0.01);
              expect(faces.some((f) => s.pts.every((p) => inside(p, f.pts)))).toBe(true);
            }
            checked++;
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(1000);
  });

  it('keeps the face labels on their own layer, out of the picture the shadow is on', () => {
    const markup = renderToStaticMarkup(
      <IsoCube left={face} right={face} up="Y" colors={DEFAULT_COLORS} labels={['Front', 'Right']} shadow className="cube-main" />,
    );
    expect(markup).toMatch(/^<div class="iso-cube cube-main">/);
    const art = markup.slice(markup.indexOf('<svg class="iso-cube-art"'), markup.indexOf('</svg>') + 6);
    expect(art).not.toContain('Front');
    expect(markup).toContain('class="iso-cube-labels"');
    expect(markup).not.toContain('<filter');
  });
});
