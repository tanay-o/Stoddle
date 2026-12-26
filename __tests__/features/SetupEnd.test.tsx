// SPDX-License-Identifier: AGPL-3.0-or-later
/** Setup's first book and its cameras, its end, and the invitation to take it again (1.2). */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { NO_GOALS } from '../../src/domain/goals';
import { NEW_MEMORY } from '../../src/domain/walkthroughs';
import { photographCopy } from '../../src/features/scan/openBookPhoto';
import { ClosingScreen } from '../../src/features/onboarding/ClosingScreen';
import { Ending } from '../../src/features/onboarding/Ending';
import { FirstBookScreen } from '../../src/features/onboarding/FirstBookScreen';
import { OUT_MS } from '../../src/features/onboarding/FlyingBook';
import {
  INVITE_MS,
  InvitationHost,
} from '../../src/features/onboarding/InvitationHost';
import { setBookLookup } from '../../src/data/bookLookup';
import { useAppearance } from '../../src/stores/appearance';
import { useCrashReport } from '../../src/stores/crashReport';
import { useEnding } from '../../src/stores/ending';
import { useGoalsPage } from '../../src/stores/goalsPage';
import { useIdentity } from '../../src/stores/identity';
import { useImporting } from '../../src/stores/importing';
import { useLibrary } from '../../src/stores/library';
import { useOnboardingDraft } from '../../src/stores/onboardingDraft';
import { useSetupAgain } from '../../src/stores/setupAgain';
import { useStartOver } from '../../src/stores/startOver';
import { useWalkthroughs } from '../../src/stores/walkthroughs';
import { swipeBack } from '../../test-support/swipeBack';

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);
const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate }),
  useFocusEffect: (effect: () => void) =>
    require('react').useEffect(effect, [effect]),
}));
jest.mock('../../src/features/scan/openBookPhoto', () => ({
  photographCopy: jest.fn(async () => {}),
}));
jest.mock('../../src/stores/startOver', () => ({
  ...jest.requireActual('../../src/stores/startOver'),
  circlesLeftAlone: jest.fn(async () => []),
}));
let mockRead: (draft: object) => void = () => {};
jest.mock('../../src/features/log/ScanBookScreen', () => ({
  ScanBook: ({ onDraft }: { onDraft: (draft: object) => void }) => {
    mockRead = onDraft;
    return require('react').createElement('View', { testID: 'camera' });
  },
}));

const DUNE = {
  title: 'Dune',
  author: 'Frank Herbert',
  totalPages: 896,
  isbn: '9780441172719',
};
const navigation = { navigate: mockNavigate, goBack: jest.fn() } as never;
const press = (name: string) =>
  act(async () => {
    fireEvent.press(screen.getByRole('button', { name }));
  });
const pass = (ms: number) =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });
const camera = () => screen.queryByTestId('camera');
const book3d = () => screen.queryByTestId('flying-book');

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  setBookLookup({ online: async () => true } as never);
  useAppearance.setState({ internet: 'ask' });
  useOnboardingDraft.getState().reset();
  useEnding.getState().finish();
  useImporting.setState({ now: null, open: false });
  useSetupAgain.setState({
    loaded: true,
    seen: 0,
    taking: null,
    inviting: false,
    invited: false,
    handled: jest.fn(async () => useSetupAgain.setState({ seen: 1 })),
  });
  useLibrary.setState({
    books: [],
    covers: {},
    coverOutcomes: {},
    goals: NO_GOALS,
    loaded: true,
    refresh: jest.fn(async () => {}),
    addBook: jest.fn(async () => ({ ok: true, id: 'dune' })),
    fetchDetails: jest.fn(async () => {}),
  } as never);
  useIdentity.setState({ onboardedThisLaunch: false });
  useCrashReport.setState({ report: null });
  useWalkthroughs.setState({ ...NEW_MEMORY, loaded: true, active: null });
  useGoalsPage.setState({ visible: false, loaded: true, handledFor: 2026 });
});
afterEach(() => jest.useRealTimers());

describe('the first book', () => {
  const open = () =>
    render(<FirstBookScreen navigation={navigation} route={{} as never} />);

  test('the scanner is gone before the photo camera can open, and so is the 3D book', async () => {
    await open();
    expect(camera()).toBeTruthy();
    await act(async () => mockRead(DUNE));
    expect(camera()).toBeNull();
    expect(screen.queryByTestId('setup-steps')).toBeNull();
    await press('Put it on my shelf');
    expect(screen.getByText('Make it yours.')).toBeTruthy();

    let finish: () => void = () => {};
    (photographCopy as jest.Mock).mockReturnValue(
      new Promise<void>(resolve => {
        finish = resolve;
      }),
    );
    await press('Photograph the front');
    // It flies off first; a second tap meanwhile opens nothing more.
    expect(photographCopy).not.toHaveBeenCalled();
    await press('Photograph the front');
    await pass(OUT_MS + 50);
    expect(photographCopy).toHaveBeenCalledTimes(1);
    expect(book3d()).toBeNull();
    expect(camera()).toBeNull();
    await act(async () => finish());
    expect(book3d()).toBeTruthy();
  });

  test('a camera that breaks leaves the page working', async () => {
    await open();
    await act(async () => mockRead(DUNE));
    await press('Put it on my shelf');
    (photographCopy as jest.Mock).mockRejectedValueOnce(new Error('camera'));
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    await press('Photograph the front');
    await pass(OUT_MS + 50);
    expect(screen.getByText("That photo didn't work. Try again.")).toBeTruthy();
    await press('Not now');
    await pass(OUT_MS + 50);
    expect(mockNavigate).toHaveBeenCalled();
    warn.mockRestore();
  });

  test('a book already on the shelf is used, not added twice, and a finished one stays finished', async () => {
    const move = jest.fn();
    useLibrary.setState({
      books: [{ ...DUNE, id: 'mine', status: 'finished' }],
      move,
    } as never);
    await open();
    await act(async () => mockRead(DUNE));
    await press('Put it on my shelf');
    expect(useLibrary.getState().addBook).not.toHaveBeenCalled();
    expect(move).not.toHaveBeenCalled();
    expect(screen.getByText('Make it yours.')).toBeTruthy();
  });

  test('typed in when nothing was found, or skipped', async () => {
    await open();
    await act(async () => mockRead({ isbn: DUNE.isbn, note: 'No luck.' }));
    expect(screen.getByText('Which book is it?')).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Put it on my shelf' }),
    ).toBeDisabled();
    await press('No book here');
    await pass(0);
    expect(mockNavigate).toHaveBeenCalledWith('Picks');
  });
});

