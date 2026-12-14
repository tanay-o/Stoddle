// SPDX-License-Identifier: AGPL-3.0-or-later
import { circleCode, inviteCode, parseAnyCode } from '../../src/domain/docs';

describe('parseAnyCode', () => {
  test("a person's code gives their address", () => {
    expect(parseAnyCode(inviteCode('off1abc'))).toEqual({
      kind: 'person',
      address: 'off1abc',
    });
  });

  test("a circle's code gives the circle", () => {
    const code = circleCode({ id: 'c1', name: 'Dune club', admins: ['off1a'] });
    expect(parseAnyCode(code)).toEqual({
      kind: 'circle',
      circle: { id: 'c1', name: 'Dune club', admins: ['off1a'] },
    });
  });

  test('anything else is not ours', () => {
    expect(parseAnyCode('https://example.com')).toBeNull();
    expect(parseAnyCode('stoddle:')).toBeNull();
    expect(parseAnyCode('stoddle:circle:broken')).toBeNull();
    expect(parseAnyCode('9780441013593')).toBeNull();
  });
});
