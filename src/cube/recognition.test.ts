import { describe, expect, it } from 'vitest';
import { CASE_IDS, CASES, makeState, type CaseId } from './pll';
import { GROUPS, groupOf, groupPicture, mirrorCase, mirrorSix, recognise, viewKey, viewOf, type GroupId, type Six } from './recognition';

/** Every distinct view: all cases from all four sides, plus any post-AUF (which doesn't change the view). */
function allViews(): { view: Six; id: CaseId }[] {
  const seen = new Map<string, { view: Six; id: CaseId }>();
  for (const id of CASE_IDS) {
    for (let x = 0; x < 4; x++) {
      for (let y = 0; y < 4; y++) {
        const view = viewOf(makeState(CASES[id].exact, x, y), [0, 3]);
        const k = viewKey(view);
        const prev = seen.get(k);
        if (prev) expect(prev.id, `view ${k}`).toBe(id); // two-sided recognition is unambiguous
        else seen.set(k, { view, id });
      }
    }
  }
  return [...seen.values()];
}

describe('two-sided recognition', () => {
  const views = allViews();

  it('there are 71 distinct views, each belonging to one case', () => {
    expect(views).toHaveLength(71);
  });

  it('the matching rule names the right case for every view', () => {
    for (const { view, id } of views) {
      const rec = recognise(view);
      expect(rec.match, viewKey(view)).toBeGreaterThanOrEqual(0);
      expect(rec.rules[rec.match].result, `${id} seen as ${viewKey(view)} (${rec.group})`).toBe(id);
    }
  });

  it('every rule is used, and its example really matches it', () => {
    const used = new Set<string>();
    for (const { view } of views) {
      const rec = recognise(view);
      used.add(`${rec.group}/${rec.side}/${rec.match}`);
      for (const [i, rule] of rec.rules.entries()) {
        const ex = recognise(rule.example);
        expect(ex.group).toBe(rec.group);
        expect(ex.match, `${rec.group} rule ${i} example`).toBe(i);
        expect(ex.rules[i].result).toBe(rule.result);
      }
    }
    for (const rec of views.map((v) => recognise(v.view))) {
      rec.rules.forEach((_, i) => expect(used.has(`${rec.group}/${rec.side}/${i}`), `${rec.group} ${rec.side} rule ${i}`).toBe(true));
    }
  });

  it('groups have the expected sizes', () => {
    const count: Partial<Record<GroupId, number>> = {};
    for (const { view } of views) count[groupOf(view).group] = (count[groupOf(view).group] ?? 0) + 1;
    expect(count).toEqual({
      'full-bar': 10, 'double-lights': 7, 'lights-bar': 8, 'lone-lights': 10, 'double-bars': 10,
      'outside-bar': 10, 'inside-bar': 6, bookends: 6, nothing: 4,
    });
    expect(GROUPS).toHaveLength(9);
  });

  it('mirroring a view mirrors the case', () => {
    for (const { view, id } of views) {
      const m = views.find((v) => viewKey(v.view) === viewKey(mirrorSix(view).map((c) => (c - mirrorSix(view)[0] + 4) % 4) as unknown as Six));
      expect(m?.id, viewKey(view)).toBe(mirrorCase(id));
    }
  });

  it('matches the usual examples', () => {
    // Lights on the right around the opposite colour, with a G perm look: the screenshot's Gd.
    const gd = recognise(viewOf(makeState(CASES.Gd.exact, 2, 0), [0, 3]));
    expect(gd.group).toBe('lone-lights');
    expect(gd.side).toBe('right');
    expect(gd.rules[gd.match].result).toBe('Gd');
    // Lights on the right: the front edge and front corner are opposite colours here.
    expect(gd.rules[gd.match].text).toBe('lights around the opposite colour, front edge and front corner are opposite');
    const gb = recognise(viewOf(makeState(CASES.Gb.exact, 1, 0), [0, 3]));
    expect(gb.side).toBe('left');
    expect(gb.rules[gb.match]).toMatchObject({ result: 'Gb', text: 'lights around the opposite colour, right edge and front corner are opposite' });
    // T perm with headlights on the left, seen with the bar on the right.
    const t = recognise(viewOf(makeState(CASES.T.exact, 1, 0), [0, 3]));
    expect(t.group).toBe('lights-bar');
    expect(t.rules[t.match].result).toBe('T');
  });
});

describe('group pictures', () => {
  it('show a view from the group, colouring only what defines it', () => {
    for (const g of GROUPS) {
      const pic = groupPicture(g.id);
      expect(groupOf(pic.view).group, g.id).toBe(g.id);
      expect(pic.shows).toHaveLength(6);
    }
    expect(groupPicture('lone-lights').shows).toEqual([true, false, true, false, false, false]);
    expect(groupPicture('nothing').shows.every((x) => !x)).toBe(true);
  });
});
