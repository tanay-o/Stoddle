// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  HELLO_EVERY_MS,
  HELLO_MAX_AGE_MS,
  decodeHello,
  encodeHello,
  isHello,
  shouldSayHello,
} from '../../src/domain/hello';

const NOW = 1_800_000_000_000;
const look = { symbol: null, colour: null };

describe('hello', () => {
  test('round-trips a name, emoji and colour, and nothing else', () => {
    const body = encodeHello({
      name: 'Ada',
      look: { symbol: 'owl', colour: 'buckram' } as never,
      at: NOW,
    });
    expect(Object.keys(JSON.parse(body)).sort()).toEqual(
      ['at', 'colour', 'name', 'rc', 'symbol', 'v'].sort(),
    );
    expect(decodeHello(body, NOW)?.name).toBe('Ada');
  });

  test('a stale or future hello is dropped, but still known as a hello', () => {
    const old = encodeHello({
      name: 'Ada',
      look,
      at: NOW - HELLO_MAX_AGE_MS - 1,
    });
    expect(decodeHello(old, NOW)).toBeNull();
    expect(isHello(old)).toBe(true);
    const future = encodeHello({ name: 'Ada', look, at: NOW + 5 * 60_000 });
    expect(decodeHello(future, NOW)).toBeNull();
  });

  test('chat and junk are not hellos', () => {
    expect(isHello('{"v":1,"text":"hi"}')).toBe(false);
    expect(isHello('hello')).toBe(false);
    expect(decodeHello('{"rc":"hello","name":"","at":1}', NOW)).toBeNull();
  });

  test('a long name is cut, and bad looks become none', () => {
    const body = JSON.stringify({
      rc: 'hello',
      v: 1,
      name: 'x'.repeat(200),
      symbol: 42,
      colour: 'nope',
      at: NOW,
    });
    const hello = decodeHello(body, NOW)!;
    expect(hello.name).toHaveLength(60);
    expect(hello.look).toEqual({ symbol: null, colour: null });
  });

  test('says hello once per phone every ten minutes', () => {
    expect(shouldSayHello(undefined, NOW)).toBe(true);
    expect(shouldSayHello(NOW - 1000, NOW)).toBe(false);
    expect(shouldSayHello(NOW - HELLO_EVERY_MS, NOW)).toBe(true);
  });
});
