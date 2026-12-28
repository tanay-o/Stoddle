// SPDX-License-Identifier: AGPL-3.0-or-later
/** Setup's question pages (1.2), and bringing books. The order is in domain/setupFlow.test.ts. */
import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import {
  fireGestureHandler,
  getByGestureTestId,
} from 'react-native-gesture-handler/jest-utils';

import { asLetters, lettersOf } from '../../src/domain/profile';
import { EMOJI_WRONG } from '../../src/features/EmojiPicker';
import { setBookLookup } from '../../src/data/bookLookup';
import { pickImportFiles } from '../../src/data/pickCsv';
import { BringBackScreen } from '../../src/features/onboarding/BringBackScreen';
import { BringScreen } from '../../src/features/onboarding/BringScreen';
import { GenresScreen } from '../../src/features/onboarding/GenresScreen';
import { InterestsScreen } from '../../src/features/onboarding/InterestsScreen';
import { InternetScreen } from '../../src/features/onboarding/InternetScreen';
import { LanguagesScreen } from '../../src/features/onboarding/LanguagesScreen';
import { LookColourScreen } from '../../src/features/onboarding/LookColourScreen';
import { LookPickScreen } from '../../src/features/onboarding/LookPickScreen';
import { LookScreen } from '../../src/features/onboarding/LookScreen';
import { NameScreen } from '../../src/features/onboarding/NameScreen';
import { NearbyScreen } from '../../src/features/onboarding/NearbyScreen';
import { PicksScreen } from '../../src/features/onboarding/PicksScreen';
import { ReadStyleScreen } from '../../src/features/onboarding/ReadStyleScreen';
import { ShareScreen } from '../../src/features/onboarding/ShareScreen';
import { ThemeScreen } from '../../src/features/onboarding/ThemeScreen';
import { WelcomeScreen } from '../../src/features/onboarding/WelcomeScreen';
import { useAppearance } from '../../src/stores/appearance';
import { planRestoreFrom, restore } from '../../src/stores/exportData';
import { useHello } from '../../src/stores/hello';
import { useIdentity } from '../../src/stores/identity';
import { useLibrary } from '../../src/stores/library';
import { useOnboardingDraft } from '../../src/stores/onboardingDraft';
import { useProfiles } from '../../src/stores/profiles';
import { useSetupAgain } from '../../src/stores/setupAgain';
import { useStartOver } from '../../src/stores/startOver';
import { NO_GOALS } from '../../src/domain/goals';

const mockNavigate = jest.fn();
const goBack = jest.fn();
const replace = jest.fn();
const navigation = { navigate: mockNavigate, goBack, replace } as never;
const route = {} as never;

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate }),
  useFocusEffect: (effect: () => void) =>
    require('react').useEffect(effect, [effect]),
}));
jest.mock('../../src/data/pickCsv', () => ({ pickImportFiles: jest.fn() }));
jest.mock('../../src/stores/exportData', () => ({
  planRestoreFrom: jest.fn(),
  restore: jest.fn(async () => {}),
}));

const draft = () => useOnboardingDraft.getState().draft;
const setVisible = jest.fn(async () => {});
const press = (name: string | RegExp) =>
  act(async () => {
    fireEvent.press(screen.getByRole('button', { name }));
  });
const tap = (text: string) =>
  act(async () => {
    fireEvent.press(screen.getByText(text));
  });

beforeEach(() => {
  jest.clearAllMocks();
  useHello.setState({ setVisible });
  useAppearance.setState({ internet: 'ask' });
  useLibrary.setState({
    books: [],
    goals: NO_GOALS,
    refresh: jest.fn(async () => {}),
  });
  useOnboardingDraft.getState().reset();
  setBookLookup({ online: async () => true } as never);
});

test('the handle follows the name until edited', async () => {
  await render(<NameScreen navigation={navigation} route={route} />);
  await act(() =>
    fireEvent.changeText(screen.getByLabelText('Your name'), 'Ana Lee'),
  );
  expect(screen.getByText('@ana_lee')).toBeTruthy();
  await press('Next');
  expect(draft()).toMatchObject({ name: 'Ana Lee', handle: 'ana_lee' });
  expect(mockNavigate).toHaveBeenCalledWith('Look');
});

test('a bad handle blocks Next', async () => {
  await render(<NameScreen navigation={navigation} route={route} />);
  await act(() =>
    fireEvent.changeText(screen.getByLabelText('Your name'), 'Ana'),
  );
  await act(() => fireEvent.press(screen.getByLabelText('Edit handle')));
  await act(() => fireEvent.changeText(screen.getByLabelText('Handle'), 'a'));
  expect(
    screen.getByText('A handle has 3 to 20 letters, numbers or _.'),
  ).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
});

