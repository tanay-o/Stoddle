// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { render, screen } from '@testing-library/react-native';

import { DEFAULT_SHARES } from '../../src/domain/profiles';
import type { ReaderProfile } from '../../src/domain/profiles';
import { PersonScreen } from '../../src/features/people/PersonScreen';
import { useCircle } from '../../src/stores/circle';
import { useEvents } from '../../src/stores/events';
import { useFriends } from '../../src/stores/friends';
import { useNearby } from '../../src/stores/nearby';
import { usePeople } from '../../src/stores/people';
import { useProfiles } from '../../src/stores/profiles';
import { WithGems } from '../../test-support/pageGems';

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);

const navigation = { goBack: jest.fn(), canGoBack: () => true } as any;
const route = { params: { address: 'off1ada' } } as any;

const myProfile = (): ReaderProfile => ({
  id: 'p1',
  label: 'Personal',
  name: 'Me',
  handle: 'me',
  about: '',
  picture: 'initials',
  symbol: null,
  colour: 'buckram',
  genres: ['Fantasy'],
  formats: [],
  pace: null,
  languages: [],
  interests: [],
  favourites: [],
  shares: { ...DEFAULT_SHARES },
  createdAt: 1,
});

const ada = (about: string) => ({
  address: 'off1ada',
  name: 'Ada',
  look: { symbol: 'rocket' as const, colour: 'moss' as const },
  about,
  firstSeen: 100,
  lastNear: null,
  nearCount: 0,
  lastMessage: null,
});

beforeEach(() => {
  useCircle.setState({ circleId: null, members: [] } as any);
  useEvents.setState({ byCircle: {} } as any);
  useFriends.setState({ friends: [], reviewDue: 0 });
  useNearby.setState({ present: [], lostAt: {} } as any);
  useProfiles.setState({
    profiles: [myProfile()],
    activeId: 'p1',
    versions: {},
    loaded: true,
    dismissed: [],
  });
});

test('shows their symbol and About line under the name', async () => {
  usePeople.setState({ loaded: true, people: [ada('Slow reader')] });
  await render(<PersonScreen navigation={navigation} route={route} />);
  expect(
    screen.getByTestId('avatar-symbol-rocket', { includeHiddenElements: true }),
  ).toBeTruthy();
  expect(screen.getByTestId('person-about').props.children).toBe('Slow reader');
});

test('no About line when they wrote none', async () => {
  usePeople.setState({ loaded: true, people: [ada('')] });
  await render(<PersonScreen navigation={navigation} route={route} />);
  expect(screen.queryByTestId('person-about')).toBeNull();
});

describe('messages', () => {
  const { act, fireEvent } = require('@testing-library/react-native');
  const { useDirect } = require('../../src/stores/direct');

  beforeEach(() => {
    usePeople.setState({ loaded: true, people: [ada('')] });
    useDirect.setState({ blocked: [] });
  });

  test('Message, the page’s gem, opens a conversation with them', async () => {
    const navigate = jest.fn();
    await render(
      <WithGems>
        <PersonScreen navigation={{ ...navigation, navigate }} route={route} />
      </WithGems>,
    );
    await act(() =>
      fireEvent.press(screen.getByRole('button', { name: 'Message' })),
    );
    expect(navigate).toHaveBeenCalledWith('Direct', { address: 'off1ada' });
  });

  test('Block asks first; blocked, there is no Message button and Unblock undoes it', async () => {
    const block = jest.fn(async () => {});
    const unblock = jest.fn(async () => {});
    useDirect.setState({ block, unblock });
    await render(<PersonScreen navigation={navigation} route={route} />);
    await act(() => fireEvent.press(screen.getByText('Block')));
    expect(
      screen.getByText(
        "Messages from Ada will no longer reach this phone. They won't be told.",
      ),
    ).toBeTruthy();
    expect(block).not.toHaveBeenCalled();
    // The sheet's button, drawn after the page's own.
    await act(() => fireEvent.press(screen.getAllByText('Block').at(-1)!));
    expect(block).toHaveBeenCalledWith('off1ada');

    await act(() => useDirect.setState({ blocked: ['off1ada'] }));
    expect(screen.queryByRole('button', { name: 'Message' })).toBeNull();
    await act(() => fireEvent.press(screen.getByText('Unblock')));
    expect(unblock).toHaveBeenCalledWith('off1ada');
  });
});

