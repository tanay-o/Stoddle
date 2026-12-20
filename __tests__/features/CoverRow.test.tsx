// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { render, screen } from '@testing-library/react-native';

import { CoverRow } from '../../src/features/log/CoverRow';

const covers = { a: 'data:a', b: 'data:b' };
const row = {
  covers,
  direction: 'right' as const,
  width: 390,
  coverWidth: 170,
  coverHeight: 252,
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
