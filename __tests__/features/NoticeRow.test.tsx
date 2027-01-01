// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import type { Notice } from '../../src/domain/notices';
import { NoticeRow } from '../../src/features/notices/NoticeRow';
import { acceptNotice, declineNotice } from '../../src/stores/notices';

jest.mock('../../src/stores/notices', () => ({
  acceptNotice: jest.fn(async () => {}),
  declineNotice: jest.fn(async () => {}),
}));
jest.mock('../../src/features/nearbyGate', () => ({
  ensureNearby: jest.fn(async () => true),
}));
jest.mock('../../src/features/notices/openNotice', () => ({
  openNotice: jest.fn(),
}));
// The gesture is the library's; a swipe here is what it reports.
jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => {
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: ({ children, onSwipeableWillOpen, enabled }: any) => (
      <View testID="swipe" {...{ onSwipe: onSwipeableWillOpen, enabled }}>
        {children}
      </View>
    ),
  };
});

const notice = (kind: Notice['kind'], ref: Notice['ref']): Notice => ({
  id: kind,
  kind,
  title: 'Slow Readers',
  line: 'Ana invited you',
  at: null,
  actionable: true,
  people: true,
  ref,
});
const invite = notice('circle_invite', {
  type: 'invite',
  from: 'off1ana',
  name: 'Ana',
  circleName: 'Slow Readers',
});
const swipe = (direction: 'left' | 'right') =>
  act(async () => {
    fireEvent(screen.getByTestId('swipe'), 'swipe', direction);
  });

beforeEach(() => jest.clearAllMocks());

test('a swipe to the right accepts, and one to the left declines', async () => {
  await render(<NoticeRow notice={invite} />);
  await swipe('right');
  expect(acceptNotice).toHaveBeenCalledWith(invite);
  expect(declineNotice).not.toHaveBeenCalled();
  await swipe('left');
  expect(declineNotice).toHaveBeenCalledWith(invite);
  expect(acceptNotice).toHaveBeenCalledTimes(1);
});

test('the buttons still answer', async () => {
  await render(<NoticeRow notice={invite} />);
  await act(async () => {
    fireEvent.press(screen.getByLabelText('Accept, Slow Readers'));
  });
  expect(acceptNotice).toHaveBeenCalledTimes(1);
});

test('news has nothing to swipe', async () => {
  await render(<NoticeRow notice={notice('bloom', { type: 'bloom' })} />);
  expect(screen.queryByTestId('swipe')).toBeNull();
});

test('each wears its kind’s ring, and none has word buttons', async () => {
  await render(
    <>
      <NoticeRow notice={invite} />
      <NoticeRow notice={notice('bloom', { type: 'bloom' })} />
    </>,
  );
  expect(screen.getByTestId('ring-request')).toBeTruthy();
  expect(screen.getByTestId('ring-bloom')).toBeTruthy();
  expect(screen.queryByText('Accept')).toBeNull();
  expect(screen.queryByText('Decline')).toBeNull();
});

test('a suggested book is added or declined there, under the book ring', async () => {
  const suggested = notice('book_suggestion', {
    type: 'suggestion',
    from: 'off1ana',
    circleId: 'c1',
    id: 's1',
  });
  await render(<NoticeRow notice={suggested} />);
  expect(screen.getByTestId('ring-book')).toBeTruthy();
  await act(async () => {
    fireEvent.press(screen.getByLabelText('Add, Slow Readers'));
  });
  expect(acceptNotice).toHaveBeenCalledWith(suggested);
  await swipe('left');
  expect(declineNotice).toHaveBeenCalledWith(suggested);
});
