// SPDX-License-Identifier: AGPL-3.0-or-later
import { navigationRef } from '../../src/features/navigationRef';
import { attachNotificationTaps } from '../../src/features/notificationTaps';
import { FakeNotifier } from '../../src/notify/FakeNotifier';
import { useCircles } from '../../src/stores/circles';
import { useEvents } from '../../src/stores/events';
import { useIdentity } from '../../src/stores/identity';

let ready = false;
const navigate = jest.fn();

beforeEach(() => {
  jest.useFakeTimers();
  navigate.mockClear();
  ready = false;
  jest.spyOn(navigationRef, 'isReady').mockImplementation(() => ready);
  jest
    .spyOn(navigationRef, 'navigate')
    .mockImplementation(navigate as never);
  useIdentity.setState({ phase: 'loading' });
  useEvents.setState({ byCircle: {} });
});
afterEach(() => jest.useRealTimers());

function tap(target: Parameters<FakeNotifier['tap']>[0]) {
  const notifier = new FakeNotifier();
  attachNotificationTaps(notifier);
  notifier.tap(target);
}

const open = () => {
  ready = true;
  useIdentity.setState({ phase: 'ready' });
  jest.advanceTimersByTime(500);
};

test('a tap that opened the app waits until the screens are up', () => {
  tap({ type: 'conversation', kind: 'direct', id: 'demo1ana' });
  jest.advanceTimersByTime(1000);
  expect(navigate).not.toHaveBeenCalled();
  open();
  expect(navigate).toHaveBeenCalledTimes(1);
  expect(navigate).toHaveBeenCalledWith('Messages', {
    screen: 'Direct',
    params: { address: 'demo1ana' },
    initial: false,
  });
});

test('the reading reminder opens Log', () => {
  tap({ type: 'log' });
  open();
  expect(navigate).toHaveBeenCalledWith(
    'Log',
    expect.objectContaining({ screen: 'LogHome' }),
  );
});

test('a circle chat opens that circle', () => {
  tap({ type: 'conversation', kind: 'circle', id: 'c9' });
  open();
  expect(useCircles.getState().activeCircleId).toBe('c9');
  expect(navigate).toHaveBeenCalledWith(
    'Circles',
    expect.objectContaining({ screen: 'CircleHome' }),
  );
});

test('a meetup waits for its circle to load', () => {
  tap({ type: 'meetup', circleId: 'c1', eventId: 'e1', known: 'k' });
  open();
  expect(navigate).not.toHaveBeenCalled();
  useEvents.setState({
    byCircle: {
      c1: {
        circleId: 'c1',
        circleName: 'Club',
        responses: {},
        members: [],
        myRole: 'member',
        events: [
          { id: 'e1', title: 'T', place: '', startsAt: 1, endsAt: 2, hostAddress: 'h' },
        ],
      },
    },
  });
  jest.advanceTimersByTime(500);
  expect(navigate).toHaveBeenCalledWith(
    'Events',
    expect.objectContaining({ screen: 'EventDetail' }),
  );
});

test('it gives up on a tap it can never open', () => {
  tap({ type: 'meetup', circleId: 'gone', eventId: 'e1', known: 'k' });
  open();
  jest.advanceTimersByTime(60_000);
  expect(jest.getTimerCount()).toBe(0);
  expect(navigate).not.toHaveBeenCalled();
});
