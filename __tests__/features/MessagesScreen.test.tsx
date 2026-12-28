// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { Text } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import type { Loan } from '../../src/domain/loans';
import type { Person } from '../../src/domain/people';
import {
  DialPageGemsProvider,
  useCurrentPageGems,
} from '../../src/features/dialPageGems';
import { MessagesScreen } from '../../src/features/messages/MessagesScreen';
import { useFriends } from '../../src/stores/friends';
import { useCircles } from '../../src/stores/circles';
import type { InboxRow } from '../../src/data/direct';
import { useDirect } from '../../src/stores/direct';
import { useEvents } from '../../src/stores/events';
import { useIdentity } from '../../src/stores/identity';
import { useNearby } from '../../src/stores/nearby';
import { useLoans } from '../../src/stores/loans';
import { usePeople } from '../../src/stores/people';

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);

const navigate = jest.fn();
const setOptions = jest.fn();
const getParent = jest.fn(() => ({ navigate: jest.fn() }));
const setOptionsCalls = () => setOptions.mock.calls.map(c => c[0]);
const addListener = jest.fn(() => () => {});

/** The screen's gems, drawn as plain buttons, as the dial would show them. */
function Gems() {
  const page = useCurrentPageGems();
  return (
    <>
      {page?.gems.map(g => (
        <Text key={g.key} accessibilityRole="button" onPress={g.onPress}>
          {g.label}
        </Text>
      ))}
    </>
  );
}

const person = (address: string, over: Partial<Person> = {}): Person => ({
  address,
  name: null,
  look: { symbol: null, colour: null },
  about: '',
  firstSeen: 100,
  lastNear: null,
  nearCount: 0,
  lastMessage: null,
  ...over,
});

beforeEach(() => {
  navigate.mockClear();
  setOptions.mockClear();
  useIdentity.setState({ sync: 'on', address: 'off1me' } as never);
  useNearby.setState({ present: [], lostAt: {} });
  useDirect.setState({ inbox: [], blocked: [] });
  useFriends.setState({ friends: [], reviewDue: 0 });
  useCircles.setState({ requests: [], joinRequests: [] });
  useLoans.setState({ loans: [] });
  usePeople.setState({
    loaded: true,
    people: [
      person('off1ada', { name: 'Ada', lastMessage: Date.now() - 60_000 }),
      person('off1stranger0000000000', { lastNear: Date.now(), nearCount: 3 }),
      person('off1zoe', { name: 'Zoe' }),
    ],
  });
  useEvents.setState({
    byCircle: {
      c1: {
        circleId: 'c1',
        circleName: 'Sunday Readers',
        events: [],
        responses: {},
        members: [{ address: 'off1zoe', name: 'Zoe', role: 'member' }],
        myRole: 'admin',
      },
    },
  } as any);
});

const renderInbox = () =>
  render(
    <DialPageGemsProvider>
      <MessagesScreen
        navigation={{ navigate, setOptions, getParent, addListener } as any}
        route={{} as any}
      />
      <Gems />
    </DialPageGemsProvider>,
  );

const row = (over: Partial<InboxRow>): InboxRow => ({
  kind: 'direct',
  id: 'off1ada',
  title: 'Ada',
  last: 'Hi',
  lastSender: 'off1ada',
  ts: Date.now(),
  unread: 0,
  spoiler: false,
  joinedAt: null,
  ...over,
});

const offer = {
  id: 'L1',
  bookId: '',
  role: 'borrower',
  peer: { address: 'off1ada', name: 'Ada', emoji: '', colour: '' },
  edition: { title: 'Klara and the Sun', author: 'Kazuo Ishiguro' },
  state: 'offered',
  returnBy: null,
  createdAt: 1,
  restored: false,
  closedAt: null,
} as unknown as Loan;