test('taken again: Back leaves setup, and a profile keeps its handle with a new name', async () => {
  useSetupAgain.setState({ taking: 'keep' });
  useOnboardingDraft
    .getState()
    .start('keep', { draft: { ...draft(), name: 'Ana', handle: 'reader_1' } });
  await render(<NameScreen navigation={navigation} route={route} />);
  await act(() =>
    fireEvent.changeText(screen.getByLabelText('Your name'), 'Anna'),
  );
  expect(draft()).toMatchObject({ name: 'Anna', handle: 'reader_1' });
  await press('Back');
  expect(useSetupAgain.getState().taking).toBeNull();
  expect(goBack).not.toHaveBeenCalled();
});

describe('the picture', () => {
  const pick = (kind: 'text' | 'emoji') =>
    render(
      <LookPickScreen
        navigation={navigation}
        route={{ params: { kind } } as never}
      />,
    );
  beforeEach(() =>
    useOnboardingDraft
      .getState()
      .patch({ name: 'Mo Okafor', handle: 'mo', colour: 'oxblood' }),
  );

  test('text or emoji: each is as it was when the reader comes back to it', async () => {
    useOnboardingDraft
      .getState()
      .patch({ symbol: asLetters('M'), picture: 'symbol', colour: 'plum' });
    await render(<LookScreen navigation={navigation} route={route} />);
    expect(screen.getByRole('radio', { name: 'Text' })).toBeChecked();
    await act(() =>
      fireEvent.press(screen.getByRole('radio', { name: 'Emoji' })),
    );
    expect(lettersOf(draft().symbol)).toBeNull();
    expect(draft()).toMatchObject({ picture: 'symbol' });
    expect(draft().symbol).not.toBeNull();
    await act(async () => {
      fireGestureHandler(getByGestureTestId('look-swipe'), [
        { translationX: 0 },
        { translationX: 60 },
      ]);
    });
    expect(draft()).toMatchObject({ symbol: 'letters:M', colour: 'plum' });
    await press('Next');
    expect(mockNavigate).toHaveBeenCalledWith('LookPick', { kind: 'text' });
  });

  test('letters: three at most, and the name’s own stay initials', async () => {
    await pick('text');
    const field = screen.getByLabelText('Your letters');
    expect(field.props.value).toBe('MO');
    await act(() => fireEvent.changeText(field, 'Moss'));
    expect(draft()).toMatchObject({
      symbol: 'letters:Mos',
      picture: 'symbol',
    });
    await act(() => fireEvent.changeText(field, 'MO'));
    expect(draft()).toMatchObject({ symbol: null, picture: 'initials' });
    await act(() => fireEvent.changeText(field, ''));
    expect(draft()).toMatchObject({ symbol: null, picture: 'initials' });
    await press('Next');
    expect(mockNavigate).toHaveBeenCalledWith('LookColour');
  });

  test('emoji: a tap wears one, and another comes from the keyboard', async () => {
    useOnboardingDraft.getState().patch({ symbol: 'owl', picture: 'symbol' });
    await pick('emoji');
    await act(() => fireEvent.press(screen.getByLabelText('Moon')));
    expect(draft().symbol).toBe('moon');
    await tap('Use another emoji');
    const field = screen.getByLabelText('Your emoji');
    await act(() => fireEvent.changeText(field, '🌙k'));
    expect(screen.getByText(EMOJI_WRONG)).toBeTruthy();
    expect(draft().symbol).toBe('moon');
    await act(() => fireEvent.changeText(field, '🌙🦊'));
    expect(screen.queryByText(EMOJI_WRONG)).toBeNull();
    expect(draft().symbol).toBe('🦊');
    await press('Back');
    // Back to the row, not out, with the new one in it.
    expect(goBack).not.toHaveBeenCalled();
    expect(screen.getByRole('radio', { name: '🦊' })).toBeChecked();
    // It opens on it, after the ten, so nothing else is put on as it settles.
    expect(screen.getByTestId('looks').props.contentOffset).toEqual({
      x: 1800,
      y: 0,
    });
  });

  test('colour: a tap on one, or the handle dragged past others', async () => {
    await render(<LookColourScreen navigation={navigation} route={route} />);
    expect(screen.getByText('Peach')).toBeTruthy();
    await act(() => fireEvent.press(screen.getByLabelText('Sky')));
    expect(screen.getByText('Sky')).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Sky' })).toBeChecked();
    const middle = 167;
    await act(async () => {
      fireGestureHandler(getByGestureTestId('colour-drag'), [
        { x: middle + 138, y: middle },
        { x: middle + 98, y: middle + 98 },
        { x: middle + 10, y: middle + 138 },
      ]);
    });
    expect(screen.getByText('Lilac')).toBeTruthy();
    await press('Next');
    expect(mockNavigate).toHaveBeenCalledWith('Theme');
  });
});

