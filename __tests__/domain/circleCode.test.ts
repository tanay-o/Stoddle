// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  circleCode,
  inviteCode,
  joinRequestMessage,
  parseCircleCode,
  parseInviteCode,
  parseJoinRequest,
} from '../../src/domain/docs';

const circle = {
  id: 'g-1',
  name: 'Tuesday readers',
  admins: ['off1aaa', 'off1bbb'],
};

describe('circle codes', () => {
  it('reads back what it writes', () => {
    expect(parseCircleCode(circleCode(circle))).toEqual(circle);
  });

  it('keeps names and ids with colons, commas and accents intact', () => {
    const odd = { id: 'a:b,c', name: 'Café: 1, 2 & 3', admins: ['off1aaa'] };
    expect(parseCircleCode(circleCode(odd))).toEqual(odd);
  });

  it('names at most three admins and a 40-character name', () => {
    const big = {
      id: 'g',
      name: 'x'.repeat(60),
      admins: ['off1a', 'off1b', 'off1c', 'off1d'],
    };
    expect(parseCircleCode(circleCode(big))).toEqual({
      id: 'g',
      name: 'x'.repeat(40),
      admins: ['off1a', 'off1b', 'off1c'],
    });
  });

  it('refuses codes that are not circle codes', () => {
    expect(parseCircleCode(inviteCode('off1aaa'))).toBeNull();
    expect(parseCircleCode('hello')).toBeNull();
    expect(parseCircleCode('stoddle:circle:g::Name')).toBeNull();
    expect(parseCircleCode('stoddle:circle:g:nope:Name')).toBeNull();
    expect(parseCircleCode('stoddle:circle::off1aaa:Name')).toBeNull();
    expect(parseCircleCode('stoddle:circle:%E0:off1aaa:Name')).toBeNull();
  });

  it('is not mistaken for a person code', () => {
    expect(parseInviteCode(circleCode(circle))).toBeNull();
  });
});

describe('join requests', () => {
  it('reads back the circle id', () => {
    expect(parseJoinRequest(joinRequestMessage('a:b'))).toBe('a:b');
  });

  it('ignores ordinary invite messages', () => {
    expect(parseJoinRequest('Tuesday readers')).toBeNull();
    expect(parseJoinRequest(null)).toBeNull();
    expect(parseJoinRequest('stoddle-join:')).toBeNull();
  });
});
