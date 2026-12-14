// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';

import type { CheckInStatus } from '../../src/domain/events';
import { CheckInSection } from '../../src/features/events/CheckInSection';

const startsAt = new Date(2026, 10, 20, 19, 0).getTime();

async function setup(
  overrides: Partial<React.ComponentProps<typeof CheckInSection>> = {},
) {
  const props = {
    status: 'ready' as CheckInStatus,
    isHost: false,
    hostName: 'Ada',
    startsAt,
    open: true,
    canOpen: true,
    checkedIn: [],
    busy: false,
    error: null,
    onCheckIn: jest.fn(),
    onOpen: jest.fn(),
    onClose: jest.fn(),
    ...overrides,
  };
  const view = await render(<CheckInSection {...props} />);
  return { props, view };
}

const button = (name: string) => screen.getByRole('button', { name });

describe('a member', () => {
  test('can check in only when ready', async () => {
    const { props } = await setup({ status: 'ready' });
    expect(button('Check in')).toBeEnabled();
    await fireEvent.press(button('Check in'));
    expect(props.onCheckIn).toHaveBeenCalledTimes(1);
    expect(screen.getByText("You're near Ada. Tap to check in.")).toBeTruthy();
  });

  test.each<[CheckInStatus, string]>([
    ['not_open', 'Waiting for Ada to open check-in.'],
    ['host_away', "Get close to Ada's phone to check in."],
    ['ended', 'This meetup has ended.'],
    ['cancelled', 'This meetup was cancelled.'],
  ])('is told why the button is off when %s', async (status, text) => {
    const { props } = await setup({ status });
    expect(button('Check in')).toBeDisabled();
    await fireEvent.press(button('Check in'));
    expect(props.onCheckIn).not.toHaveBeenCalled();
    expect(screen.getByText(text)).toBeTruthy();
  });

  test('sees when check-in opens before the meetup starts', async () => {
    await setup({ status: 'not_started' });
    expect(button('Check in')).toBeDisabled();
    expect(screen.getByText(/^Check-in opens at /)).toBeTruthy();
  });

  test('sees they are checked in', async () => {
    await setup({ status: 'checked_in' });
    // The button has turned into a stamp with the time.
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText('Checked in')).toBeTruthy();
    expect(screen.getByText("You're checked in.")).toBeTruthy();
  });

  test('is never offered a check-in while one is being saved', async () => {
    await setup({ status: 'ready', busy: true });
    expect(button('Check in')).toBeDisabled();
  });
});

describe('the host', () => {
  test('opens check-in only during event mode', async () => {
    const { props } = await setup({ isHost: true, open: false, canOpen: true });
    await fireEvent.press(button('Open check-in'));
    expect(props.onOpen).toHaveBeenCalled();

    await setup({ isHost: true, open: false, canOpen: false });
    expect(
      screen.getAllByRole('button', { name: 'Open check-in' }).pop(),
    ).toBeDisabled();
  });

  test('closes check-in and sees who has checked in', async () => {
    const { props } = await setup({
      isHost: true,
      open: true,
      checkedIn: [
        { address: 'off1host', name: 'You', at: startsAt },
        { address: 'off1bo', name: 'Bo', at: startsAt + 60_000 },
      ],
    });
    expect(screen.getByText('Checked in (2)')).toBeTruthy();
    expect(screen.getByText('Bo')).toBeTruthy();
    await fireEvent.press(button('Close check-in'));
    expect(props.onClose).toHaveBeenCalled();
  });

  test('sees an empty list before anyone arrives', async () => {
    await setup({ isHost: true, open: true, checkedIn: [] });
    expect(screen.getByText('Nobody yet.')).toBeTruthy();
  });
});
