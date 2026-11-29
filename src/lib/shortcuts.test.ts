import { describe, expect, it } from 'vitest';
import { cycle } from './shortcuts';

describe('cycle', () => {
  it('steps through a list and wraps round', () => {
    const xs = ['a', 'b', 'c'];
    expect(cycle(xs, 'a', 1)).toBe('b');
    expect(cycle(xs, 'c', 1)).toBe('a');
    expect(cycle(xs, 'a', -1)).toBe('c');
  });
});
