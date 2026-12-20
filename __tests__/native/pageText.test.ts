// SPDX-License-Identifier: AGPL-3.0-or-later
import { NativeModules } from 'react-native';

const prepare = jest.fn<Promise<string>, []>();
const read = jest.fn<Promise<unknown>, [string]>();
NativeModules.RCPageText = { prepare, read };
// Loaded after the fake module is in place, since it reads the module once.
const { photoPath, readPage } =
  require('../../src/native/pageText') as typeof import('../../src/native/pageText');

const line = (text: string, y: number) => ({
  text,
  x: 0.1,
  y,
  width: 0.8,
  height: 0.02,
  confidence: 0.9,
});

afterAll(() => {
  delete NativeModules.RCPageText;
});

test('a photo goes where the module says, in its own emptied folder', async () => {
  prepare.mockResolvedValue('/caches/page-scan/page.jpg');
  await expect(photoPath()).resolves.toBe('/caches/page-scan/page.jpg');
});

test('lines come back in reading order', async () => {
  read.mockResolvedValue([line('second', 0.2), line('first', 0.1)]);
  const read1 = await readPage('/caches/page-scan/page.jpg');
  expect(read).toHaveBeenCalledWith('/caches/page-scan/page.jpg');
  expect(read1?.pages.map(p => p.map(l => l.text))).toEqual([
    ['first', 'second'],
  ]);
  expect(read1?.aimed).toBe(0);
});

test('a page that could not be read is null, never an empty page', async () => {
  read.mockRejectedValue(new Error('no'));
  await expect(readPage('/x.jpg')).resolves.toBeNull();
});
