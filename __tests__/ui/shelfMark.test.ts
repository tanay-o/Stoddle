// SPDX-License-Identifier: AGPL-3.0-or-later
import { LEAF } from '../../src/domain/book3d';
import { bookTabs, flatTabs } from '../../src/domain/bookTabs';
import { movedTo } from '../../src/domain/stuck';
import type { Stuck } from '../../src/domain/stuck';
import { coverSizes, shelfMark } from '../../src/ui/theme';

test('the bar under the middle book is clear of the longest thing at its foot', () => {
  const kinds = [
    { kind: 'tab', colour: 'yellow' },
    { kind: 'strip', colour: 'yellow' },
    { kind: 'note', colour: 'yellow', shape: 'square' },
  ];
  // As far down as each may be dragged.
  const stuck = kinds.map((item, i) => {
    const at = { id: `${i}`, item, side: 'bottom', at: 0.5 };
    const note = { id: `${i}`, item, x: 0, y: 0 };
    return movedTo(
      (item.kind === 'note' ? note : at) as Stuck,
      LEAF.width / 2,
      LEAF.height * 2,
    );
  });
  const box = coverSizes.title;
  const tabs = flatTabs(bookTabs([{ id: 'p', page: 1, stuck }], 10), box);
  expect(tabs).toHaveLength(3);
  for (const tab of tabs)
    expect(tab.top + tab.height - box.height).toBeLessThanOrEqual(
      shelfMark.pile - 4,
    );
});
