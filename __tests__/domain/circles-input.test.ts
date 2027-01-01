// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  decodeChat,
  encodeChat,
  inviteCode,
  parseInviteCode,
} from '../../src/domain/docs';
import { validateCircleInput } from '../../src/domain/validate';

const good = {
  name: 'Club',
  title: 'Dune',
  author: 'Herbert',
  totalPages: 600,
  startDate: '2026-11-01',
  targetFinish: '2026-11-01',
};

describe('validateCircleInput', () => {
  test('a circle with no book needs only its name (0.11.0)', () => {
    const bookless = {
      name: 'Thursday chats',
      noBook: true as const,
      title: '',
      author: '',
      totalPages: 0,
      startDate: '',
      targetFinish: '',
    };
    expect(validateCircleInput(bookless)).toEqual([]);
    expect(validateCircleInput({ ...bookless, name: ' ' })).toEqual([
      'NAME_REQUIRED',
    ]);
  });

  test('a book with no author is fine (2026-12-30)', () => {
    expect(validateCircleInput({ ...good, author: '' })).toEqual([]);
  });

  test('accepts a finish on the start date', () => {
    expect(validateCircleInput(good)).toEqual([]);
  });

  test.each([
    [{ name: ' ' }, 'NAME_REQUIRED'],
    [{ title: '' }, 'TITLE_REQUIRED'],
    [{ totalPages: 0 }, 'PAGES_NOT_POSITIVE'],
    [{ totalPages: NaN }, 'PAGES_NOT_POSITIVE'],
    [{ totalPages: 1.5 }, 'PAGES_NOT_POSITIVE'],
    [{ startDate: '11/01/2026' }, 'DATE_INVALID'],
    [{ targetFinish: '2026-02-30' }, 'DATE_INVALID'],
    [{ targetFinish: '2026-10-31' }, 'FINISH_BEFORE_START'],
  ])('%j gives %s', (change, error) => {
    expect(validateCircleInput({ ...good, ...change })).toEqual([error]);
  });
});

describe('invite codes', () => {
  test('round-trip an address', () => {
    expect(parseInviteCode(inviteCode('off1abc'))).toBe('off1abc');
  });

  test.each([
    'hello',
    'stoddle:',
    'stoddle:abc',
    'off1abc',
    'stoddle:off1',
  ])('refuses %s', code => {
    expect(parseInviteCode(code)).toBeNull();
  });
});

test('a chat envelope keeps its quote', () => {
  const quote = { sender: 'off1a', text: 'hi' };
  expect(decodeChat(encodeChat({ v: 1, text: 'x', page: 1, quote }))).toEqual({
    v: 1,
    text: 'x',
    page: 1,
    quote,
  });
});

test('a malformed quote is dropped', () => {
  expect(
    decodeChat(JSON.stringify({ v: 1, text: 'x', page: 1, quote: 7 })),
  ).toEqual({ v: 1, text: 'x', page: 1 });
});