test('genres: two are needed (2026-12-16), with no way past', async () => {
  await render(<GenresScreen navigation={navigation} route={route} />);
  expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
  await act(() => fireEvent.press(screen.getByLabelText('Fantasy')));
  expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
  await act(() => fireEvent.press(screen.getByLabelText('Horror')));
  await press('Next');
  expect(draft().genres).toEqual(['Fantasy', 'Horror']);
  expect(mockNavigate).toHaveBeenCalledWith('ReadStyle');
});

test('theme: the page wears it at once', async () => {
  const chooseTheme = jest.fn(async () => {});
  const choose = jest.fn(async () => {});
  useAppearance.setState({ theme: 'oldBook', chooseTheme, choose });
  await render(<ThemeScreen navigation={navigation} route={route} />);
  expect(screen.getByRole('radio', { name: 'Old book' })).toBeChecked();
  await tap('Sage');
  expect(chooseTheme).toHaveBeenCalledWith('sage');
  await tap('Dark');
  expect(choose).toHaveBeenCalledWith('dark');
  await press('Next');
  expect(mockNavigate).toHaveBeenCalledWith('Genres');
});

test('how you read: formats and one pace, or neither', async () => {
  await render(<ReadStyleScreen navigation={navigation} route={route} />);
  await tap('Print');
  await tap('Audio');
  await tap('About one a month');
  await tap('Several a month');
  expect(draft()).toMatchObject({ formats: ['print', 'audio'], pace: 'many' });
  await tap('Several a month');
  expect(draft().pace).toBeNull();
  await tap('Skip this one');
  expect(mockNavigate).toHaveBeenCalledWith('Languages');
});

test('languages: the phone’s own starts chosen, and more wait behind a tap', async () => {
  await render(<LanguagesScreen navigation={navigation} route={route} />);
  expect(draft().languages).toEqual(['English']);
  expect(screen.queryByText('Deutsch')).toBeNull();
  await tap('More languages');
  await tap('Deutsch');
  expect(draft().languages).toEqual(['English', 'Deutsch']);
  await press('Next');
  expect(mockNavigate).toHaveBeenCalledWith('Interests');
});

test('interests, then what others see of every answer given', async () => {
  const view = await render(
    <InterestsScreen navigation={navigation} route={route} />,
  );
  for (const item of ['Hiking', 'Coffee', 'Film', 'Art']) await tap(item);
  await press('Next');
  expect(mockNavigate).toHaveBeenCalledWith('Internet');
  await act(() =>
    useOnboardingDraft
      .getState()
      .patch({ name: 'Ana', handle: 'ana', formats: ['print', 'audio'] }),
  );
  await view.rerender(<ShareScreen navigation={navigation} route={route} />);
  expect(screen.getByText('Print, audio')).toBeTruthy();
  // Not answered, so not listed.
  expect(screen.queryByText('Pace')).toBeNull();
  await act(async () => {
    fireEvent(
      screen.getByLabelText('Hiking, coffee, film and 1 more'),
      'valueChange',
      false,
    );
  });
  expect(draft().shares).toMatchObject({ interests: false, formats: true });
  await press('Next');
  expect(mockNavigate).toHaveBeenCalledWith('FirstBook');
});

test('nothing is looked up before the internet page is answered', async () => {
  await render(<InternetScreen navigation={navigation} route={route} />);
  expect(useOnboardingDraft.getState().internetAnswered).toBe(false);
  await press('Next');
  expect(useOnboardingDraft.getState().internetAnswered).toBe(true);
  expect(mockNavigate).toHaveBeenCalledWith('Nearby');
});

test.each([true, false])('nearby is saved as it stands: %s', async on => {
  const startMesh = jest.fn(async () => true);
  useIdentity.setState({ startMesh, meshStatus: 'idle' } as never);
  await render(<NearbyScreen navigation={navigation} route={route} />);
  const shows = screen.getByLabelText('Show my name to people nearby');
  if (!on) await act(() => fireEvent(shows, 'valueChange', false));
  await press('Next');
  expect(setVisible).toHaveBeenCalledWith(on);
  expect(startMesh).toHaveBeenCalled();
  expect(mockNavigate).toHaveBeenCalledWith('Share');
});

