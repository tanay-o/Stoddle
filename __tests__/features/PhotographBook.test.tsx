// SPDX-License-Identifier: AGPL-3.0-or-later
/** Photographing a book (1.2, F27): the frame, the corners, and the sides straightened. */
import React from 'react';
import { BackHandler } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { choosePhoto } from '../../src/features/photoPicker';
import { PhotographBookHost } from '../../src/features/scan/PhotographBook';
import {
  photographCopy,
  photographCover,
} from '../../src/features/scan/openBookPhoto';
import { useBookPhoto } from '../../src/stores/bookPhoto';
import { findBook, openPhoto, straighten } from '../../src/ui/bookPhoto';
import { swipeBack } from '../../test-support/swipeBack';

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);
jest.mock('../../src/features/photoPicker', () => ({ choosePhoto: jest.fn() }));
jest.mock('../../src/ui/bookPhoto', () => ({
  openPhoto: jest.fn(),
  findBook: jest.fn(),
  straighten: jest.fn(),
  sizeOf: () => ({ width: 60, height: 90 }),
}));
const mockPhoto = { getFileDataAsync: jest.fn(), dispose: jest.fn() };
const mockCapture = jest.fn();
jest.mock('react-native-vision-camera', () => ({
  Camera: (props: object) =>
    require('react').createElement('View', { testID: 'camera', ...props }),
  CommonResolutions: { QHD_4_3: { width: 1920, height: 2560 } },
  useCameraDevice: () => ({ id: 'back', hasTorch: true }),
  useCameraPermission: () => ({
    hasPermission: true,
    canRequestPermission: false,
    requestPermission: jest.fn(),
  }),
  usePhotoOutput: () => ({ capturePhoto: mockCapture }),
}));

const FOUND = [0.1, 0.1, 0.9, 0.12, 0.88, 0.9, 0.12, 0.88];
const press = (label: string) =>
  act(async () => {
    fireEvent.press(screen.getByRole('button', { name: label }));
  });
const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

async function mount() {
  await render(
    <GestureHandlerRootView>
      <PhotographBookHost />
    </GestureHandlerRootView>,
  );
}
/** Starts `work` with the page mounted, and lets the camera come up. */
async function begin<T>(work: () => Promise<T>): Promise<{ done: Promise<T> }> {
  await mount();
  let done!: Promise<T>;
  await act(async () => {
    done = work();
  });
  await wait(500);
  return { done };
}
async function stageReady() {
  await act(async () => {
    fireEvent(screen.getByTestId('corner-stage'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 340, height: 520 } },
    });
  });
}

let straightened = 0;
beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers();
  straightened = 0;
  useBookPhoto.setState({ open: null });
  mockCapture.mockResolvedValue(mockPhoto);
  mockPhoto.getFileDataAsync.mockResolvedValue(new ArrayBuffer(4));
  jest
    .mocked(openPhoto)
    .mockReturnValue({ image: {} as any, width: 1500, height: 2000 });
  jest.mocked(findBook).mockReturnValue(FOUND);
  jest
    .mocked(straighten)
    .mockImplementation(() => `data:straight-${++straightened}`);
});
afterEach(() => jest.useRealTimers());

test('a cover: the photo, the corners found, and the straightened cover', async () => {
  const { done } = await begin(() => photographCover('camera', 300));
  expect(
    screen.getByText('Lay the book flat and fit its front in the frame.'),
  ).toBeTruthy();
  // Dashes, not dots (user's choice, 2026-12-27).
  await act(async () => {
    fireEvent(screen.getByTestId('camera'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 340, height: 520 } },
    });
  });
  const [dash, space] = screen.getByTestId('photo-guide').props.strokeDasharray;
  expect(Number(dash)).toBeGreaterThan(Number(space));
  // One side only: nothing to choose between.
  expect(screen.queryByRole('tab')).toBeNull();
  await press('Take the photo');
  expect(mockPhoto.dispose).toHaveBeenCalled();
  expect(
    screen.getByText('Check the corners. Drag any that are off.'),
  ).toBeTruthy();
  await press('Done');
  expect(straighten).toHaveBeenCalledWith(
    expect.objectContaining({ width: 1500 }),
    FOUND,
    undefined,
  );
  expect(await done).toBe('data:straight-1');
  expect(screen.queryByTestId('photograph-book')).toBeNull();
});

test('a book it can’t find leaves the corners on the frame, and says so', async () => {
  jest.mocked(findBook).mockReturnValue(null);
  await begin(() => photographCover('camera', 300));
  await press('Take the photo');
  expect(
    screen.getByText("Drag each corner onto the book's own."),
  ).toBeTruthy();
  await press('Done');
  const quad = jest.mocked(straighten).mock.calls[0]![1];
  expect(quad[0]).toBeCloseTo(1 - quad[2]!);
});

test('Retake goes back to the camera; Back there closes with nothing kept', async () => {
  const { done } = await begin(() => photographCover('camera', 300));
  await press('Take the photo');
  await press('Retake');
  expect(screen.getByTestId('camera')).toBeTruthy();
  await press('Back');
  expect(await done).toBeNull();
  expect(straighten).not.toHaveBeenCalled();
});

test('a photo from the library opens on its corners, with no camera', async () => {
  jest.mocked(choosePhoto).mockResolvedValueOnce('data:picked');
  const { done } = await begin(() => photographCover('library', 300));
  expect(openPhoto).toHaveBeenCalledWith('data:picked');
  expect(screen.queryByTestId('camera')).toBeNull();
  jest.mocked(choosePhoto).mockResolvedValueOnce('data:another');
  await press('Choose another');
  expect(openPhoto).toHaveBeenLastCalledWith('data:another');
  await press('Done');
  expect(await done).toBe('data:straight-1');
});

