// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { DoneScreen } from '../../src/features/onboarding/DoneScreen';
import { GenresScreen } from '../../src/features/onboarding/GenresScreen';
import { InternetScreen } from '../../src/features/onboarding/InternetScreen';
import { InterestsScreen } from '../../src/features/onboarding/InterestsScreen';
import { LookScreen } from '../../src/features/onboarding/LookScreen';
import { NameScreen } from '../../src/features/onboarding/NameScreen';
import { PermissionsScreen } from '../../src/features/onboarding/PermissionsScreen';
import { PicksScreen } from '../../src/features/onboarding/PicksScreen';
import { ReadStyleScreen } from '../../src/features/onboarding/ReadStyleScreen';
import { ShareScreen } from '../../src/features/onboarding/ShareScreen';
import { ThemeScreen } from '../../src/features/onboarding/ThemeScreen';
import { WelcomeScreen } from '../../src/features/onboarding/WelcomeScreen';
import { useAppearance } from '../../src/stores/appearance';
import { useHello } from '../../src/stores/hello';
import { useIdentity } from '../../src/stores/identity';
import { useImporting } from '../../src/stores/importing';
import { useLibrary } from '../../src/stores/library';
import { useOnboardingDraft } from '../../src/stores/onboardingDraft';

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);

const navigate = jest.fn();
const goBack = jest.fn();
const navigation = { navigate, goBack } as never;
const route = {} as never;
const draft = () => useOnboardingDraft.getState().draft;

const setVisible = jest.fn(async () => {});

beforeEach(() => {
  jest.clearAllMocks();
  useHello.setState({ setVisible });
  useAppearance.setState({ internet: 'ask' });
  useOnboardingDraft.getState().reset();
});

test('the handle follows the name until edited', async () => {
  await render(<NameScreen navigation={navigation} route={route} />);
  await act(() =>
    fireEvent.changeText(screen.getByLabelText('Your name'), 'Ana Lee'),
  );
  expect(screen.getByText('@ana_lee')).toBeTruthy();
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: 'Continue' })),
  );
  expect(draft()).toMatchObject({ name: 'Ana Lee', handle: 'ana_lee' });
  expect(navigate).toHaveBeenCalledWith('Look');
});

test('a bad handle blocks Continue', async () => {
  await render(<NameScreen navigation={navigation} route={route} />);
  await act(() =>
    fireEvent.changeText(screen.getByLabelText('Your name'), 'Ana'),
  );
  await act(() => fireEvent.press(screen.getByLabelText('Edit handle')));
  await act(() => fireEvent.changeText(screen.getByLabelText('Handle'), 'a'));
  expect(
    screen.getByText('A handle has 3 to 20 letters, numbers or _.'),
  ).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled();
});

test('genres: two are needed (2026-12-16), with no Skip', async () => {
  await render(<GenresScreen navigation={navigation} route={route} />);
  expect(screen.queryByRole('button', { name: 'Skip' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled();
  await act(() => fireEvent.press(screen.getByLabelText('Fantasy')));
  expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled();
  await act(() => fireEvent.press(screen.getByLabelText('Horror')));
  expect(draft().genres).toEqual(['Fantasy', 'Horror']);
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: 'Continue' })),
  );
  expect(navigate).toHaveBeenCalledWith('ReadStyle');
});

test('read style: formats and pace', async () => {
  await render(<ReadStyleScreen navigation={navigation} route={route} />);
  await act(() => fireEvent.press(screen.getByLabelText('Audio')));
  await act(() => fireEvent.press(screen.getByLabelText('About one a month')));
  expect(draft()).toMatchObject({ formats: ['audio'], pace: 'monthly' });
});

test('interests go straight to Share: onboarding never asks for favourite books', async () => {
  useAppearance.setState({ internet: 'ask' } as never);
  await render(<InterestsScreen navigation={navigation} route={route} />);
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: 'Continue' })),
  );
  expect(navigate).toHaveBeenLastCalledWith('Goals');
  expect(navigate).not.toHaveBeenCalledWith('Favourites');

  useAppearance.setState({ internet: 'never' } as never);
  await render(<InterestsScreen navigation={navigation} route={route} />);
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: 'Skip' })),
  );
  expect(navigate).toHaveBeenLastCalledWith('Goals');
});

