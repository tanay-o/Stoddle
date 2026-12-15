// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';

import { FilterChips } from '../../src/ui/FilterChips';

const OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'unread', label: 'Unread' },
] as const;

test('the chip row keeps its own height on a page that grows to fill the screen', async () => {
  await render(
    <FilterChips
      options={[...OPTIONS]}
      value="all"
      onChange={() => {}}
      accessibilityLabel="Show"
    />,
  );
  // A ScrollView grows by default; in Messages' growing page that stretched the chips tall.
  const row = screen.getByLabelText('Show');
  expect(StyleSheet.flatten(row.props.style)).toMatchObject({ flexGrow: 0 });
});
