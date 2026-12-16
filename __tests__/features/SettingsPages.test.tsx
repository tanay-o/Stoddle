// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import type { ComponentType } from 'react';
import { Alert, AppState, Linking, Platform } from 'react-native';
import type { AlertButton } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { SOURCE_URL } from '../../src/config';
import { DEFAULT_NOTIFICATIONS } from '../../src/domain/notificationPrefs';
import { AboutAppScreen } from '../../src/features/me/AboutAppScreen';
import { BlockedScreen } from '../../src/features/me/BlockedScreen';
import { CoversScreen } from '../../src/features/me/CoversScreen';
import { FeedbackScreen } from '../../src/features/me/FeedbackScreen';
import { GeneralScreen } from '../../src/features/me/GeneralScreen';
import { NotificationSettingsScreen } from '../../src/features/me/NotificationSettingsScreen';
import { OpeningTabScreen } from '../../src/features/me/OpeningTabScreen';
import { PermissionsScreen } from '../../src/features/me/PermissionsScreen';
import { ProfileSettingsScreen } from '../../src/features/me/ProfileSettingsScreen';
import { ReadingSettingsScreen } from '../../src/features/me/ReadingSettingsScreen';
import { ResetScreen } from '../../src/features/me/ResetScreen';
import { StorageScreen } from '../../src/features/me/StorageScreen';
import { useAppearance } from '../../src/stores/appearance';
import { useDirect } from '../../src/stores/direct';
import { useGems } from '../../src/stores/gems';
import { useIdentity } from '../../src/stores/identity';
import { useLibrary } from '../../src/stores/library';
import { useNotificationPrefs } from '../../src/stores/notificationPrefs';
import { useNotifyPermission } from '../../src/stores/notifyPermission';
import { configureServices } from '../../src/stores/services';
import { FakeNotifier } from '../../src/notify/FakeNotifier';
import { usePeople } from '../../src/stores/people';
import { useSyncHealth } from '../../src/stores/syncHealth';
import { resetSettings } from '../../src/stores/resetSettings';
import { useStorage } from '../../src/stores/storage';

jest.mock('../../src/stores/resetSettings', () => ({
  resetSettings: jest.fn(async () => {}),
}));
jest.mock('../../src/features/me/MyCodeSheet', () => ({
  MyCodeSheet: () => null,
}));
jest.mock('react-native-permissions', () => ({
  PERMISSIONS: { ANDROID: {}, IOS: {} },
  RESULTS: {},
}));
jest.mock('react-native-device-info', () => ({
  getVersion: () => '9.8.7',
  getBuildNumber: () => '65',
}));
jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);

const navigate = jest.fn();
beforeEach(() => jest.clearAllMocks());

async function show(Page: ComponentType<any>) {
  await render(<Page navigation={{ navigate }} route={{}} />);
  await act(() => new Promise<void>(done => setTimeout(done, 0)));
}
const press = (text: string) =>
  act(() => fireEvent.press(screen.getByText(text)));
async function opens(title: string, route: string) {
  await press(title);
  expect(navigate).toHaveBeenLastCalledWith(route);
}

test('Profile holds your picture, name, About, profiles, what others see and Bloom', async () => {
  await show(ProfileSettingsScreen);
  await opens('Picture', 'Picture');
  await opens('Name', 'Name');
  await opens('About', 'About');
  await opens('Profiles', 'Profiles');
  await opens('What others see', 'Share');
  await opens('Bloom', 'Bloom');
  expect(screen.getByText('My code')).toBeTruthy();
});