test('turning a field off on Share hides it on the card', async () => {
  useOnboardingDraft
    .getState()
    .patch({ name: 'Ana', handle: 'ana', genres: ['Fantasy'] });
  await render(<ShareScreen navigation={navigation} route={route} />);
  expect(screen.getByText('Fantasy')).toBeTruthy();
  await act(() =>
    fireEvent(screen.getByLabelText('What you read'), 'valueChange', false),
  );
  expect(screen.queryByText('Fantasy')).toBeNull();
  expect(draft().shares.genres).toBe(false);
});

test('the internet question keeps Ask unless another is picked, and saves the pick at once', async () => {
  const setInternet = jest.fn(async internet => {
    useAppearance.setState({ internet });
  });
  useAppearance.setState({ internet: 'ask', setInternet });
  await render(<InternetScreen navigation={navigation} route={route} />);
  const choice = (name: string) => screen.getByRole('radio', { name });
  expect(choice('Ask me each time')).toBeSelected();
  await act(() => fireEvent.press(choice('Never')));
  expect(setInternet).toHaveBeenCalledWith('never');
  expect(choice('Never')).toBeSelected();
  expect(choice('Ask me each time')).not.toBeSelected();
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: 'Continue' })),
  );
  expect(navigate).toHaveBeenLastCalledWith('Permissions');
});

test.each([true, false])(
  'a new reader’s name shows nearby unless they switch it off (%s)',
  async shown => {
    const order: string[] = [];
    setVisible.mockImplementationOnce(async () => {
      order.push('visible');
    });
    const startMesh = jest.fn(async () => {
      order.push('mesh');
      return true;
    });
    useIdentity.setState({ startMesh, meshStatus: 'idle' } as never);
    useOnboardingDraft.getState().patch({ name: 'Tara', handle: 'tara' });
    await render(<PermissionsScreen navigation={navigation} route={route} />);
    expect(screen.getByText('Tara')).toBeTruthy();
    const nearby = screen.getByLabelText('Show my name to people nearby');
    expect(nearby.props.value).toBe(true);
    if (!shown) await act(() => fireEvent(nearby, 'valueChange', false));
    await act(() =>
      fireEvent.press(screen.getByRole('button', { name: 'Continue' })),
    );
    expect(setVisible).toHaveBeenCalledWith(shown);
    // On before the phone looks, so the first ones it meets hear it.
    expect(order).toEqual(['visible', 'mesh']);
  },
);

test('permissions start sync, then the picks', async () => {
  const startMesh = jest.fn(async () => true);
  useIdentity.setState({ startMesh, meshStatus: 'idle' } as never);
  await render(<PermissionsScreen navigation={navigation} route={route} />);
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: 'Continue' })),
  );
  expect(startMesh).toHaveBeenCalled();
  expect(navigate).toHaveBeenCalledWith('Picks');
});

test('with no internet lookups there are no covers, so picks are not offered', async () => {
  const startMesh = jest.fn(async () => true);
  useIdentity.setState({ startMesh, meshStatus: 'idle' } as never);
  useAppearance.setState({ internet: 'never' });
  await render(<PermissionsScreen navigation={navigation} route={route} />);
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: 'Continue' })),
  );
  expect(navigate).toHaveBeenCalledWith('Done');
  await act(() => useAppearance.setState({ internet: 'ask' }));
});

test('picks: says how many and from where; Done adds them where chosen', async () => {
  useOnboardingDraft.getState().patch({ genres: ['Fantasy', 'Horror'] });
  await render(<PicksScreen navigation={navigation} route={route} />);
  expect(screen.getByText(/Fantasy and Horror, which you like/)).toBeTruthy();
  await act(() => fireEvent.press(screen.getByText('Across your shelves')));
  await act(() =>
    fireEvent.press(
      screen.getByRole('button', { name: /^Add \d+ Stoddle picks$/ }),
    ),
  );
  expect(useOnboardingDraft.getState().picks).toBe('spread');
  expect(navigate).toHaveBeenCalledWith('Done');
});

test('picks can wait', async () => {
  useOnboardingDraft.getState().setPicks('shelf');
  await render(<PicksScreen navigation={navigation} route={route} />);
  await act(() => fireEvent.press(screen.getByText('Not now')));
  expect(useOnboardingDraft.getState().picks).toBeNull();
  expect(navigate).toHaveBeenCalledWith('Done');
});

