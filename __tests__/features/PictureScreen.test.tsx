// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { PictureScreen } from '../../src/features/me/PictureScreen';
import { choosePhoto } from '../../src/features/photoPicker';
import { changeMyProfile } from '../../src/stores/circles';
import { useIdentity } from '../../src/stores/identity';

jest.mock('../../src/stores/circles', () => ({
  changeMyProfile: jest.fn(async () => {}),
}));
jest.mock('../../src/features/photoPicker', () => ({
  choosePhoto: jest.fn(async () => 'data:image/jpeg;base64,AAAA'),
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
const pick = choosePhoto as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  useIdentity.setState({
    name: 'Ada',
    address: 'off1test',
    picture: 'initials',
    symbol: null,
    colour: null,
    photo: null,
  } as never);
});

async function renderPicture() {
  await render(<PictureScreen navigation={{} as never} route={{} as never} />);
}

test('the screen says who sees what', async () => {
  await renderPicture();
  expect(
    screen.getByText(
      'Your circles see your emoji. Your photo stays on this phone.',
    ),
  ).toBeTruthy();
});

test('a symbol and a colour are saved through changeMyProfile', async () => {
  await renderPicture();
  await act(() => fireEvent.press(screen.getByLabelText('Moon')));
  expect(save).toHaveBeenLastCalledWith({
    look: { symbol: 'moon', colour: null },
  });
  await act(() => useIdentity.setState({ symbol: 'moon', picture: 'symbol' }));
  await act(() => fireEvent.press(screen.getByLabelText('Moss')));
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

test('a photo from the library becomes the picture on this phone', async () => {
  await renderPicture();
  await act(() => fireEvent.press(screen.getByText('Choose a photo')));
  expect(pick).toHaveBeenCalledWith('library');
  expect(save).toHaveBeenLastCalledWith({
    photo: 'data:image/jpeg;base64,AAAA',
    picture: 'photo',
  });
});

test('taking a photo uses the camera', async () => {
  await renderPicture();
  await act(() => fireEvent.press(screen.getByText('Take a photo')));
  expect(pick).toHaveBeenCalledWith('camera');
});

test('a failed save says so on the screen, without the raw error', async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  save.mockRejectedValueOnce(new Error('Disk full'));
  await renderPicture();
  await act(async () => {
    fireEvent.press(screen.getByLabelText('Moon'));
  });
  expect(
    screen.getByText('Unable to save your picture. Try again.'),
  ).toBeTruthy();
  expect(screen.queryByText(/Disk full/)).toBeNull();
});

/** Where the failure shows, against the headers above and below it. */
const placed = () => {
  const tree = JSON.stringify(screen.toJSON());
  const at = (text: string) => tree.indexOf(JSON.stringify(text).slice(1, -1));
  return {
    failure: at('Unable to save your picture. Try again.'),
    colour: at('"Colour"'.slice(1, -1)),
    lastPhotoRow: at('Take a photo'),
  };
};

test('a failure shows in the section that was tapped, not off screen', async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  save.mockRejectedValueOnce(new Error('Disk full'));
  await renderPicture();
  await act(async () => {
    fireEvent.press(screen.getByText('Choose a photo'));
  });
  expect(placed().failure).toBeGreaterThan(placed().lastPhotoRow);

  save.mockRejectedValueOnce(new Error('Disk full'));
  await act(async () => {
    fireEvent.press(screen.getByLabelText('Moss'));
  });
  expect(placed().failure).toBeGreaterThan(placed().colour);
  expect(placed().failure).toBeLessThan(placed().lastPhotoRow);
});

test('a cancelled pick saves nothing', async () => {
  pick.mockResolvedValueOnce(null);
  await renderPicture();
  await act(() => fireEvent.press(screen.getByText('Choose a photo')));
  expect(save).not.toHaveBeenCalled();
});

test('with a photo, it can be hidden or removed', async () => {
  useIdentity.setState({
    photo: 'data:image/jpeg;base64,AAAA',
    picture: 'photo',
    symbol: 'moon',
  });
  await renderPicture();
  await act(() =>
    fireEvent(screen.getByLabelText('Show my photo'), 'valueChange', false),
  );
  expect(save).toHaveBeenLastCalledWith({ picture: 'symbol' });
  await act(() => fireEvent.press(screen.getByText('Remove photo')));
  expect(save).toHaveBeenCalledTimes(1);
  await act(async () => {
    fireEvent.press(screen.getByText('Remove Photo'));
  });
  expect(save).toHaveBeenLastCalledWith({ photo: null, picture: 'symbol' });
});