describe('Notifications', () => {
  const notifier = new FakeNotifier();
  const set = jest.fn(async () => {});
  const setReminderTime = jest.fn(async () => {});

  beforeEach(() => {
    notifier.state = 'allowed';
    notifier.asked = 0;
    configureServices({ mesh: {} as never, db: {} as never, notifier });
    useNotifyPermission.setState({ state: null });
    useNotificationPrefs.setState({
      choices: DEFAULT_NOTIFICATIONS,
      set,
      setReminderTime,
    });
  });
  afterEach(() => jest.restoreAllMocks());

  const flip = (title: string, on: boolean) =>
    act(async () => {
      fireEvent(screen.getByLabelText(title), 'valueChange', on);
      await new Promise<void>(done => setTimeout(done, 0));
    });

  test('has every switch, says when alerts arrive, and saves a change', async () => {
    await show(NotificationSettingsScreen);
    for (const title of [
      'Messages',
      'Circle chats',
      'Meetups',
      'Friend requests and invites',
      'Show previews',
      'Reading reminder',
      'Listen for messages in the background',
    ])
      expect(screen.getByLabelText(title)).toBeTruthy();
    expect(screen.queryByText(/doesn't send notifications yet/)).toBeNull();
    expect(
      screen.getByText(
        'Message alerts arrive while Stoddle is open or listening in the background near your circles. Swiping the app away stops them. Reminders always arrive. Off also pauses circle sync while the app is closed.',
      ),
    ).toBeTruthy();
    await flip('Circle chats', false);
    expect(set).toHaveBeenCalledWith('circleChats', false);
  });

  test('Time shows only with the reading reminder on', async () => {
    await show(NotificationSettingsScreen);
    expect(screen.queryByText('Time')).toBeNull();
    await act(() =>
      useNotificationPrefs.setState({
        choices: { ...DEFAULT_NOTIFICATIONS, readingReminder: true },
      }),
    );
    expect(screen.getByText('Time')).toBeTruthy();
  });

  test('turning a switch on asks permission; turning one off does not', async () => {
    notifier.state = 'notAsked';
    await show(NotificationSettingsScreen);
    await flip('Messages', false);
    expect(notifier.asked).toBe(0);
    await flip('Reading reminder', true);
    expect(notifier.asked).toBe(1);
  });

  test('a refusal shows once at the top, with the way to the phone Settings', async () => {
    const openSettings = jest
      .spyOn(Linking, 'openSettings')
      .mockResolvedValue(undefined);
    notifier.state = 'denied';
    await show(NotificationSettingsScreen);
    expect(screen.getByText('Notifications are off for Stoddle')).toBeTruthy();
    await press('Open Settings');
    expect(openSettings).toHaveBeenCalled();
  });

  test('allowed shows no such row', async () => {
    await show(NotificationSettingsScreen);
    expect(screen.queryByText('Open Settings')).toBeNull();
  });

  test.each([
    ['android', true],
    ['ios', false],
  ])('on %s, Allow background activity shows: %s', async (os, shown) => {
    jest.replaceProperty(Platform, 'OS', os as typeof Platform.OS);
    await show(NotificationSettingsScreen);
    expect(screen.queryByText('Allow background activity') !== null).toBe(
      shown,
    );
  });
});

test('Haptics & Celebrations has the two switches', async () => {
  const setHaptics = jest.fn(async () => {});
  const setCelebrations = jest.fn(async () => {});
  useAppearance.setState({
    haptics: true,
    celebrations: true,
    setHaptics,
    setCelebrations,
  });
  await show(FeedbackScreen);
  await act(() =>
    fireEvent(screen.getByLabelText('Haptics'), 'valueChange', false),
  );
  expect(setHaptics).toHaveBeenCalledWith(false);
  await act(() =>
    fireEvent(screen.getByLabelText('Celebrations'), 'valueChange', false),
  );
  expect(setCelebrations).toHaveBeenCalledWith(false);
});

test('General lists About, Storage, the opening tab and Reset', async () => {
  useAppearance.setState({ openingTab: 'Messages' });
  await show(GeneralScreen);
  expect(screen.getByText('Messages')).toBeTruthy();
  await opens('About', 'AboutApp');
  await opens('Storage', 'Storage');
  await opens('Opening tab', 'OpeningTab');
  await opens('Reset', 'Reset');
});

test('Opening tab offers the tabs on your dial and saves a pick', async () => {
  const setOpeningTab = jest.fn(async () => {});
  useAppearance.setState({ openingTab: 'Log', setOpeningTab });
  useGems.setState({
    earned: ['log', 'circles', 'people', 'me'],
    prefs: { order: [], hidden: ['circles'] },
  });
  await show(OpeningTabScreen);
  expect(screen.getByRole('radio', { name: 'Shelf' })).toBeSelected();
  expect(screen.queryByRole('radio', { name: 'Circles' })).toBeNull();
  expect(screen.queryByRole('radio', { name: 'Events' })).toBeNull();
  await act(() =>
    fireEvent.press(screen.getByRole('radio', { name: 'Messages' })),
  );
  expect(setOpeningTab).toHaveBeenCalledWith('Messages');
});

test('About shows the version, what leaves the phone and the licence', async () => {
  await show(AboutAppScreen);
  expect(screen.getByText('9.8.7 (65)')).toBeTruthy();
  expect(screen.getByText('Built with Offline Protocol')).toBeTruthy();
  expect(screen.getByText('Offline Book Club & Reading Log')).toBeTruthy();
  expect(
    screen.getByText(
      'Stoddle is free software. The name "Stoddle" and the logo are reserved trademarks.',
    ),
  ).toBeTruthy();
  expect(screen.getByText('What leaves your phone')).toBeTruthy();
  expect(
    screen.getByText(/Open Library, only if you allow lookups/),
  ).toBeTruthy();
  expect(screen.getByText('AGPL-3.0-or-later')).toBeTruthy();
  expect(screen.getByText(/Caspar David Friedrich/)).toBeTruthy();
});

test('About shows a Source code row that opens SOURCE_URL only on a tap', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await show(AboutAppScreen);
  expect(screen.getByText('GitHub')).toBeTruthy();
  expect(open).not.toHaveBeenCalled();
  await press('Source code');
  expect(open).toHaveBeenCalledTimes(1);
  expect(open).toHaveBeenCalledWith(SOURCE_URL);
  expect(SOURCE_URL).toBe('https://github.com/tanay-o/Stoddle');
  open.mockRestore();
});

test('Storage shows the size and what is kept', async () => {
  useStorage.setState({
    summary: {
      bytes: 3 * 1024 * 1024,
      books: 12,
      sessions: 40,
      words: 6,
      covers: 9,
      messages: 120,
      circles: 4,
      people: 7,
    },
    refresh: jest.fn(async () => {}),
  });
  await show(StorageScreen);
  expect(screen.getByText('3.0 MB')).toBeTruthy();
  expect(screen.getByText('Books')).toBeTruthy();
  expect(screen.getByText('12')).toBeTruthy();
  expect(screen.getByText('120')).toBeTruthy();
});

test('Reading holds the goal, in place, with import and export', async () => {
  useLibrary.setState({ goal: 24 });
  await show(ReadingSettingsScreen);
  expect(screen.getByText('24 books')).toBeTruthy();
  await opens('Import a library', 'Import');
  await opens('Export your data', 'Export');
  await opens('Covers', 'Covers');
  await press('Yearly goal');
  expect(screen.getByText(/^Your goal for \d{4}$/)).toBeTruthy();
});

test('with no goal, Reading says None', async () => {
  useLibrary.setState({ goal: null });
  await show(ReadingSettingsScreen);
  expect(screen.getByText('None')).toBeTruthy();
});

test('Reset asks before resetting settings', async () => {
  await show(ResetScreen);
  await press('Reset settings');
  expect(resetSettings).not.toHaveBeenCalled();
  expect(
    screen.getByText(/Your books, circles, messages and profiles stay/),
  ).toBeTruthy();
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: 'Reset Settings' })),
  );
  expect(resetSettings).toHaveBeenCalled();
});

