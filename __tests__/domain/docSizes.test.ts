// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  DOC_NEAR_BYTES,
  DOC_WHOLE_BYTES,
  docSizeLine,
  largestFirst,
} from '../../src/domain/docSizes';

test('documents are listed largest first, by name when they are the same size', () => {
  expect(
    largestFirst([
      { doc: 'room', bytes: 10 },
      { doc: 'rsvp', bytes: 300 },
      { doc: 'events', bytes: 10 },
    ]).map(d => d.doc),
  ).toEqual(['rsvp', 'events', 'room']);
});

test('a size says when it nears what a new member can still be sent, and when it is past it', () => {
  expect(docSizeLine({ doc: 'room', bytes: 1536 })).toBe('1.5 KiB');
  expect(docSizeLine({ doc: 'rsvp', bytes: DOC_NEAR_BYTES })).toBe('24.0 KiB');
  expect(docSizeLine({ doc: 'rsvp', bytes: DOC_NEAR_BYTES + 1024 })).toBe(
    '25.0 KiB, over 24',
  );
  expect(docSizeLine({ doc: 'rsvp', bytes: DOC_WHOLE_BYTES + 1024 })).toBe(
    '33.0 KiB, over 32: new members never get it',
  );
});
