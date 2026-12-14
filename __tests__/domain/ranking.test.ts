// SPDX-License-Identifier: AGPL-3.0-or-later
import { rankLeaderboard } from '../../src/domain/ranking';

const entry = (address: string, value: number) => ({
  address,
  name: address.toUpperCase(),
  value,
});

describe('rankLeaderboard', () => {
  it('sorts by value, highest first', () => {
    const board = rankLeaderboard([
      entry('a', 1),
      entry('b', 3),
      entry('c', 2),
    ]);
    expect(board.map(e => e.address)).toEqual(['b', 'c', 'a']);
  });

  it('breaks ties by address ascending', () => {
    const board = rankLeaderboard([
      entry('c', 5),
      entry('a', 5),
      entry('b', 5),
    ]);
    expect(board.map(e => e.address)).toEqual(['a', 'b', 'c']);
  });

  it('shares a rank on equal values and skips the next rank', () => {
    const board = rankLeaderboard([
      entry('a', 9),
      entry('b', 5),
      entry('c', 5),
      entry('d', 1),
    ]);
    expect(board.map(e => e.rank)).toEqual([1, 2, 2, 4]);
  });

  it('orders the same regardless of input order', () => {
    const one = rankLeaderboard([entry('b', 2), entry('a', 2), entry('c', 7)]);
    const two = rankLeaderboard([entry('c', 7), entry('a', 2), entry('b', 2)]);
    expect(one).toEqual(two);
  });

  it('compares addresses by code unit, not locale', () => {
    const board = rankLeaderboard([entry('a', 1), entry('B', 1)]);
    expect(board.map(e => e.address)).toEqual(['B', 'a']);
  });
});
