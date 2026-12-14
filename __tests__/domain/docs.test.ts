// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  checkInKey,
  checkInOpenKey,
  decodeChat,
  hidesMessage,
  encodeChat,
  fromJsonValue,
  isSpoiler,
  memberDocName,
  ownCheckInKey,
  ownCheckInOpenKey,
  ownMemberDoc,
  ownRsvpKey,
  parseRsvpKey,
  rsvpKey,
  toJsonValue,
} from '../../src/domain/docs';

describe('document and key names', () => {
  it('builds member doc names', () => {
    expect(memberDocName('off1abc')).toBe('p.off1abc');
  });

  it('builds occurrence keys', () => {
    expect(rsvpKey('e1', 3, 'off1a')).toBe('e1.3.off1a');
    expect(checkInKey('e1', 3, 'off1a')).toBe('e1.3.off1a.in');
  });

  it('parses an RSVP key', () => {
    expect(parseRsvpKey('e1.3.off1a')).toEqual({
      eventId: 'e1',
      n: 3,
      address: 'off1a',
      checkIn: false,
      open: false,
    });
  });

  it('parses a check-in key', () => {
    expect(parseRsvpKey('e1.0.off1a.in')).toEqual({
      eventId: 'e1',
      n: 0,
      address: 'off1a',
      checkIn: true,
      open: false,
    });
  });

  it("builds and parses the host's check-in-open key", () => {
    expect(checkInOpenKey('e1', 2, 'off1host')).toBe('e1.2.off1host.open');
    expect(parseRsvpKey('e1.2.off1host.open')).toEqual({
      eventId: 'e1',
      n: 2,
      address: 'off1host',
      checkIn: false,
      open: true,
    });
  });

  it('returns null for a malformed key', () => {
    expect(parseRsvpKey('e1.0.off1a.closed')).toBeNull();
    expect(parseRsvpKey('e1.off1a')).toBeNull();
    expect(parseRsvpKey('e1.x.off1a')).toBeNull();
  });
});

describe('own-writes helpers', () => {
  it('allows writing your own member doc', () => {
    expect(ownMemberDoc('off1me', 'off1me')).toBe('p.off1me');
  });

  it('refuses writing another member doc', () => {
    expect(() => ownMemberDoc('off1me', 'off1you')).toThrow('another member');
  });

  it('refuses writing another member RSVP', () => {
    expect(() => ownRsvpKey('off1me', 'e1', 0, 'off1you')).toThrow(
      'another member',
    );
    expect(ownRsvpKey('off1me', 'e1', 0, 'off1me')).toBe('e1.0.off1me');
  });

  it('refuses checking in another member', () => {
    expect(() => ownCheckInKey('off1me', 'e1', 0, 'off1you')).toThrow(
      'another member',
    );
    expect(ownCheckInKey('off1me', 'e1', 0, 'off1me')).toBe('e1.0.off1me.in');
  });

  it('lets only the host open their own check-in', () => {
    expect(() => ownCheckInOpenKey('off1me', 'e1', 0, 'off1host')).toThrow(
      'another member',
    );
    expect(ownCheckInOpenKey('off1host', 'e1', 0, 'off1host')).toBe(
      'e1.0.off1host.open',
    );
  });
});

describe('JSON values', () => {
  it('stores objects as text and reads them back', () => {
    const value = toJsonValue({ a: 1 });
    expect(value).toEqual({ kind: 'text', value: '{"a":1}' });
    expect(fromJsonValue(value)).toEqual({ a: 1 });
  });

  it('returns null for missing, non-text or invalid values', () => {
    expect(fromJsonValue(null)).toBeNull();
    expect(fromJsonValue({ kind: 'int', value: 1 })).toBeNull();
    expect(fromJsonValue({ kind: 'text', value: 'not json' })).toBeNull();
  });
});

describe('chat envelope', () => {
  it('round-trips an envelope', () => {
    const envelope = { v: 1 as const, text: 'hi', page: 12, chapter: '3' };
    expect(decodeChat(encodeChat(envelope))).toEqual(envelope);
  });

  it('shows non-JSON as plain text with no spoiler page', () => {
    expect(decodeChat('hello')).toEqual({ v: 1, text: 'hello', page: 0 });
  });

  it('shows an unknown version as plain text', () => {
    const body = '{"v":2,"text":"x","page":9}';
    expect(decodeChat(body)).toEqual({ v: 1, text: body, page: 0 });
  });

  it('shows valid JSON of the wrong shape as plain text', () => {
    expect(decodeChat('5')).toEqual({ v: 1, text: '5', page: 0 });
    expect(decodeChat('{"v":1,"text":"x"}')).toEqual({
      v: 1,
      text: '{"v":1,"text":"x"}',
      page: 0,
    });
  });
});

describe('isSpoiler', () => {
  it('flags only messages past the reader page', () => {
    expect(isSpoiler(51, 50)).toBe(true);
    expect(isSpoiler(50, 50)).toBe(false);
    expect(isSpoiler(49, 50)).toBe(false);
  });
});

describe('chat envelopes from 0.9.2', () => {
  it('keep the book and the spoiler flag, and ignore bad values', () => {
    expect(
      decodeChat(
        JSON.stringify({
          v: 1,
          text: 'x',
          page: 3,
          book: 'emma',
          spoiler: true,
        }),
      ),
    ).toEqual({
      v: 1,
      text: 'x',
      page: 3,
      book: 'emma',
      spoiler: true,
    });
    expect(
      decodeChat(
        JSON.stringify({ v: 1, text: 'x', page: 3, book: 7, spoiler: 'yes' }),
      ),
    ).toEqual({
      v: 1,
      text: 'x',
      page: 3,
    });
  });

  it('hide a message its sender flagged, or one from further on', () => {
    expect(hidesMessage({ page: 10, spoiler: true }, 100)).toBe(true);
    expect(hidesMessage({ page: 200, spoiler: false }, 100)).toBe(true);
    expect(hidesMessage({ page: 100, spoiler: false }, 100)).toBe(false);
  });
});