describe('Messages', () => {
  test('"Built with Offline Protocol" sits at the very bottom, with or without conversations', async () => {
    useDirect.setState({ inbox: [] } as any);
    await renderInbox();
    expect(screen.getByText('No messages yet')).toBeTruthy();
    expect(screen.getByTestId('offline-protocol-badge')).toBeTruthy();
    useDirect.setState({ inbox: [row({})] } as any);
    expect(screen.getByTestId('offline-protocol-badge')).toBeTruthy();
  });

  test('it opens on Messages: conversations newest first, unread ones marked', async () => {
    useDirect.setState({
      inbox: [
        row({ id: 'off1ada', title: 'Ada', last: 'Chapter 9?', unread: 2 }),
        row({
          kind: 'circle',
          id: 'c1',
          title: 'Sunday Readers',
          last: 'See you Sunday',
          unread: 0,
        }),
      ],
    });
    await renderInbox();
    expect(screen.getByLabelText(/^Ada, 2 unread\. Chapter 9\?/)).toBeTruthy();
    expect(screen.getAllByTestId('unread-count')).toHaveLength(1);
    const tree = JSON.stringify(screen.toJSON());
    expect(tree.indexOf('Ada')).toBeLessThan(tree.indexOf('Sunday Readers'));
  });

  test('a circle row wears its cloth', async () => {
    const { bindings, clothTone, radius } = require('../../src/ui/theme');
    useCircles.setState({
      circles: [{ id: 'c1', name: 'Sunday Readers', binding: 'oxblood' }],
    } as never);
    useDirect.setState({
      inbox: [
        row({
          kind: 'circle',
          id: 'c1',
          title: 'Sunday Readers',
          last: 'Hi',
          lastSender: 'off1zoe',
        }),
      ],
    });
    await renderInbox();
    const avatar = screen.getByTestId('avatar', {
      includeHiddenElements: true,
    });
    expect(avatar).toHaveStyle({
      borderRadius: radius.md,
      backgroundColor: bindings.oxblood.light,
    });
    expect(screen.getByText('Sunday Readers')).toHaveStyle({
      color: clothTone('oxblood', 'light'),
    });
    expect(screen.getByLabelText(/^Sunday Readers, circle/)).toBeTruthy();
  });

  test('unread shows a count pill', async () => {
    useDirect.setState({ inbox: [row({ unread: 2 })] });
    await renderInbox();
    expect(screen.getByTestId('unread-count')).toHaveTextContent('2');
    expect(screen.queryByTestId('unread-dot')).toBeNull();
  });

  test('a circle row previews "Ravi: chapter 4!"', async () => {
    usePeople.setState({ people: [person('off1ravi', { name: 'Ravi' })] });
    useDirect.setState({
      inbox: [
        row({
          kind: 'circle',
          id: 'c1',
          title: 'Sunday Readers',
          last: 'chapter 4!',
          lastSender: 'off1ravi',
        }),
      ],
    });
    await renderInbox();
    expect(screen.getByText('Ravi: chapter 4!')).toBeTruthy();
  });

  test('your own newest message starts “You:”, and a spoiler is never previewed', async () => {
    useDirect.setState({
      inbox: [
        row({ id: 'off1ada', last: 'On my way', lastSender: 'off1me' }),
        row({
          id: 'off1bob',
          title: 'Bob',
          last: 'Dorothea dies',
          spoiler: true,
        }),
      ],
    });
    await renderInbox();
    expect(screen.getByText('You: On my way')).toBeTruthy();
    expect(screen.getByText('Spoiler')).toBeTruthy();
    expect(screen.queryByText(/Dorothea/)).toBeNull();
  });

  test('a person’s conversation opens in People; a circle’s opens its chat', async () => {
    const tabs = { navigate: jest.fn() };
    getParent.mockReturnValue(tabs);
    useDirect.setState({
      inbox: [
        row({}),
        row({ kind: 'circle', id: 'c1', title: 'Sunday Readers' }),
      ],
    });
    await renderInbox();
    await act(() => fireEvent.press(screen.getByTestId('inbox-off1ada')));
    expect(navigate).toHaveBeenCalledWith('Direct', { address: 'off1ada' });
    await act(() => fireEvent.press(screen.getByTestId('inbox-c1')));
    expect(tabs.navigate).toHaveBeenCalledWith('Circles', {
      screen: 'CircleHome',
      initial: false,
    });
  });

  test('reporting a conversation from its long press asks, then blocks', async () => {
    jest.useFakeTimers();
    const block = jest.fn(async () => {});
    useDirect.setState({ inbox: [row({})], block, blocked: [] });
    await renderInbox();
    await act(() =>
      fireEvent(screen.getByTestId('inbox-off1ada'), 'longPress'),
    );
    await act(() => fireEvent.press(screen.getByText('Report')));
    await act(async () => {
      jest.advanceTimersByTime(400);
    });
    expect(screen.getByText(/will be blocked on this phone/)).toBeTruthy();
    expect(block).not.toHaveBeenCalled();
    await act(() => fireEvent.press(screen.getByText('Report')));
    expect(block).toHaveBeenCalledWith('off1ada');
    jest.useRealTimers();
  });

  test('deleting a conversation from its long press asks first', async () => {
    jest.useFakeTimers();
    const remove = jest.fn(async () => {});
    useDirect.setState({ inbox: [row({})], remove });
    await renderInbox();
    await act(() =>
      fireEvent(screen.getByTestId('inbox-off1ada'), 'longPress'),
    );
    await act(() => fireEvent.press(screen.getByText('Delete conversation')));
    expect(remove).not.toHaveBeenCalled();
    await act(async () => {
      jest.advanceTimersByTime(400);
    });
    expect(
      screen.getByText(
        "This conversation will be deleted from this phone. You can't undo this.",
      ),
    ).toBeTruthy();
    expect(remove).not.toHaveBeenCalled();
    await act(() => fireEvent.press(screen.getByText('Delete conversation')));
    expect(remove).toHaveBeenCalledWith('off1ada');
    jest.useRealTimers();
  });

  test('phones nearby now sit in a strip; a tap starts a conversation', async () => {
    useNearby.setState({ present: ['off1zoe', 'off1me'], lostAt: {} });
    await renderInbox();
    expect(screen.getByText('Nearby now')).toBeTruthy();
    await act(() =>
      fireEvent.press(
        screen.getByRole('button', { name: 'Message Zoe, nearby' }),
      ),
    );
    expect(navigate).toHaveBeenCalledWith('Direct', { address: 'off1zoe' });
  });

  test('search finds a conversation by name or by what was said', async () => {
    useDirect.setState({
      inbox: [
        row({ id: 'off1ada', title: 'Ada', last: 'Middlemarch?' }),
        row({ id: 'off1bob', title: 'Bob', last: 'Hi' }),
      ],
    });
    await renderInbox();
    await act(() =>
      fireEvent.changeText(screen.getByLabelText('Search messages'), 'middle'),
    );
    expect(screen.getByTestId('inbox-off1ada')).toBeTruthy();
    expect(screen.queryByTestId('inbox-off1bob')).toBeNull();
  });

  test('with no conversations it says how messages work', async () => {
    await renderInbox();
    expect(screen.getByText('No messages yet')).toBeTruthy();
  });
});

