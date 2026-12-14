// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { act, render } from '@testing-library/react-native';

import type { Db } from '../../src/data/schema';
import { NEW_MEMORY } from '../../src/domain/walkthroughs';
import { useWalkthroughMilestones } from '../../src/features/walkthrough/useWalkthroughMilestones';
import { useBloomSignal } from '../../src/features/useBloomSignal';
import { FakeMeshNetwork } from '../../src/mesh/FakeMeshService';
import { useBloom } from '../../src/stores/bloom';
import { useFriends } from '../../src/stores/friends';
import { useLibrary } from '../../src/stores/library';
import { useLogPage } from '../../src/stores/logPage';
import { configureServices } from '../../src/stores/services';
import { useWalkthroughs } from '../../src/stores/walkthroughs';
import { migratedMemoryDb } from '../../test-support/memoryDb';

let db: Db;

function Milestones() {
  useWalkthroughMilestones();
  return null;
}

function Signal() {
  useBloomSignal(true);
  return null;
}

const store = () => useWalkthroughs.getState();

function ready(seen: string[] = ['basics']) {
  store().forget();
  useWalkthroughs.setState({
    ...NEW_MEMORY,
    seen: seen as never,
    loaded: true,
  });
}

/** One visit to a screen: focus, skip what starts, leave. Returns what started. */
async function visit(screen: Parameters<ReturnType<typeof store>['visit']>[0]) {
  store().visit(screen, false);
  const started = store().active;
  await act(async () => {
    await store().skip();
  });
  store().leave(screen);
  return started;
}

const book = (status: string) => ({ id: 'b1', title: 'Dune', status } as never);

beforeEach(async () => {
  db = await migratedMemoryDb();
  configureServices({
    mesh: new FakeMeshNetwork().createDevice('off1me'),
    db: Promise.resolve(db),
  });
  ready();
  useLibrary.setState({ books: [] });
  useFriends.setState({ friends: [] });
  useLogPage.setState({ open: null });
});

test('a first reading book reaches firstBook and Log then shows it', async () => {
  await render(<Milestones />);
  expect(store().reached).toEqual([]);
  await act(async () => {
    useLibrary.setState({ books: [book('reading')] });
  });
  expect(store().reached).toEqual(['firstBook']);
  expect(await visit('LogHome')).toBe('firstBook');
});

test('a book on another shelf is not the first book', async () => {
  await render(<Milestones />);
  await act(async () => {
    useLibrary.setState({ books: [book('wantToRead')] });
  });
  expect(store().reached).toEqual([]);
});

test('a first friend reaches firstFriend', async () => {
  ready(['basics', 'messages']);
  await render(<Milestones />);
  await act(async () => {
    useFriends.setState({ friends: [{ address: 'x' }] as never });
  });
  expect(store().reached).toEqual(['firstFriend']);
  expect(await visit('MessagesHome')).toBe('firstFriend');
});

test('opening Log reading reaches firstSession and the page shows it', async () => {
  await render(<Milestones />);
  await act(async () => {
    useLogPage.setState({ open: { bookId: 'b1', at: 1 } as never });
  });
  expect(store().reached).toEqual(['firstSession']);
  expect(await visit('LogPage')).toBe('firstSession');
});

test('a Bloom signal after basics reaches firstBloom', async () => {
  await render(<Signal />);
  await act(async () => {
    useBloom.setState({ note: { amount: 5, reason: 'A session' } });
  });
  expect(store().reached).toEqual(['firstBloom']);
});

test('restoring a library with books, friends and Bloom shows one walkthrough per visit', async () => {
  ready(['basics', 'circles', 'messages', 'events', 'me']);
  await render(
    <>
      <Milestones />
      <Signal />
    </>,
  );
  await act(async () => {
    useLibrary.setState({ books: [book('reading')] });
    useFriends.setState({ friends: [{ address: 'x' }] as never });
    useBloom.setState({ note: { amount: 50, reason: 'Restored' } });
  });
  expect(store().reached.sort()).toEqual([
    'firstBloom',
    'firstBook',
    'firstFriend',
  ]);
  // Log: the first book, then the Bloom one on the next visit, then nothing more.
  expect(await visit('LogHome')).toBe('firstBook');
  expect(await visit('MessagesHome')).toBe('firstBloom');
  expect(await visit('MessagesHome')).toBe('firstFriend');
  expect(await visit('LogHome')).toBeNull();
});
