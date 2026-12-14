// SPDX-License-Identifier: AGPL-3.0-or-later
import { Appearance } from 'react-native';

import { kvGet, kvSet } from '../../src/data/kv';
import type { Db } from '../../src/data/schema';
import { FakeMeshNetwork } from '../../src/mesh/FakeMeshService';
import {
  KV_THEME,
  KV_APPEARANCE,
  KV_INTERNET,
  useAppearance,
  KV_HAPTICS,
} from '../../src/stores/appearance';
import { configureServices } from '../../src/stores/services';
import { migratedMemoryDb } from '../../test-support/memoryDb';

let db: Db;
let setColorScheme: jest.SpyInstance;

beforeEach(async () => {
  db = await migratedMemoryDb();
  configureServices({
    mesh: new FakeMeshNetwork().createDevice('off1me'),
    db: Promise.resolve(db),
  });
  useAppearance.setState({ choice: 'system', restored: false });
  setColorScheme = jest
    .spyOn(Appearance, 'setColorScheme')
    .mockImplementation(() => {});
});

afterEach(() => setColorScheme.mockRestore());

test('a new phone follows the phone, without an override', async () => {
  await useAppearance.getState().restore();
  expect(useAppearance.getState()).toMatchObject({
    choice: 'system',
    restored: true,
  });
  expect(setColorScheme).not.toHaveBeenCalled();
});

test('the choice on Me is applied at once and kept for the next launch', async () => {
  await useAppearance.getState().choose('dark');
  expect(setColorScheme).toHaveBeenLastCalledWith('dark');
  expect(await kvGet(db, KV_APPEARANCE)).toBe('dark');

  useAppearance.setState({ choice: 'system' });
  await useAppearance.getState().restore();
  expect(useAppearance.getState().choice).toBe('dark');
});

test('an unknown saved value falls back to the phone', async () => {
  await kvSet(db, KV_APPEARANCE, 'sepia');
  await useAppearance.getState().restore();
  expect(useAppearance.getState().choice).toBe('system');
});

test('resetting the phone goes back to following it', () => {
  useAppearance.setState({ choice: 'light' });
  useAppearance.getState().forget();
  expect(useAppearance.getState().choice).toBe('system');
  expect(setColorScheme).toHaveBeenLastCalledWith('unspecified');
});

describe('the look', () => {
  beforeEach(() => {
    useAppearance.setState({
      dialIntro: true,
      haptics: true,
    });
  });

  test('a new phone has the intro and haptics on', async () => {
    await useAppearance.getState().restore();
    expect(useAppearance.getState()).toMatchObject({
      dialIntro: true,
      haptics: true,
    });
  });

  test('choices on Me are kept for the next launch', async () => {
    const look = useAppearance.getState();
    await look.setDialIntro(false);
    await look.setHaptics(false);
    expect(await kvGet(db, KV_HAPTICS)).toBe('0');

    useAppearance.setState({
      dialIntro: true,
      haptics: true,
    });
    await useAppearance.getState().restore();
    expect(useAppearance.getState()).toMatchObject({
      dialIntro: false,
      haptics: false,
    });
  });

  test('a font or accent saved by an earlier build is ignored', async () => {
    await kvSet(db, 'look_accent', 'moss');
    await kvSet(db, 'look_font', 'atkinson');
    await useAppearance.getState().restore();
    expect(useAppearance.getState()).toMatchObject({ theme: 'oldBook' });
    expect(useAppearance.getState()).not.toHaveProperty('accent');
  });

  test('resetting the phone brings back the defaults', () => {
    useAppearance.setState({ haptics: false });
    useAppearance.getState().forget();
    expect(useAppearance.getState()).toMatchObject({
      haptics: true,
    });
  });

  test('internet lookups ask each time on a new phone, keep a choice, and go back to asking on reset', async () => {
    await useAppearance.getState().restore();
    expect(useAppearance.getState().internet).toBe('ask');
    await useAppearance.getState().setInternet('never');
    expect(await kvGet(db, KV_INTERNET)).toBe('never');
    useAppearance.setState({ internet: 'ask' });
    await useAppearance.getState().restore();
    expect(useAppearance.getState().internet).toBe('never');

    await kvSet(db, KV_INTERNET, 'sometimes');
    await useAppearance.getState().restore();
    expect(useAppearance.getState().internet).toBe('ask');

    useAppearance.setState({ internet: 'always' });
    useAppearance.getState().forget();
    expect(useAppearance.getState().internet).toBe('ask');
  });
});

describe('the theme', () => {
  test('a new phone wears Old book; a pick is kept for the next launch', async () => {
    await useAppearance.getState().restore();
    expect(useAppearance.getState().theme).toBe('oldBook');

    await useAppearance.getState().chooseTheme('sage');
    expect(await kvGet(db, KV_THEME)).toBe('sage');
    useAppearance.setState({ theme: 'oldBook' });
    await useAppearance.getState().restore();
    expect(useAppearance.getState().theme).toBe('sage');
  });

  test('a theme this build does not know is Old book', async () => {
    await kvSet(db, KV_THEME, 'neon');
    await useAppearance.getState().restore();
    expect(useAppearance.getState().theme).toBe('oldBook');
  });

  test('resetting the phone goes back to Old book', () => {
    useAppearance.setState({ theme: 'mauve' });
    useAppearance.getState().forget();
    expect(useAppearance.getState().theme).toBe('oldBook');
  });
});

test('the opening tab is kept for the next launch', async () => {
  await useAppearance.getState().setOpeningTab('Messages');
  useAppearance.getState().forget();
  expect(useAppearance.getState().openingTab).toBe('Log');
  await useAppearance.getState().restore();
  expect(useAppearance.getState().openingTab).toBe('Messages');
});