test('Reset asks before resetting this phone', async () => {
  const reset = jest.fn(async () => {});
  useIdentity.setState({ reset } as never);
  await show(ResetScreen);
  await press('Reset this phone');
  expect(reset).not.toHaveBeenCalled();
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: 'Reset Phone' })),
  );
  expect(reset).toHaveBeenCalled();
});

test('Blocked people names each one and unblocks', async () => {
  const unblock = jest.fn(async () => {});
  useDirect.setState({
    blocked: ['off1mallory', 'off1abcdefghijklmnop'],
    unblock,
    refresh: jest.fn(async () => {}),
  });
  usePeople.setState({
    people: [
      { address: 'off1mallory', name: 'Mallory', nearbyName: null },
    ] as never,
  });
  await show(BlockedScreen);
  expect(screen.getByText('Mallory')).toBeTruthy();
  expect(screen.getByText('off1abcd…mnop')).toBeTruthy();
  await act(() => fireEvent.press(screen.getByLabelText('Unblock Mallory')));
  expect(unblock).toHaveBeenCalledWith('off1mallory');
});

test('with no one blocked it says so', async () => {
  useDirect.setState({ blocked: [], refresh: jest.fn(async () => {}) });
  await show(BlockedScreen);
  expect(screen.getByText('No one is blocked.')).toBeTruthy();
});