describe('the end', () => {
  const saveSetup = jest.fn(async () => true);
  beforeEach(() => {
    saveSetup.mockResolvedValue(true);
    useIdentity.setState({ saveSetup, enterApp: jest.fn() } as never);
    useOnboardingDraft
      .getState()
      .patch({ name: 'Ada', handle: 'ada', genres: ['Horror', 'Poetry'] });
  });

  test('with picks: saved, then added, then the waiting page', async () => {
    const addPicks = jest.fn(async () => ({
      added: 14,
      already: 0,
      missingCovers: 14,
    }));
    const begin = jest.fn(() => {
      useImporting.setState({ open: true });
      return true;
    });
    const real = useImporting.getState().begin;
    useImporting.setState({ begin });
    useLibrary.setState({ addPicks } as never);
    useOnboardingDraft.getState().setPicks('shelf');
    await render(<ClosingScreen />);
    await pass(0);
    expect(addPicks).toHaveBeenCalledWith(['Horror', 'Poetry'], 'shelf');
    expect(saveSetup.mock.invocationCallOrder[0]).toBeLessThan(
      addPicks.mock.invocationCallOrder[0],
    );
    expect(begin).toHaveBeenCalledWith(false);
    expect(useEnding.getState().card).toBeNull();
    await act(() => useImporting.setState({ begin: real, open: false }));
  });

  test("what didn't save says so, and Try again does only what is left", async () => {
    saveSetup.mockResolvedValueOnce(false);
    await render(<ClosingScreen />);
    await pass(0);
    expect(screen.getByText("That didn't save.")).toBeTruthy();
    await press('Try again');
    await pass(0);
    expect(useEnding.getState().card).toMatchObject({ name: 'Ada' });
  });

  test('the ending enters the app behind it, then goes', async () => {
    await render(<Ending />);
    await act(async () =>
      useEnding.getState().play({
        name: 'Ada',
        handle: 'ada',
        symbol: null,
        colour: null,
      }),
    );
    expect(useIdentity.getState().enterApp).not.toHaveBeenCalled();
    await pass(400);
    expect(useIdentity.getState().enterApp).toHaveBeenCalledTimes(1);
    expect(useEnding.getState().stage).toBe('cover');
    // Its last words, then Shelf's longest wait, then the zoom.
    for (const ms of [4000, 3000, 1000]) await pass(ms);
    expect(useEnding.getState().stage).toBe('off');
    expect(screen.queryByTestId('ending')).toBeNull();
  });
});

describe('the invitation', () => {
  test('comes once, and Not now is final', async () => {
    await render(<InvitationHost wait={false} />);
    expect(screen.queryByText('Stoddle has a new start.')).toBeNull();
    await pass(INVITE_MS);
    expect(screen.getByText('Stoddle has a new start.')).toBeTruthy();
    expect(useSetupAgain.getState().seen).toBe(1);
    await press('Not now');
    await pass(60_000);
    expect(useSetupAgain.getState().inviting).toBe(false);
  });

  test('waits for the launch and a crash question', async () => {
    useCrashReport.setState({ report: 'x' });
    await render(<InvitationHost wait={false} />);
    await pass(10_000);
    await act(() => useCrashReport.setState({ report: null }));
    await pass(10_000);
    expect(useSetupAgain.getState().inviting).toBe(false);
  });

  test('Start over: nothing to erase with until a copy is saved', async () => {
    const save = jest.fn(async () => {
      useStartOver.setState({ copy: '{}' });
      return true;
    });
    useStartOver.setState({ copy: null, save });
    useSetupAgain.setState({ seen: 1, inviting: true });
    await render(<InvitationHost wait={false} />);
    await act(async () => {
      fireEvent.press(screen.getByText('Start over'));
    });
    expect(screen.queryByText('Hold to erase this phone')).toBeNull();
    await press('Save a copy first');
    expect(screen.getByText('Your copy is saved.')).toBeTruthy();
    expect(screen.getByText('Hold to erase this phone')).toBeTruthy();
    await press('Cancel');
    expect(useStartOver.getState().copy).toBeNull();
  });

  test('a swipe in from the left edge leaves Start over, as Back does', async () => {
    useSetupAgain.setState({ seen: 1, inviting: true });
    await render(<InvitationHost wait={false} />);
    await act(async () => {
      fireEvent.press(screen.getByText('Start over'));
    });
    await swipeBack('start-over');
    expect(screen.getByText('Stoddle has a new start.')).toBeTruthy();
  });
});