describe('the hub (0.12.0)', () => {
  test('its gems are New message, Add friend and Scan a code', async () => {
    await renderInbox();
    for (const name of ['New message', 'Add friend', 'Scan a code'])
      expect(screen.getAllByRole('button', { name }).length).toBeGreaterThan(0);
    await act(() =>
      fireEvent.press(screen.getByRole('button', { name: 'Scan a code' })),
    );
    expect(navigate).toHaveBeenCalledWith('ScanCode');
  });

  test('friends who are not nearby follow the people nearby in the strip', async () => {
    useNearby.setState({ present: ['off1zoe'], lostAt: {} });
    useFriends.setState({
      friends: [
        {
          address: 'off1ada',
          profileId: 'p',
          days: 30,
          since: Date.now() - 1000,
          lapsesAt: Date.now() + 86_400_000,
          lastReviewed: Date.now(),
          state: 'active',
          card: null,
        },
      ],
    });
    await renderInbox();
    expect(screen.getByText('Nearby now and friends')).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Message Ada, friend' }),
    ).toBeTruthy();
  });

  test('someone who isn’t a friend or nearby joins the bar while they wait, and a tap opens their page', async () => {
    useCircles.setState({
      requests: [{ from: 'off1cy', name: 'Cy', circleName: 'Sunday' }],
    });
    await renderInbox();
    expect(screen.queryByText('Waiting for you')).toBeNull();
    expect(screen.queryByText('Cy invited you')).toBeNull();
    expect(screen.getByTestId('ring-request')).toBeTruthy();
    await act(() =>
      fireEvent.press(
        screen.getByRole('button', { name: 'Cy. Waiting: a request' }),
      ),
    );
    expect(navigate).toHaveBeenCalledWith('Waiting', { address: 'off1cy' });
    await act(() => useCircles.setState({ requests: [] }));
    expect(screen.queryByText('Cy')).toBeNull();
  });

  test('lending is on the friend’s ring, not in a list; people waiting come first', async () => {
    useNearby.setState({ present: ['off1zoe'], lostAt: {} });
    useDirect.setState({ inbox: [row({ unread: 1 })] });
    useLoans.setState({ loans: [offer] });
    await renderInbox();
    expect(screen.queryByText('Lending')).toBeNull();
    expect(screen.queryByText(/wants to lend you/)).toBeNull();
    expect(screen.getByTestId('ring-book-message')).toBeTruthy();
    const tree = JSON.stringify(screen.toJSON());
    expect(tree.indexOf('Ada. Waiting: a book and a message')).toBeGreaterThan(
      -1,
    );
    expect(tree.indexOf('Ada. Waiting')).toBeLessThan(
      tree.indexOf('Message Zoe, nearby'),
    );
  });

  test('only an unread message: the ring shows it and a tap opens the chat', async () => {
    useDirect.setState({ inbox: [row({ unread: 1 })] });
    await renderInbox();
    await act(() =>
      fireEvent.press(
        screen.getByRole('button', {
          name: 'Message Ada. Waiting: a message',
        }),
      ),
    );
    expect(navigate).toHaveBeenCalledWith('Direct', { address: 'off1ada' });
  });

  test('someone blocked is never in the bar', async () => {
    useDirect.setState({ inbox: [], blocked: ['off1ada'] });
    useLoans.setState({ loans: [offer] });
    await renderInbox();
    expect(screen.queryByText('Ada')).toBeNull();
  });

  test('a meetup stays under Waiting for you', async () => {
    useEvents.setState({
      byCircle: {
        c1: {
          circleId: 'c1',
          circleName: 'Sunday Readers',
          events: [
            {
              id: 'e1',
              title: 'Chapters 9 to 12',
              place: 'Café',
              startsAt: Date.now() + 86_400_000,
              endsAt: Date.now() + 90_000_000,
              hostAddress: 'off1zoe',
            },
          ],
          responses: {},
          members: [],
          myRole: 'member',
        },
      },
    } as any);
    await renderInbox();
    expect(screen.getByText('Waiting for you')).toBeTruthy();
    expect(screen.getByText('Chapters 9 to 12')).toBeTruthy();
  });

  test('nearby is a dot on the picture', async () => {
    useNearby.setState({ present: ['off1zoe'], lostAt: {} });
    await renderInbox();
    expect(screen.getByTestId('ring-quiet')).toBeTruthy();
    expect(screen.getByTestId('nearby-dot')).toBeTruthy();
  });
});

