// SPDX-License-Identifier: AGPL-3.0-or-later
import { Images } from 'react-native-nitro-image';

import { readCover } from '../../src/features/scan/coverText';

const mockPath = jest.fn();
const mockLines = jest.fn();
const mockSize = jest.fn();
jest.mock('../../src/native/pageText', () => ({
  photoPath: () => mockPath(),
  readLines: (path: string) => mockLines(path),
}));
jest.mock('../../src/ui/bookPhoto', () => ({ sizeOf: () => mockSize() }));

const load = Images.loadFromEncodedImageDataAsync as jest.Mock;
const picture = { saveToFileAsync: jest.fn(), dispose: jest.fn() };
const COVER = 'data:image/jpeg;base64,/9j/';

beforeEach(() => {
  jest.clearAllMocks();
  mockPath.mockResolvedValue('/cache/page-scan/a.jpg');
  mockSize.mockReturnValue({ width: 600, height: 900 });
  picture.saveToFileAsync.mockResolvedValue(undefined);
  load.mockResolvedValue(picture);
});

test("a cover is written to the reader's own folder, which deletes it, then read", async () => {
  const line = { text: 'DUNE', x: 0, y: 0, width: 1, height: 0.2, confidence: 1 };
  mockLines.mockResolvedValue([line]);
  expect(await readCover(COVER)).toEqual([line]);
  const given = load.mock.calls[0][0];
  expect(given).toMatchObject({ width: 600, height: 900, imageFormat: 'jpg' });
  expect([...new Uint8Array(given.buffer)]).toEqual([0xff, 0xd8, 0xff]);
  expect(picture.saveToFileAsync.mock.calls[0][0]).toBe('/cache/page-scan/a.jpg');
  expect(mockLines).toHaveBeenCalledWith('/cache/page-scan/a.jpg');
  expect(picture.dispose).toHaveBeenCalled();
});

test('whatever goes wrong, it is a cover that could not be read', async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  mockLines.mockRejectedValue(new Error('no memory'));
  expect(await readCover(COVER)).toBeNull();
  mockPath.mockResolvedValue(null);
  expect(await readCover(COVER)).toBeNull();
  mockSize.mockReturnValue(null);
  expect(await readCover('data:nothing')).toBeNull();
});