test('cancelling the library opens nothing; a refusal is the caller’s to explain', async () => {
  jest.mocked(choosePhoto).mockResolvedValueOnce(null);
  const { done } = await begin(() => photographCover('library', 300));
  expect(await done).toBeNull();
  expect(screen.queryByTestId('photograph-book')).toBeNull();
  jest.mocked(choosePhoto).mockRejectedValueOnce(new Error('refused'));
  await expect(photographCover('library', 300)).rejects.toThrow('refused');
});

test('the copy’s sides follow each other, each kept as it is done, then show together', async () => {
  const onPhoto = jest.fn(async () => {});
  const { done } = await begin(() =>
    photographCopy({
      pages: 544,
      take: ['front', 'spine', 'back'],
      have: {},
      source: 'camera',
      onPhoto,
    }),
  );
  await press('Take the photo');
  await press('Next');
  expect(onPhoto).toHaveBeenLastCalledWith('front', 'data:straight-1');
  expect(
    screen.getByText('Stand the book up and fit its spine in the frame.'),
  ).toBeTruthy();
  await press('Take the photo');
  await press('Next');
  await press('Take the photo');
  await press('Next');
  expect(onPhoto.mock.calls).toHaveLength(3);
  expect(screen.getByText('Your copy, straightened')).toBeTruthy();
  // A side can be put right again.
  await press('Spine, move its corners');
  await press('Done');
  expect(onPhoto).toHaveBeenLastCalledWith('spine', 'data:straight-4');
  await press('Done');
  await done;
  expect(screen.queryByTestId('photograph-book')).toBeNull();
});

test('a side can be skipped, and only the missing ones are asked for', async () => {
  const onPhoto = jest.fn(async () => {});
  await begin(() =>
    photographCopy({
      pages: 544,
      take: ['spine', 'back'],
      have: { front: 'data:front' },
      source: 'camera',
      onPhoto,
    }),
  );
  expect(screen.getByText(/fit its spine/)).toBeTruthy();
  await press('Skip');
  expect(screen.getByText(/fit its back/)).toBeTruthy();
  await press('Take the photo');
  await press('Next');
  expect(onPhoto.mock.calls).toEqual([['back', 'data:straight-1']]);
  // The front there before shows too; with no photo to go back to, it is taken again.
  await press('Front, photograph it again');
  expect(screen.getByText(/fit its front/)).toBeTruthy();
});

test('leaving part way keeps the sides already done', async () => {
  const onPhoto = jest.fn(async () => {});
  const { done } = await begin(() =>
    photographCopy({
      pages: 544,
      take: ['front', 'spine', 'back'],
      have: {},
      source: 'camera',
      onPhoto,
    }),
  );
  await press('Take the photo');
  await press('Next');
  await press('Back');
  await done;
  expect(onPhoto).toHaveBeenCalledTimes(1);
});

test('a photo that fails says so and keeps the camera', async () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  mockCapture.mockRejectedValueOnce(new Error('busy'));
  await begin(() => photographCover('camera', 300));
  await press('Take the photo');
  expect(screen.getByText("That photo didn't work. Try again.")).toBeTruthy();
  expect(screen.getByTestId('camera')).toBeTruthy();
  await press('Take the photo');
  expect(screen.getByText(/Check the corners/)).toBeTruthy();
  warn.mockRestore();
});

test('a screen reader moves a corner step by step, and Reset puts it back', async () => {
  await begin(() => photographCover('camera', 300));
  await press('Take the photo');
  await stageReady();
  await act(async () => {
    fireEvent(screen.getByLabelText('Top left corner'), 'accessibilityAction', {
      nativeEvent: { actionName: 'left' },
    });
  });
  await press('Reset');
  await press('Done');
  expect(jest.mocked(straighten).mock.calls[0]![1]).toEqual(FOUND);
});

test('a corner moved by a screen reader is where the cover is cut', async () => {
  await begin(() => photographCover('camera', 300));
  await press('Take the photo');
  await stageReady();
  await act(async () => {
    fireEvent(screen.getByLabelText('Top left corner'), 'accessibilityAction', {
      nativeEvent: { actionName: 'left' },
    });
  });
  await press('Done');
  const quad = jest.mocked(straighten).mock.calls[0]![1];
  expect(quad[0]).toBeLessThan(FOUND[0]!);
  expect(quad.slice(1)).toEqual(FOUND.slice(1));
});

test('Android’s Back goes from the corners to the camera, then out', async () => {
  const handlers: Parameters<typeof BackHandler.addEventListener>[1][] = [];
  jest
    .spyOn(BackHandler, 'addEventListener')
    .mockImplementation((_, handler) => {
      handlers.push(handler);
      return { remove: () => {} };
    });
  const { done } = await begin(() => photographCover('camera', 300));
  await press('Take the photo');
  await act(async () => {
    handlers[handlers.length - 1]!({} as any);
  });
  expect(screen.getByTestId('camera')).toBeTruthy();
  await act(async () => {
    handlers[handlers.length - 1]!({} as any);
  });
  expect(await done).toBeNull();
});

test('a swipe in from the left edge goes from the corners to the camera, then out', async () => {
  const { done } = await begin(() => photographCover('camera', 300));
  await press('Take the photo');
  await swipeBack('photograph-book');
  expect(screen.getByTestId('camera')).toBeTruthy();
  await swipeBack('photograph-book');
  expect(await done).toBeNull();
});
