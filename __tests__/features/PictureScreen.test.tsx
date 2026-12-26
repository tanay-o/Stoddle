// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { OWN_WRONG } from '../../src/features/EmojiPicker';
import { PictureScreen } from '../../src/features/me/PictureScreen';
import { changeMyProfile } from '../../src/stores/circles';
import { kvGet } from '../../src/data/kv';
import type { Db } from '../../src/data/schema';
import { useOwnEmoji } from '../../src/stores/ownEmoji';
import { configureServices } from '../../src/stores/services';
import { migratedMemoryDb } from '../../test-support/memoryDb';
import { useIdentity } from '../../src/stores/identity';

jest.mock('../../src/stores/circles', () => ({
  changeMyProfile: jest.fn(async () => {}),
}));
jest.mock('react-native-vision-camera', () => ({
  useCameraPermission: () => ({
    hasPermission: true,
    canRequestPermission: false,
    requestPermission: jest.fn(),
  }),
}));
jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);

const save = changeMyProfile as jest.Mock;

let db: Db;

beforeEach(async () => {
  jest.clearAllMocks();
  db = await migratedMemoryDb();
  configureServices({ db: Promise.resolve(db) } as never);
  useOwnEmoji.getState().forget();
  useIdentity.setState({
    name: 'Ada',
    address: 'off1test',
    picture: 'initials',
    symbol: null,
    colour: null,
  } as never);
});

async function renderPicture() {
  await render(<PictureScreen navigation={{} as never} route={{} as never} />);
}

test('the screen says who sees what', async () => {
  await renderPicture();
  expect(
    screen.getByText('Your circles see your emoji or letters.'),
  ).toBeTruthy();
  expect(screen.queryByText(/photo/i)).toBeNull();
});

test('a symbol and a colour are saved through changeMyProfile', async () => {
  await renderPicture();
  await act(() => fireEvent.press(screen.getByLabelText('Moon')));
  expect(save).toHaveBeenLastCalledWith({
    look: { symbol: 'moon', colour: null },
  });
  await act(() => useIdentity.setState({ symbol: 'moon', picture: 'symbol' }));
  await act(() => fireEvent.press(screen.getByLabelText('Lime')));
  expect(save).toHaveBeenLastCalledWith({
    look: { symbol: 'moon', colour: 'moss' },
  });
});

test('Initials clears the symbol and keeps the colour', async () => {
  useIdentity.setState({ symbol: 'moon', colour: 'plum', picture: 'symbol' });
  await renderPicture();
  await act(() => fireEvent.press(screen.getByLabelText('Initials')));
  expect(save).toHaveBeenLastCalledWith({
    look: { symbol: null, colour: 'plum' },
  });
});

test('a failed save says so on the screen, without the raw error', async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  save.mockRejectedValueOnce(new Error('Disk full'));
  await renderPicture();
  await act(async () => {
    fireEvent.press(screen.getByLabelText('Moon'));
  });
  expect(screen.getByText("Your picture didn't save. Try again.")).toBeTruthy();
  expect(screen.queryByText(/Disk full/)).toBeNull();
});

/** Where the failure shows, against the headers above and below it. */
const placed = () => {
  const tree = JSON.stringify(screen.toJSON());
  const at = (text: string) => tree.indexOf(JSON.stringify(text).slice(1, -1));
  return {
    failure: at("Your picture didn't save. Try again."),
    colour: at('"Colour"'.slice(1, -1)),
  };
};

test('a failure shows in the section that was tapped, not off screen', async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  save.mockRejectedValueOnce(new Error('Disk full'));
  await renderPicture();
  await act(async () => {
    fireEvent.press(screen.getByLabelText('Moon'));
  });
  expect(placed().failure).toBeLessThan(placed().colour);

  save.mockRejectedValueOnce(new Error('Disk full'));
  await act(async () => {
    fireEvent.press(screen.getByLabelText('Lime'));
  });
  expect(placed().failure).toBeGreaterThan(placed().colour);
});

describe('your own emoji (1.1)', () => {
  const type = async (text: string) => {
    await act(() =>
      fireEvent.press(screen.getByLabelText('Add your own emoji or letters')),
    );
    await act(() =>
      fireEvent.changeText(
        screen.getByLabelText('Your own emoji or letters'),
        text,
      ),
    );
    await act(async () => fireEvent.press(screen.getByText('Add')));
  };

  test('the plus takes one emoji, which is picked and stays among the others', async () => {
    await renderPicture();
    await type('🌻');
    expect(save).toHaveBeenLastCalledWith({
      look: { symbol: '🌻', colour: null },
    });
    expect(screen.queryByLabelText('Your own emoji or letters')).toBeNull();
    expect(screen.getByRole('radio', { name: '🌻' })).toBeTruthy();
    expect(await kvGet(db, 'profile_own_emoji')).toBe('["🌻"]');
  });

  test('with the keyboard up, one tap on Add is enough', async () => {
    await renderPicture();
    const [scroll] = screen.container.queryAll(
      node => node.props.keyboardShouldPersistTaps !== undefined,
    );
    expect(scroll?.props.keyboardShouldPersistTaps).toBe('handled');
  });

  test('anything else is refused, in words', async () => {
    await renderPicture();
    await type('hello');
    expect(screen.getByText(OWN_WRONG)).toBeTruthy();
    expect(save).not.toHaveBeenCalled();
  });

  test('up to three letters are taken too, even an emoji’s name (1.2)', async () => {
    await renderPicture();
    await type('cat');
    expect(save).toHaveBeenLastCalledWith({
      look: { symbol: 'letters:cat', colour: null },
    });
    expect(screen.getByRole('radio', { name: 'cat' })).toBeTruthy();
  });

  test('one of the ten, typed, is that one', async () => {
    await renderPicture();
    await type('🦉');
    expect(save).toHaveBeenLastCalledWith({
      look: { symbol: 'owl', colour: null },
    });
    expect(screen.getAllByRole('radio', { name: 'Owl' })).toHaveLength(1);
  });
});
