// SPDX-License-Identifier: AGPL-3.0-or-later
import { act, renderHook } from '@testing-library/react-native';

import type { CircleEvent } from '../../src/domain/types';
import { useMeetupsSeen } from '../../src/features/events/useMeetupsSeen';
import { useCircles } from '../../src/stores/circles';
import { useEvents } from '../../src/stores/events';
import { useIdentity } from '../../src/stores/identity';
import { noticesNow, useNoticeState } from '../../src/stores/notices';

jest.mock('../../src/data/notices', () => ({
  listSeenNotices: jest.fn(async () => []),
  markNoticesSeen: jest.fn(async () => {}),
}));
jest.mock('../../src/stores/services', () => ({
  services: () => ({ db: Promise.resolve({}) }),
}));

const meetup = (id: string): CircleEvent => ({
  id,
  title: id,
  place: 'Café',
  startsAt: Date.now() + 3_600_000,
  endsAt: Date.now() + 7_200_000,
  hostAddress: 'off1host',
});

/** A screen's navigation whose blur the test fires. */
function screenNavigation() {
  let blur = () => {};
  return {
    addListener: (_: 'blur', run: () => void) => {
      blur = run;
      return () => {};
    },
    leave: () => act(async () => blur()),
  };
}

const waiting = () =>
  noticesNow(Date.now())
    .map(n => (n.ref.type === 'meetup' ? n.ref.eventId : n.kind))
    .sort();

beforeEach(() => {
  useIdentity.setState({ address: 'off1me' } as never);
  useNoticeState.setState({ seen: new Set(), since: 0 });
  useCircles.setState({
    requests: [{ from: 'off1bo', name: 'Bo', circleName: 'Dune' }],
    joinRequests: [],
  } as never);
  useEvents.setState({
    byCircle: {
      c1: {
        circleId: 'c1',
        circleName: 'Dune',
        events: [meetup('e1'), meetup('e2')],
      },
      c2: { circleId: 'c2', circleName: 'Emma', events: [meetup('e3')] },
    },
  } as never);
});

test('leaving Events marks every meetup seen, and leaves requests waiting', async () => {
  const navigation = screenNavigation();
  await renderHook(() => useMeetupsSeen(navigation));
  expect(waiting()).toEqual(['circle_invite', 'e1', 'e2', 'e3']);
  await navigation.leave();
  expect(waiting()).toEqual(['circle_invite']);
});

test('leaving one meetup marks only that one seen', async () => {
  const navigation = screenNavigation();
  await renderHook(() =>
    useMeetupsSeen(navigation, { circleId: 'c1', eventId: 'e1' }),
  );
  await navigation.leave();
  expect(waiting()).toEqual(['circle_invite', 'e2', 'e3']);
});

test('going back from a meetup, which takes its screen away, marks it too', async () => {
  const view = await renderHook(() =>
    useMeetupsSeen(screenNavigation(), { circleId: 'c1', eventId: 'e2' }),
  );
  await act(async () => view.unmount());
  expect(waiting()).toEqual(['circle_invite', 'e1', 'e3']);
});
