import { CASE_GROUPS, CASE_IDS, type CaseId } from '../cube/pll';

/*
 * Picking cases in Settings. A category (Edges only, Corners only, …) counts as selected only
 * while the picked cases are exactly whole categories. Picking a category keeps the other
 * selected categories and drops any loose cases; picking or dropping a single case leaves
 * loose or missing cases, so no category is selected any more.
 */

const inOrder = (ids: Iterable<CaseId>): CaseId[] => {
  const set = new Set(ids);
  return CASE_IDS.filter((c) => set.has(c));
};

/** The categories that make up the picked cases exactly; none if any loose case is picked. */
export function selectedCategories(cases: readonly CaseId[]): string[] {
  const picked = new Set(cases);
  if (!picked.size) return [];
  const whole = CASE_GROUPS.filter((g) => g.ids.every((id) => picked.has(id)));
  const covered = new Set(whole.flatMap((g) => g.ids));
  return covered.size === picked.size ? whole.map((g) => g.label) : [];
}

/** Select or deselect a category: the result is exactly the selected categories' cases. */
export function toggleCategory(cases: readonly CaseId[], label: string): CaseId[] {
  const on = new Set(selectedCategories(cases));
  if (on.has(label)) on.delete(label);
  else on.add(label);
  return inOrder(CASE_GROUPS.filter((g) => on.has(g.label)).flatMap((g) => g.ids));
}

/** Pick or drop a single case. */
export function toggleCase(cases: readonly CaseId[], id: CaseId): CaseId[] {
  const next = new Set(cases);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return inOrder(next);
}
