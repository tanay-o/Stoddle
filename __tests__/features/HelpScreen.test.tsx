// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import type { Db } from '../../src/data/schema';
import { NEW_MEMORY, WALKTHROUGHS } from '../../src/domain/walkthroughs';
import { HelpScreen } from '../../src/features/me/HelpScreen';
import { goTo } from '../../src/features/navigationRef';
import { openLogFor } from '../../src/features/log/openLog';
import { FakeMeshNetwork } from '../../src/mesh/FakeMeshService';
import { useCircles } from '../../src/stores/circles';
import { useLibrary } from '../../src/stores/library';
import { configureServices } from '../../src/stores/services';
import { useWalkthroughs } from '../../src/stores/walkthroughs';
import { migratedMemoryDb } from '../../test-support/memoryDb';

jest.mock('../../src/features/navigationRef', () => ({
  ...jest.requireActual('../../src/features/navigationRef'),
  goTo: jest.fn(),
}));
jest.mock('../../src/features/log/openLog', () => ({ openLogFor: jest.fn() }));
jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);

let db: Db;

async function show() {
  await render(
    <HelpScreen
      navigation={{ navigate: jest.fn() } as never}
      route={{} as never}
    />,
  );
}

beforeEach(async () => {
  jest.clearAllMocks();
  db = await migratedMemoryDb();
  configureServices({
    mesh: new FakeMeshNetwork().createDevice('off1me'),
    db: Promise.resolve(db),
  });
  useWalkthroughs.getState().forget();
  useWalkthroughs.setState({
    ...NEW_MEMORY,
    seen: ['basics', 'circles'],
    loaded: true,
  });
  useLibrary.setState({ books: [] });
  useCircles.setState({ circles: [] });
});

test('lists every walkthrough with a tick for seen ones', async () => {
  await show();
  for (const w of WALKTHROUGHS) {
    const seen = w.id === 'basics' || w.id === 'circles';
    expect(
      screen.getByRole('button', { name: seen ? `${w.name}, seen` : w.name }),
    ).toBeTruthy();
  }
});

test('Start walkthrough replays basics and goes to Log', async () => {
  await show();
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Start walkthrough' }));
  });
  expect(useWalkthroughs.getState()).toMatchObject({
    active: 'basics',
    step: 0,
    replaying: true,
  });
  expect(goTo).toHaveBeenCalledWith('Log', 'LogHome');
});

test('a tab walkthrough goes to its tab', async () => {
  await show();
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Messages' }));
  });
  expect(useWalkthroughs.getState().active).toBe('messages');
  expect(goTo).toHaveBeenCalledWith('Messages', 'MessagesHome');
});

test("a book's walkthrough opens the first book, or stays put with none", async () => {
  await show();
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: "A book's page" }));
  });
  expect(useWalkthroughs.getState().active).toBe('book');
  expect(goTo).not.toHaveBeenCalled();

  await act(async () => {
    useWalkthroughs.setState({ active: null });
    useLibrary.setState({ books: [{ id: 'b1', status: 'reading' }] as never });
  });
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: "A book's page" }));
  });
  expect(goTo).toHaveBeenCalledWith('Log', 'Book', { id: 'b1' });
});

test('Logging a session opens Log reading for a Reading now book', async () => {
  useLibrary.setState({ books: [{ id: 'b1', status: 'reading' }] as never });
  await show();
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Logging a session' }));
  });
  expect(useWalkthroughs.getState().active).toBe('firstSession');
  expect(openLogFor).toHaveBeenCalledWith('b1');
});

test('the switch turns tips off and on', async () => {
  await show();
  const tips = () => screen.getByRole('switch', { name: 'Show tips' });
  expect(tips().props.value).toBe(true);
  await act(async () => {
    fireEvent(tips(), 'valueChange', false);
  });
  expect(useWalkthroughs.getState().showTips).toBe(false);
  await act(async () => {
    fireEvent(tips(), 'valueChange', true);
  });
  expect(useWalkthroughs.getState().showTips).toBe(true);
});
