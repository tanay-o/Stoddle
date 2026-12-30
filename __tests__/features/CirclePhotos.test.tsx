// SPDX-License-Identifier: AGPL-3.0-or-later
/** The question to an admin, and the shared copy's page (2026-12-30). */
import React from 'react';
import { Text } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { setCopySide } from '../../src/data/bookCopies';
import type { Db } from '../../src/data/schema';
import { CircleCopyScreen } from '../../src/features/circle/CircleCopyScreen';
import { useSharePhotos } from '../../src/features/circle/sharePhotos';
import { FakeMeshNetwork } from '../../src/mesh/FakeMeshService';
import { useCircle } from '../../src/stores/circle';
import { useCirclePhotos } from '../../src/stores/circlePhotos';
import { useIdentity } from '../../src/stores/identity';
import { useLibrary } from '../../src/stores/library';
import { configureServices } from '../../src/stores/services';
import { migratedMemoryDb } from '../../test-support/memoryDb';

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);
jest.mock('../../src/ui/bookPhoto', () => ({
  sizeOf: () => ({ width: 100, height: 150 }),
}));

const photo = (body: string) => `data:image/jpeg;base64,/9j/${body}`;
const press = (name: string) =>
  act(async () => fireEvent.press(screen.getByRole('button', { name })));
let db: Db;

beforeEach(async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  db = await migratedMemoryDb();
  configureServices({
    mesh: new FakeMeshNetwork().createDevice('off1me'),
    db: Promise.resolve(db),
  });
});
afterEach(() => jest.restoreAllMocks());

describe('adding a book you photographed', () => {
  const answered = jest.fn();
  let owned = true;
  function Asker() {
    const { askShare, sheet } = useSharePhotos();
    return (
      <>
        <Text onPress={() => askShare('b1', 'Dune readers', answered)}>
          Add
        </Text>
        {sheet}
      </>
    );
  }
  const add = async () => {
    useLibrary.setState({
      books: [{ id: 'b1', title: 'Dune', owned }] as never,
    });
    await render(<Asker />);
    await act(async () => {
      fireEvent.press(screen.getByText('Add'));
      await new Promise<void>(go => setTimeout(go, 20));
    });
  };
  beforeEach(async () => {
    owned = true;
    answered.mockClear();
    await setCopySide(db, 'b1', 'front', photo('F'), 1);
    await setCopySide(db, 'b1', 'back', photo('B'), 1);
  });

  test.each([
    ['Share the photos', true],
    ['Only the front cover', false],
  ])('%s', async (button, share) => {
    await add();
    expect(screen.getByText('Share your photos of this book?')).toBeTruthy();
    expect(screen.getByText(/Everyone in Dune readers/)).toBeTruthy();
    expect(screen.getByLabelText('Your photo: back')).toBeTruthy();
    await press(button);
    expect(answered).toHaveBeenCalledWith(share);
  });

  test('leaving the question adds nothing', async () => {
    await add();
    await act(async () => fireEvent.press(screen.getByLabelText('Close')));
    expect(answered).not.toHaveBeenCalled();
  });

  test('a book that isn’t yours is never asked about', async () => {
    owned = false;
    await add();
    expect(screen.queryByText('Share your photos of this book?')).toBeNull();
    expect(answered).toHaveBeenCalledWith(false);
  });
});

describe('the shared copy', () => {
  const hash = 'a'.repeat(64);
  const get = jest.fn(async () => {});
  const unshare = jest.fn(async () => {});
  const goBack = jest.fn();
  const show = async (over: object = {}) => {
    useCirclePhotos.setState({
      circle: 'c1',
      load: async () => {},
      get,
      unshare,
      kept: {},
      copies: {
        main: {
          by: 'off1asha',
          at: 1,
          of: 'x',
          sides: { spine: { hash, size: 480_000, mime: 'image/jpeg' } },
        },
      },
      ...over,
    } as never);
    await render(
      <GestureHandlerRootView>
        <CircleCopyScreen
          navigation={{ goBack } as never}
          route={{ params: { bookId: 'main' } } as never}
        />
      </GestureHandlerRootView>,
    );
  };
  beforeEach(() => {
    get.mockClear();
    useIdentity.setState({ address: 'off1me' });
    useCircle.setState({
      circleId: 'c1',
      covers: {},
      members: [{ address: 'off1asha', name: 'Asha' }],
      books: [
        {
          id: 'main',
          binding: 'oxblood',
          book: { title: 'Dune', author: 'Frank Herbert', totalPages: 432 },
        },
      ],
    } as never);
  });

  test('a member sees whose it is and how much it is, and gets it with a tap', async () => {
    await show();
    expect(screen.getByText('Asha photographed the spine')).toBeTruthy();
    expect(screen.getByText(/About 480 KB, from Asha's phone/)).toBeTruthy();
    await press('Get the photos');
    expect(get).toHaveBeenCalledWith('c1', 'main');
  });

  test('once asked for, it says when they come', async () => {
    await show({
      kept: { main: [{ book: 'main', side: 'spine', hash, image: null }] },
    });
    expect(
      screen.getByText(/They come when Asha's phone is near/),
    ).toBeTruthy();
    expect(screen.queryByText('Get the photos')).toBeNull();
  });

  test('here, the book says whose copy it is', async () => {
    await show({
      kept: {
        main: [{ book: 'main', side: 'spine', hash, image: photo('S') }],
      },
    });
    expect(screen.getByText("Asha's copy")).toBeTruthy();
    expect(screen.getByText(/Your own copy keeps its own/)).toBeTruthy();
  });

  test('the one who shares can stop', async () => {
    useIdentity.setState({ address: 'off1asha' });
    await show({
      kept: {
        main: [{ book: 'main', side: 'spine', hash, image: photo('S') }],
      },
    });
    expect(screen.getByText('Your copy')).toBeTruthy();
    await press('Stop sharing');
    expect(screen.getByText('Stop sharing your photos?')).toBeTruthy();
  });

  test('one taken back before it came says so', async () => {
    await show({ copies: {} });
    expect(
      screen.getByText("These photos aren't shared any more."),
    ).toBeTruthy();
  });
});
