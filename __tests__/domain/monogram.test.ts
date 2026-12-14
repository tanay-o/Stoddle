// SPDX-License-Identifier: AGPL-3.0-or-later
import { monogram } from '../../src/domain/monogram';

describe('monogram', () => {
  it('takes the first letters of the first two words', () => {
    expect(monogram('Thursday readers')).toBe('TR');
    expect(monogram('the  long   winter club')).toBe('TL');
  });

  it('takes one letter from a one-word name', () => {
    expect(monogram('Bookworms')).toBe('B');
  });

  it('skips marks and keeps letters beyond ASCII', () => {
    expect(monogram('“Élan” — 2026')).toBe('É2');
    expect(monogram('  ')).toBe('·');
  });
});