describe('Report', () => {
  const { act, fireEvent } = require('@testing-library/react-native');
  const { Linking } = require('react-native');
  const { useDirect } = require('../../src/stores/direct');
  afterEach(() => jest.restoreAllMocks());

  test('Report asks first, then blocks and opens a mail draft to Stoddle', async () => {
    const config = require('../../src/config');
    const address = jest.replaceProperty(
      config,
      'REPORT_EMAIL',
      'report@stoddle.test',
    );
    const block = jest.fn(async () => {});
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    usePeople.setState({ loaded: true, people: [ada('')] });
    useDirect.setState({ block, blocked: [] });
    await render(<PersonScreen navigation={navigation} route={route} />);
    await act(() => fireEvent.press(screen.getByText('Report')));
    expect(
      screen.getByText(
        "Ada will be blocked on this phone, and you can email Stoddle about what happened. They won't be told.",
      ),
    ).toBeTruthy();
    expect(block).not.toHaveBeenCalled();
    await act(() => fireEvent.press(screen.getAllByText('Report').at(-1)!));
    expect(block).toHaveBeenCalledWith('off1ada');
    expect(open).toHaveBeenCalledTimes(1);
    const url = open.mock.calls[0][0] as string;
    expect(
      url.startsWith('mailto:report@stoddle.test?subject=Report%3A%20Ada'),
    ).toBe(true);
    expect(url).not.toContain('off1ada');
    address.restore();
    open.mockRestore();
  });

  test('with no report address, Report only blocks', async () => {
    const config = require('../../src/config');
    const address = jest.replaceProperty(config, 'REPORT_EMAIL', null);
    const block = jest.fn(async () => {});
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    usePeople.setState({ loaded: true, people: [ada('')] });
    useDirect.setState({ block, blocked: [] });
    await render(<PersonScreen navigation={navigation} route={route} />);
    await act(() => fireEvent.press(screen.getByText('Report')));
    expect(
      screen.getByText(
        "Ada will be blocked on this phone. They won't be told.",
      ),
    ).toBeTruthy();
    await act(() => fireEvent.press(screen.getAllByText('Report').at(-1)!));
    expect(block).toHaveBeenCalledWith('off1ada');
    expect(open).not.toHaveBeenCalled();
    address.restore();
    open.mockRestore();
  });
});

test('friend card shows @handle, In common, Reads, and active friend button', async () => {
  const future = Date.now() + 10 * 86_400_000;
  usePeople.setState({ loaded: true, people: [ada('Slow reader')] });
  useFriends.setState({
    friends: [
      {
        address: 'off1ada',
        profileId: 'p1',
        days: 30,
        since: Date.now(),
        lapsesAt: future,
        lastReviewed: Date.now(),
        state: 'active',
        card: {
          name: 'Ada',
          handle: 'ada_reads',
          symbol: 'rocket',
          colour: 'moss',
          about: 'Slow reader',
          genres: ['Fantasy'],
          formats: [],
          pace: null,
          languages: [],
          interests: [],
          favourites: [],
          pastNames: [],
        },
      },
    ],
    reviewDue: 0,
  });
  await render(<PersonScreen navigation={navigation} route={route} />);
  expect(screen.getByText('@ada_reads')).toBeTruthy();
  expect(screen.getByText('In common')).toBeTruthy();
  expect(screen.getByText('Reads')).toBeTruthy();
  expect(screen.getAllByText('Fantasy').length).toBeGreaterThan(0);
  expect(screen.getByText(/Friends · /)).toBeTruthy();
});

test('stranger nearby keeps name only without profile card sections', async () => {
  usePeople.setState({
    loaded: true,
    people: [{ ...ada(''), name: null, look: { symbol: null, colour: null } }],
  });
  await render(<PersonScreen navigation={navigation} route={route} />);
  expect(screen.getByText('Someone nearby')).toBeTruthy();
  expect(screen.queryByText('In common')).toBeNull();
  expect(screen.queryByText('Reads')).toBeNull();
});