describe('Messages home (1.0.0)', () => {
  test('the page draws its own title, above the search field', async () => {
    await renderInbox();
    expect(screen.getByRole('header', { name: 'Messages' })).toBeTruthy();
    const tree = JSON.stringify(screen.toJSON());
    expect(tree.indexOf('"Messages"')).toBeLessThan(
      tree.indexOf('Search messages'),
    );
  });

  test('no Messages | People switch', async () => {
    await renderInbox();
    expect(screen.queryByText('People')).toBeNull();
  });

  test('filters: Unread shows only unread rows; Circles only circles; Direct only people', async () => {
    useDirect.setState({
      inbox: [
        row({ id: 'off1ada', title: 'Ada', unread: 1 }),
        row({ id: 'off1bob', title: 'Bob' }),
        row({ kind: 'circle', id: 'c1', title: 'Sunday Readers' }),
      ],
    });
    await renderInbox();
    const titles = () =>
      [
        ['Ada', 'off1ada'],
        ['Bob', 'off1bob'],
        ['Sunday Readers', 'c1'],
      ]
        .filter(([, id]) => screen.queryByTestId(`inbox-${id}`))
        .map(([title]) => title);
    expect(titles()).toEqual(['Ada', 'Bob', 'Sunday Readers']);
    await act(() =>
      fireEvent.press(screen.getByRole('radio', { name: 'Unread' })),
    );
    expect(titles()).toEqual(['Ada']);
    await act(() =>
      fireEvent.press(screen.getByRole('radio', { name: 'Circles' })),
    );
    expect(titles()).toEqual(['Sunday Readers']);
    await act(() =>
      fireEvent.press(screen.getByRole('radio', { name: 'Direct' })),
    );
    expect(titles()).toEqual(['Ada', 'Bob']);
  });

  test('empty filter text', async () => {
    useDirect.setState({ inbox: [row({})] });
    await renderInbox();
    await act(() =>
      fireEvent.press(screen.getByRole('radio', { name: 'Unread' })),
    );
    expect(screen.getByText('Nothing unread.')).toBeTruthy();
  });

  test('strip ends with Add friend, which opens AddFriendSheet', async () => {
    useNearby.setState({ present: ['off1zoe'], lostAt: {} });
    await renderInbox();
    const tree = JSON.stringify(screen.toJSON());
    expect(tree.indexOf('Message Zoe, nearby')).toBeLessThan(
      tree.indexOf('strip-add-friend'),
    );
    await act(() => fireEvent.press(screen.getByTestId('strip-add-friend')));
    expect(screen.getByText('Add a friend')).toBeTruthy();
  });

  test('See all opens NewMessage on nearby', async () => {
    useNearby.setState({ present: ['off1zoe'], lostAt: {} });
    await renderInbox();
    await act(() =>
      fireEvent.press(screen.getByRole('button', { name: 'See all' })),
    );
    expect(navigate).toHaveBeenCalledWith('NewMessage', { show: 'nearby' });
  });

  test('header pencil and the New message gem both open NewMessage', async () => {
    await renderInbox();
    const options = setOptionsCalls().find(o => o.headerRight);
    const pencil = options.headerRight();
    expect(pencil.props).toBeTruthy();
    pencil.props.onPress();
    expect(navigate).toHaveBeenCalledWith('NewMessage');
    navigate.mockClear();
    await act(() =>
      fireEvent.press(
        screen.getAllByRole('button', { name: 'New message' }).pop()!,
      ),
    );
    expect(navigate).toHaveBeenCalledWith('NewMessage');
  });

  test('nobody nearby still shows the strip with "Nobody nearby right now"', async () => {
    await renderInbox();
    expect(screen.getByText('Nobody nearby just now')).toBeTruthy();
    expect(screen.getByTestId('strip-add-friend')).toBeTruthy();
  });
});