test('a phone that is set up is never switched on for nearby', async () => {
  useHello.setState({ visible: false });
  useOnboardingDraft.getState().start('keep');
  useIdentity.setState({ meshStatus: 'running' } as never);
  await render(<NearbyScreen navigation={navigation} route={route} />);
  await press('Next');
  expect(setVisible).toHaveBeenCalledWith(false);
});

test.each([
  ['bluetooth_denied', 'Stoddle has no Bluetooth yet'],
  ['failed', "Stoddle can't look for phones yet"],
] as const)(
  "sync that can't start (%s) says so once, then goes on",
  async (status, title) => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const startMesh = jest.fn(async () => {
      useIdentity.setState({ meshStatus: status } as never);
      return false;
    });
    useIdentity.setState({ startMesh, meshStatus: 'idle' } as never);
    await render(<NearbyScreen navigation={navigation} route={route} />);
    await press('Next');
    expect(mockNavigate).not.toHaveBeenCalled();
    expect(alert.mock.calls[0][0]).toBe(title);
    await act(async () => alert.mock.calls[0][2]![0].onPress!());
    expect(mockNavigate).toHaveBeenCalledWith('Share');
    alert.mockRestore();
  },
);

test('picks: how many, where they go, or not now', async () => {
  useOnboardingDraft.getState().patch({ genres: ['Fantasy', 'Horror'] });
  await render(<PicksScreen navigation={navigation} route={route} />);
  expect(screen.getByText('Your Stoddle picks')).toBeTruthy();
  expect(
    screen.getByText(/from Fantasy and Horror, which you like\./),
  ).toBeTruthy();
  expect(screen.getByText('14')).toBeTruthy();
  await tap('Across your shelves');
  await press('Add them');
  expect(useOnboardingDraft.getState().picks).toBe('spread');
  expect(mockNavigate).toHaveBeenCalledWith('Closing');
  await press('Not now');
  expect(useOnboardingDraft.getState().picks).toBeNull();
});

describe('bringing books', () => {
  test('from Welcome', async () => {
    await render(<WelcomeScreen navigation={navigation} route={route} />);
    await tap('Bring my books');
    expect(mockNavigate).toHaveBeenCalledWith('Bring');
  });

  test('a file: what is in it, then in, then the questions', async () => {
    const importBooks = jest.fn(async () => ({}));
    useLibrary.setState({ importBooks } as never);
    (pickImportFiles as jest.Mock).mockResolvedValue([
      { name: 'list.csv', text: 'Title,Author\nEmma,Jane Austen\n' },
    ]);
    await render(<BringScreen navigation={navigation} route={route} />);
    await press('Choose files');
    expect(screen.getByText('1 book found.')).toBeTruthy();
    expect(importBooks).not.toHaveBeenCalled();
    await press('Bring them in');
    expect(importBooks).toHaveBeenCalledTimes(1);
    expect(useOnboardingDraft.getState().broughtBooks).toBe(true);
    expect(mockNavigate).toHaveBeenCalledWith('Name');
  });

  test('a file with no books says so and stays', async () => {
    (pickImportFiles as jest.Mock).mockResolvedValue([
      { name: 'a.csv', text: 'Title,Author\n' },
    ]);
    await render(<BringScreen navigation={navigation} route={route} />);
    await press('Choose files');
    expect(screen.getByText('There are no books in that file.')).toBeTruthy();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  test('the copy from Start over: back in one tap, asking only what it lacks', async () => {
    const plan = {
      counts: { newBooks: 3, sessions: 2, quotes: 0, words: 0 },
    };
    (planRestoreFrom as jest.Mock).mockResolvedValue({ ok: true, plan });
    useStartOver.setState({ copy: '{}' });
    const profile = { name: 'Ada', handle: 'ada', genres: ['Fantasy'] };
    useProfiles.setState({ active: () => profile } as never);
    useLibrary.setState({ goals: { ...NO_GOALS, books: 12 } });
    await render(<BringBackScreen navigation={navigation} route={route} />);
    expect(screen.getByText('Sessions')).toBeTruthy();
    expect(screen.queryByText('Quotes')).toBeNull();
    await press('Bring it back');
    expect(restore).toHaveBeenCalledWith(plan);
    expect(useStartOver.getState().copy).toBeNull();
    expect(useOnboardingDraft.getState()).toMatchObject({
      way: 'restored',
      broughtBooks: true,
    });
    // The profile is back, so it isn't asked for.
    expect(mockNavigate).toHaveBeenCalledWith('Theme');
  });
});
