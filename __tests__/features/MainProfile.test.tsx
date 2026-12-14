// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { trigger } from 'react-native-haptic-feedback';

import { emptyDraft } from '../../src/domain/profiles';
import { ProfileEditScreen } from '../../src/features/me/ProfileEditScreen';
import { ProfilesScreen } from '../../src/features/me/ProfilesScreen';
import { FakeMeshNetwork } from '../../src/mesh/FakeMeshService';
import { useIdentity } from '../../src/stores/identity';
import { useProfiles } from '../../src/stores/profiles';
import { configureServices } from '../../src/stores/services';
import { migratedMemoryDb } from '../../test-support/memoryDb';

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);

const initialIdentity = useIdentity.getState();
const navigation = {
  navigate: jest.fn(),
  setOptions: jest.fn(),
  goBack: jest.fn(),
} as never;
const settle = () =>
  act(() => new Promise<void>(resolve => setTimeout(resolve, 0)));
const ids = () => useProfiles.getState().profiles.map(p => p.id);

beforeEach(async () => {
  const db = await migratedMemoryDb();
  const mesh = new FakeMeshNetwork().createDevice('off1me');
  configureServices({ mesh, db: Promise.resolve(db) });
  useIdentity.setState(initialIdentity, true);
  useProfiles.getState().reset();
  await useIdentity.getState().bootstrap();
  await useIdentity.getState().completeOnboarding(emptyDraft('Ana'));
  jest.mocked(trigger).mockClear();
});

async function edit(id: string) {
  await render(
    <ProfileEditScreen
      navigation={navigation}
      route={{ key: 'e', name: 'ProfileEdit', params: { id } }}
    />,
  );
  await settle();
}

test('the list marks the main profile and says it stays', async () => {
  await useProfiles.getState().add('Work');
  await render(
    <ProfilesScreen
      navigation={navigation}
      route={{ key: 'p', name: 'Profiles' }}
    />,
  );
  expect(screen.getAllByText('Main')).toHaveLength(1);
  expect(screen.getByText(/The main profile can't be deleted\./)).toBeTruthy();
});

test('another profile can be made the main one, from its own page', async () => {
  const old = ids()[0];
  const id = (await useProfiles.getState().add('Work'))!;
  await edit(id);
  expect(
    screen.getByText(
      "It also becomes the profile you're on. Circles and friends keep seeing the one they see now.",
    ),
  ).toBeTruthy();
  await act(async () => {
    fireEvent.press(screen.getByText('Make main profile'));
  });
  await settle();
  expect(ids()).toEqual([id, old]);
  expect(trigger).toHaveBeenCalled();
  // Now it is the main one: no delete, and the page says how to get it back.
  expect(screen.queryByText('Delete profile')).toBeNull();
  expect(screen.queryByText('Make main profile')).toBeNull();
  expect(screen.getByText('Main profile')).toBeTruthy();
});

test('the main profile says why it has no delete', async () => {
  await useProfiles.getState().add('Work');
  await edit(ids()[0]);
  expect(
    screen.getByText('To delete this profile, make another one main first.'),
  ).toBeTruthy();
  expect(screen.queryByText('Delete profile')).toBeNull();
});

test('a lone profile has nothing to say about being main', async () => {
  await edit(ids()[0]);
  expect(screen.queryByText('Main profile')).toBeNull();
  expect(screen.queryByText('Make main profile')).toBeNull();
});

describe('deleting a profile takes a typed name and a three second hold', () => {
  async function open() {
    await useProfiles.getState().add('Work');
    const work = useProfiles.getState().profiles[1];
    await edit(work.id);
    await act(async () => {
      fireEvent.press(screen.getByText('Delete profile'));
    });
    return work;
  }

  test('the hold does nothing until the name is typed', async () => {
    const work = await open();
    jest.useFakeTimers();
    await act(async () => {
      fireEvent(screen.getByLabelText('Hold to delete'), 'pressIn');
      jest.advanceTimersByTime(3000);
    });
    expect(ids()).toContain(work.id);
    jest.useRealTimers();
  });

  test('letting go early keeps the profile', async () => {
    const work = await open();
    jest.useFakeTimers();
    await act(async () => {
      fireEvent.changeText(screen.getByLabelText('Name'), work.label);
    });
    await act(async () => {
      fireEvent(screen.getByLabelText('Hold to delete'), 'pressIn');
      jest.advanceTimersByTime(2000);
      fireEvent(screen.getByLabelText('Hold to delete'), 'pressOut');
      jest.advanceTimersByTime(3000);
    });
    expect(ids()).toContain(work.id);
    jest.useRealTimers();
  });

  test('the name and the full hold delete it', async () => {
    const work = await open();
    jest.useFakeTimers();
    await act(async () => {
      fireEvent.changeText(screen.getByLabelText('Name'), work.label);
    });
    await act(async () => {
      fireEvent(screen.getByLabelText('Hold to delete'), 'pressIn');
      jest.advanceTimersByTime(3000);
    });
    jest.useRealTimers();
    await waitFor(() => expect(ids()).not.toContain(work.id));
  });
});
