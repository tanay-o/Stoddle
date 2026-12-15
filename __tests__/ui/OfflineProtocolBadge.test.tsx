// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { render, screen } from '@testing-library/react-native';

import {
  BUILT_WITH,
  OfflineProtocolBadge,
} from '../../src/ui/OfflineProtocolBadge';

test('the badge reads "Built with Offline Protocol", as the App Store permission asks', async () => {
  await render(<OfflineProtocolBadge />);
  expect(BUILT_WITH).toBe('Built with Offline Protocol');
  expect(screen.getByText('Built with Offline Protocol')).toBeTruthy();
  expect(screen.getByLabelText('Built with Offline Protocol')).toBeTruthy();
});

test('the badge is not a button: it only credits', async () => {
  await render(<OfflineProtocolBadge />);
  const badge = screen.getByTestId('offline-protocol-badge');
  expect(badge.props.accessibilityRole).toBeUndefined();
  expect(badge.props.onPress).toBeUndefined();
});
