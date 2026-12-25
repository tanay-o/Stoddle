// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { render, screen } from '@testing-library/react-native';

import { flatTabs } from '../../src/domain/bookTabs';
import { pickTabs } from '../../src/domain/pickPage';
import { QUOTED_PICKS } from '../../src/domain/quotedPicks';
import { COVER_GAP, CoverRow } from '../../src/features/log/CoverRow';

const covers = { a: 'data:a', b: 'data:b' };
const row = {
  covers,
  direction: 'right' as const,
  width: 390,
  coverWidth: 170,
  coverHeight: 176,
  away: { value: 0 } as never,
};
const shown = () =>
  screen.queryAllByTestId('drifting-cover', { includeHiddenElements: true })
    .length;

test('Reduce Motion: the covers stand still once a few are in', async () => {
  await render(<CoverRow {...row} ids={['a', 'b']} moving={false} still />);
  expect(shown()).toBe(0);
  await render(<CoverRow {...row} ids={['a', 'b']} moving still />);
  expect(shown()).toBe(2);
});

test("no sticker reaches the next cover's: each has half the gap", () => {
  const box = { width: 119, height: 176 };
  for (const pick of QUOTED_PICKS)
    for (const tab of flatTabs(pickTabs(pick), box)) {
      const out = Math.max(
        -tab.left,
        -tab.top,
        tab.left + tab.width - box.width,
        tab.top + tab.height - box.height,
      );
      expect(out).toBeLessThanOrEqual(COVER_GAP / 2);
    }
});
