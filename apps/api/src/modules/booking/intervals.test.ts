import { describe, expect, it } from 'vitest';
import { mergeIntervals, subtractIntervals, type Interval } from './intervals';

const iv = (start: number, end: number): Interval => ({ start, end });

describe('mergeIntervals', () => {
  it('sorts, joins overlapping and touching intervals, drops empty ones', () => {
    expect(mergeIntervals([iv(5, 7), iv(1, 3), iv(3, 4), iv(6, 9), iv(10, 10)])).toEqual([
      iv(1, 4),
      iv(5, 9),
    ]);
  });

  it('does not mutate its input', () => {
    const input = [iv(1, 3), iv(2, 5)];
    mergeIntervals(input);
    expect(input).toEqual([iv(1, 3), iv(2, 5)]);
  });
});

describe('subtractIntervals', () => {
  it.each([
    ['no cuts', [iv(0, 10)], [], [iv(0, 10)]],
    ['hole in the middle', [iv(0, 10)], [iv(3, 5)], [iv(0, 3), iv(5, 10)]],
    ['cut the start', [iv(0, 10)], [iv(-5, 2)], [iv(2, 10)]],
    ['cut the end', [iv(0, 10)], [iv(8, 20)], [iv(0, 8)]],
    ['cut everything', [iv(0, 10)], [iv(0, 10)], []],
    ['touching cut leaves it intact', [iv(0, 10)], [iv(10, 12), iv(-2, 0)], [iv(0, 10)]],
    ['overlapping cuts', [iv(0, 10)], [iv(2, 4), iv(3, 6)], [iv(0, 2), iv(6, 10)]],
    [
      'several ranges, one cut across both',
      [iv(0, 4), iv(6, 10)],
      [iv(3, 7)],
      [iv(0, 3), iv(7, 10)],
    ],
  ])('%s', (_label, base, cuts, expected) => {
    expect(subtractIntervals(base, cuts)).toEqual(expected);
  });
});
