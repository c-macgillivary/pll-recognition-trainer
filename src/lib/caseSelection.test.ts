import { describe, expect, it } from 'vitest';
import { CASE_IDS, type CaseId } from '../cube/pll';
import { selectedCategories, toggleCase, toggleCategory } from './caseSelection';

const CORNERS: CaseId[] = ['Aa', 'Ab', 'E'];
const EDGES: CaseId[] = ['H', 'Ua', 'Ub', 'Z'];

describe('picking cases by category', () => {
  it('selects exactly a category, dropping loose cases', () => {
    expect(toggleCategory([], 'Corners only')).toEqual(CORNERS);
    // A single case outside the category goes; one inside it just becomes part of it.
    expect(toggleCategory(['Ua'], 'Corners only')).toEqual(CORNERS);
    expect(toggleCategory(['Aa'], 'Corners only')).toEqual(CORNERS);
    // The screenshot: Corners only plus three edge cases is no category; picking one starts over.
    const mixed: CaseId[] = ['Aa', 'Ab', 'E', 'Ua', 'Ub', 'Z'];
    expect(selectedCategories(mixed)).toEqual([]);
    expect(toggleCategory(mixed, 'Corners only')).toEqual(CORNERS);
  });

  it('adds to other selected categories, and deselecting removes just that one', () => {
    const both = toggleCategory(CORNERS, 'Edges only');
    expect(both).toEqual(['Aa', 'Ab', 'E', 'H', 'Ua', 'Ub', 'Z']);
    expect(selectedCategories(both)).toEqual(['Edges only', 'Corners only']);
    expect(toggleCategory(both, 'Edges only')).toEqual(CORNERS);
    // Deselecting the last category leaves nothing picked: every case comes up.
    expect(toggleCategory(CORNERS, 'Corners only')).toEqual([]);
  });

  it('turns categories off when a single case is added or removed', () => {
    expect(selectedCategories(CORNERS)).toEqual(['Corners only']);
    expect(selectedCategories(toggleCase(CORNERS, 'Ua'))).toEqual([]);
    expect(selectedCategories(toggleCase(CORNERS, 'Aa'))).toEqual([]);
    // Back to exactly the category: it counts as selected again.
    expect(selectedCategories(toggleCase(toggleCase(CORNERS, 'Aa'), 'Aa'))).toEqual(['Corners only']);
    expect(selectedCategories(EDGES)).toEqual(['Edges only']);
  });

  it('treats every case picked as every category', () => {
    expect(selectedCategories([...CASE_IDS])).toHaveLength(4);
    const withoutEdges = toggleCategory([...CASE_IDS], 'Edges only');
    expect(withoutEdges.some((id) => EDGES.includes(id))).toBe(false);
    expect(withoutEdges).toHaveLength(17);
    expect(selectedCategories([])).toEqual([]);
  });
});