test('Done adds the picks before the app opens, on the waiting page', async () => {
  jest.useFakeTimers();
  const order: string[] = [];
  const begin = jest.fn(() => order.push('wait') > 0);
  const addPicks = jest.fn(async () => {
    order.push('add');
    return { added: 14, already: 0, missingCovers: 14 };
  });
  const completeOnboarding = jest.fn(async () => order.push('open') > 0);
  useImporting.setState({ begin });
  useLibrary.setState({ addPicks });
  useIdentity.setState({ completeOnboarding } as never);
  useOnboardingDraft.getState().patch({ genres: ['Horror', 'Poetry'] });
  useOnboardingDraft.getState().setPicks('shelf');
  await render(<DoneScreen navigation={navigation} route={route} />);
  await act(async () => {
    await jest.advanceTimersByTimeAsync(3000);
  });
  expect(addPicks).toHaveBeenCalledWith(['Horror', 'Poetry'], 'shelf');
  expect(order).toEqual(['add', 'wait', 'open']);
  jest.useRealTimers();
});

test.each([
  ['bluetooth_denied', 'Stoddle has no Bluetooth yet'],
  ['failed', "Stoddle can't look for phones yet"],
] as const)(
  "sync that can't start (%s) says so once, then goes on",
  async (status, title) => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const startMesh = jest.fn(async () => {
      useIdentity.setState({ meshStatus: status });
      return false;
    });
    useIdentity.setState({ startMesh, meshStatus: 'idle' } as never);
    await render(<PermissionsScreen navigation={navigation} route={route} />);
    await act(() =>
      fireEvent.press(screen.getByRole('button', { name: 'Continue' })),
    );
    expect(navigate).not.toHaveBeenCalled();
    expect(alert.mock.calls[0][0]).toBe(title);
    const [ok] = alert.mock.calls[0][2]!;
    await act(async () => ok.onPress!());
    expect(navigate).toHaveBeenCalledWith('Picks');
    alert.mockRestore();
  },
);

test('Done finishes onboarding with the draft', async () => {
  jest.useFakeTimers();
  const completeOnboarding = jest.fn(async () => true);
  useIdentity.setState({ completeOnboarding } as never);
  useOnboardingDraft.getState().patch({ name: 'Ana', handle: 'ana' });
  await render(<DoneScreen navigation={navigation} route={route} />);
  expect(screen.getByText("You're in.")).toBeTruthy();
  // The logo sits over the words, and says nothing the words don't.
  expect(
    screen.getByTestId('done-logo', { includeHiddenElements: true }),
  ).toBeTruthy();
  await act(async () => {
    jest.advanceTimersByTime(3000);
  });
  expect(completeOnboarding).toHaveBeenCalledWith(
    expect.objectContaining({ name: 'Ana' }),
  );
  jest.useRealTimers();
});

test.each([
  ['Name', NameScreen],
  ['Look', LookScreen],
  ['Theme', ThemeScreen],
  ['Genres', GenresScreen],
  ['ReadStyle', ReadStyleScreen],
  ['Interests', InterestsScreen],
  ['Share', ShareScreen],
  ['Internet', InternetScreen],
  ['Permissions', PermissionsScreen],
  ['Picks', PicksScreen],
] as [string, React.ComponentType<any>][])(
  '%s has the way back',
  async (_name, Step) => {
    await render(<Step navigation={navigation} route={route} />);
    await act(() =>
      fireEvent.press(screen.getByRole('button', { name: 'Back' })),
    );
    expect(goBack).toHaveBeenCalledTimes(1);
  },
);

test.each([
  ['Welcome', WelcomeScreen],
  ['Done', DoneScreen],
] as [string, React.ComponentType<any>][])(
  '%s has no way back',
  async (_name, Step) => {
    await render(<Step navigation={navigation} route={route} />);
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
  },
);

test('Back waits while sync starts', async () => {
  const before = useIdentity.getState().meshStatus;
  useIdentity.setState({ meshStatus: 'starting' });
  await render(<PermissionsScreen navigation={navigation} route={route} />);
  expect(screen.getByRole('button', { name: 'Back' })).toBeDisabled();
  await act(() => useIdentity.setState({ meshStatus: before }));
});