describe('Permissions & Sync', () => {
  const realSync = useSyncHealth.getState();
  let refresh: jest.Mock;
  let allow: jest.Mock;
  let restart: jest.Mock;
  beforeEach(() => {
    refresh = jest.fn(async () => {});
    allow = jest.fn(async () => 'allowed');
    restart = jest.fn(async () => true);
    useSyncHealth.setState({
      ...realSync,
      access: 'allowed',
      nearbyWifi: 'unavailable',
      camera: 'blocked',
      bluetoothOn: true,
      connection: 'wifi',
      refresh,
      allow,
      restart,
    });
    useIdentity.setState({ meshStatus: 'running' });
  });
  afterEach(() => act(() => useSyncHealth.setState(realSync, true)));

  test('shows sync, each access and the connection, and rechecks on return', async () => {
    const listen = jest.spyOn(AppState, 'addEventListener');
    await show(PermissionsScreen);
    expect(screen.getByText('Running')).toBeTruthy();
    expect(screen.getAllByText('Allowed').length).toBeGreaterThan(0);
    expect(screen.getByText('Off in Settings')).toBeTruthy();
    expect(screen.getByText('Wi-Fi')).toBeTruthy();
    expect(
      screen.getByText(
        'Sync is working. Phones with Stoddle nearby find each other by themselves.',
      ),
    ).toBeTruthy();
    expect(refresh).toHaveBeenCalledTimes(1);
    const onChange = listen.mock.calls.at(-1)![1] as (state: string) => void;
    await act(async () => onChange('active'));
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  test('access the phone can still ask for shows its prompt', async () => {
    useSyncHealth.setState({ access: 'askable' });
    await show(PermissionsScreen);
    await press('Not allowed');
    expect(allow).toHaveBeenCalledWith('bluetooth');
  });

  test('access that is off offers the phone Settings', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const open = jest
      .spyOn(Linking, 'openSettings')
      .mockImplementation(async () => {});
    await show(PermissionsScreen);
    await press('Off in Settings');
    expect(alert.mock.calls[0][0]).toBe('Camera Access Is Off');
    const buttons = alert.mock.calls[0][2]!;
    await act(async () =>
      (buttons as AlertButton[]).find(b => b.text === 'Open Settings')!
        .onPress!(),
    );
    expect(open).toHaveBeenCalled();
  });

  test('a problem replaces the footer with what to do', async () => {
    useSyncHealth.setState({ bluetoothOn: false });
    await show(PermissionsScreen);
    expect(screen.getByText('Off')).toBeTruthy();
    expect(screen.getByText(/Turn on Bluetooth/)).toBeTruthy();
  });

  test('Restart Sync restarts and says how it went', async () => {
    await show(PermissionsScreen);
    await press('Restart Sync');
    expect(restart).toHaveBeenCalled();
    expect(await screen.findByText('Sync restarted.')).toBeTruthy();
  });

  test('Internet lookups opens Privacy; the last row opens phone Settings', async () => {
    const open = jest
      .spyOn(Linking, 'openSettings')
      .mockImplementation(async () => {});
    await show(PermissionsScreen);
    await opens('Internet lookups', 'Privacy');
    await press('Open phone Settings');
    expect(open).toHaveBeenCalled();
  });
});

test('Reading offers Remove Stoddle picks only while a pick is left, and asks first', async () => {
  const removePicks = jest.fn(async () => 2);
  const pick = { id: 'p', pick: true } as never;
  const own = { id: 'own' } as never;
  useLibrary.setState({ books: [own], removePicks });
  await show(ReadingSettingsScreen);
  expect(screen.queryByText('Remove Stoddle picks')).toBeNull();

  useLibrary.setState({ books: [pick, { id: 'q', pick: true } as never, own] });
  await show(ReadingSettingsScreen);
  await press('Remove Stoddle picks');
  expect(
    screen.getByText(/2 picks you haven't touched will be removed/),
  ).toBeTruthy();
  expect(removePicks).not.toHaveBeenCalled();
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: 'Remove Picks' })),
  );
  expect(removePicks).toHaveBeenCalled();
  useLibrary.setState({ books: [] });
});

