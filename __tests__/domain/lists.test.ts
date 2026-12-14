// SPDX-License-Identifier: AGPL-3.0-or-later
import { LIST_NAME_MAX, cleanListName, shelfEntries } from '../../src/domain/lists';

describe('cleanListName', () => {
  test('trims and keeps a name of 1 to 40 characters', () => {
    expect(cleanListName('  Summer 2026 ')).toBe('Summer 2026');
    expect(LIST_NAME_MAX).toBe(40);
    expect(cleanListName('x'.repeat(40))).toBe('x'.repeat(40));
  });
  test('refuses an empty name or one too long', () => {
    expect(cleanListName('   ')).toBeNull();
    expect(cleanListName('x'.repeat(41))).toBeNull();
  });
  test('folds runs of spaces and line breaks into one space', () => {
    expect(cleanListName('Book\n  club')).toBe('Book club');
  });
});

describe('shelfEntries', () => {
  test('the five piles first, then lists by position', () => {
    const entries = shelfEntries([
      { id: 'b', name: 'B', createdAt: 2, position: 1 },
      { id: 'a', name: 'A', createdAt: 1, position: 0 },
    ]);
    expect(entries).toEqual([
      { kind: 'pile', status: 'reading' },
      { kind: 'pile', status: 'next' },
      { kind: 'pile', status: 'want' },
      { kind: 'pile', status: 'finished' },
      { kind: 'pile', status: 'dnf' },
      { kind: 'list', id: 'a' },
      { kind: 'list', id: 'b' },
    ]);
  });
});
