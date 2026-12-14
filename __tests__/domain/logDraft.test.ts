// SPDX-License-Identifier: AGPL-3.0-or-later
import { parseDraft } from '../../src/domain/logDraft';
import type { LogDraft } from '../../src/domain/logDraft';

const draft: LogDraft = {
  v: 1,
  bookId: 'b1',
  startPage: 120,
  endPage: 142,
  minutes: 14,
  quote: 'In a hole',
  quotePage: '1',
  thought: 'Cosy',
  tab: 'quotes',
};

test('a saved draft comes back as it was', () => {
  expect(parseDraft(JSON.stringify(draft))).toEqual(draft);
});

test('nothing saved, broken text or another version gives none', () => {
  expect(parseDraft(null)).toBeNull();
  expect(parseDraft('null')).toBeNull();
  expect(parseDraft('{')).toBeNull();
  expect(parseDraft(JSON.stringify({ ...draft, v: 2 }))).toBeNull();
});

test('a field of the wrong kind gives none', () => {
  expect(parseDraft(JSON.stringify({ ...draft, endPage: '142' }))).toBeNull();
  expect(parseDraft(JSON.stringify({ ...draft, tab: 'pages' }))).toBeNull();
  expect(
    parseDraft(JSON.stringify({ ...draft, quote: undefined })),
  ).toBeNull();
});