describe('Covers (2026-12-05; every binding counts and says why, 2026-12-15)', () => {
  const books = [
    { id: 'a', title: 'Alpha', author: 'A', isbn: '9780000000002' },
    { id: 'b', title: 'Beta', author: 'B', isbn: '9780000000002' },
    { id: 'c', title: 'Gamma', author: 'C', isbn: '9780000000002' },
    { id: 'p', title: 'Pick', author: 'P', pick: true },
  ];
  const retryMissingCovers = jest.fn(async () => ({
    kind: 'done' as const,
    fetched: 1,
    missing: 1,
    left: 2,
  }));
  const bringBackCovers = jest.fn(async () => ({
    kind: 'done' as const,
    fetched: 2,
    missing: 0,
    left: 0,
  }));
  beforeEach(() => {
    useAppearance.setState({ internet: 'always' });
    useLibrary.setState({
      books: books as never,
      covers: { a: 'data:image/jpeg;base64,A' },
      coversTakenOff: 0,
      coversTakenOffIds: [],
      coverOutcomes: {},
      retryMissingCovers,
      bringBackCovers,
    });
  });
  afterEach(() =>
    useLibrary.setState({
      books: [],
      covers: {},
      coversTakenOff: 0,
      coversTakenOffIds: [],
      coverOutcomes: {},
    }),
  );

  test('Reading shows how many of your books have a cover, picks counted', async () => {
    await show(ReadingSettingsScreen);
    expect(screen.getByText('1 of 4')).toBeTruthy();
  });

  test('counts every book, picks too, and lists each binding with why', async () => {
    useLibrary.setState({
      coverOutcomes: { b: 'notFound', p: 'unreachable' },
      coversTakenOff: 1,
      coversTakenOffIds: ['c'],
    });
    await show(CoversScreen);
    // With a cover 1, still a binding 3 (the pick too), and 1 cover taken off.
    expect(screen.getAllByText('1')).toHaveLength(2);
    expect(screen.getByText('3')).toBeTruthy();
    expect(
      screen.getByText('Open Library has no cover for its ISBN yet. Stoddle looks again tomorrow.'),
    ).toBeTruthy();
    expect(screen.getByText('You took its cover off.')).toBeTruthy();
    expect(
      screen.getByText(
        "Open Library couldn't be reached. Stoddle keeps trying.",
      ),
    ).toBeTruthy();
    expect(screen.getByText('Pick')).toBeTruthy();
    expect(screen.queryByText('Alpha')).toBeNull();
  });

  test('a book not looked up yet is waiting; with Never it says so', async () => {
    await show(CoversScreen);
    expect(screen.getAllByText('Waiting to be looked up.')).toHaveLength(3);
    useAppearance.setState({ internet: 'never' });
    await show(CoversScreen);
    expect(
      screen.getAllByText('Internet lookups is set to Never.').length,
    ).toBeGreaterThan(0);
  });

  test('Find missing covers looks now and never says done while a binding is left', async () => {
    await show(CoversScreen);
    await press('Find missing covers');
    await act(() => new Promise<void>(done => setTimeout(done, 0)));
    expect(retryMissingCovers).toHaveBeenCalled();
    expect(
      screen.getByText(
        '1 cover found. 2 books are still a binding: see why below.',
      ),
    ).toBeTruthy();
  });

  test('with Never, Find missing covers is off and says why', async () => {
    useAppearance.setState({ internet: 'never' });
    await show(CoversScreen);
    await press('Find missing covers');
    expect(retryMissingCovers).not.toHaveBeenCalled();
    expect(
      screen.getByText(/Change it in Privacy to look covers up/),
    ).toBeTruthy();
  });

  test('Bring back removed covers shows only with one taken off, and asks first', async () => {
    useLibrary.setState({ coversTakenOff: 2, coversTakenOffIds: ['b', 'c'] });
    await show(CoversScreen);
    await press('Bring back removed covers');
    expect(bringBackCovers).not.toHaveBeenCalled();
    expect(
      screen.getByText(/2 covers you took off will be looked up/),
    ).toBeTruthy();
    await act(() =>
      fireEvent.press(screen.getByRole('button', { name: 'Bring Back' })),
    );
    await act(() => new Promise<void>(done => setTimeout(done, 0)));
    expect(bringBackCovers).toHaveBeenCalled();
    expect(
      screen.getByText('2 covers found. Every book has a cover.'),
    ).toBeTruthy();
  });
});
