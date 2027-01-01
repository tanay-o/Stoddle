// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  MAX_WAITING,
  clearedBook,
  suggestionProblem,
  suggestionsFromDocs,
} from '../../src/domain/bookSuggestions';
import { toJsonValue } from '../../src/domain/docs';
import type { BookMeta } from '../../src/domain/types';

const id = (n: number) => `01JGA0000000000000000000${String(n).padStart(2, '0')}`;
const book = (over: Partial<BookMeta> = {}): BookMeta => ({
  title: 'Emma',
  author: 'Jane Austen',
  totalPages: 474,
  wordsPerPage: 275,
  startDate: '2027-02-01',
  targetFinish: '2027-02-28',
  ...over,
});
const said = (n: number, at = n, over: Partial<BookMeta> = {}) => ({
  [id(n)]: toJsonValue({ book: book(over), at }),
});
const doc = (suggested: Record<string, unknown>, name = 'Ana') => ({
  profile: { name: { kind: 'text', value: name } },
  suggested,
});
const read = (
  members: { address: string; doc: unknown }[],
  room: unknown = {},
) => suggestionsFromDocs(room, members);

test("reads members' suggestions, oldest first, with who made them", () => {
  const found = read([
    { address: 'off1bo', doc: doc(said(2), 'Bo') },
    { address: 'off1ana', doc: doc(said(1)) },
  ]);
  expect(found.map(s => [s.id, s.by, s.name, s.state])).toEqual([
    [id(1), 'off1ana', 'Ana', 'waiting'],
    [id(2), 'off1bo', 'Bo', 'waiting'],
  ]);
  expect(found[0]!.book.title).toBe('Emma');
});

test('one that was added is no longer there, also when another admin declined it', () => {
  const members = [{ address: 'off1ana', doc: doc({ ...said(1), ...said(2) }) }];
  const room = {
    books: { [id(1)]: toJsonValue({ book: book(), addedAt: 5 }) },
    declined: {
      [id(1)]: { kind: 'int', value: 4 },
      [id(2)]: { kind: 'int', value: 4 },
    },
  };
  expect(read(members, room).map(s => [s.id, s.state])).toEqual([
    [id(2), 'declined'],
  ]);
});

test('anything unreadable, oversized or impossible is left out', () => {
  const bad = {
    main: toJsonValue({ book: book(), at: 1 }),
    [id(3)]: toJsonValue({ book: { title: 'Half' }, at: 1 }),
    [id(4)]: { kind: 'text', value: '{' },
    [id(5)]: toJsonValue({ book: book({ title: 'x'.repeat(500) }), at: 1 }),
    [id(6)]: toJsonValue({ book: book({ targetFinish: '2026-01-01' }), at: 1 }),
    [id(7)]: toJsonValue({ book: book({ totalPages: 1.5 }), at: 1 }),
    [id(8)]: toJsonValue({ book: book() }),
  };
  expect(read([{ address: 'off1ana', doc: doc(bad) }])).toEqual([]);
  expect(read([{ address: 'off1ana', doc: null }])).toEqual([]);
});

test('at most three wait for each member, the first three; declined ones do not count', () => {
  const many = Object.assign({}, ...[1, 2, 3, 4, 5].map(n => said(n)));
  const members = [{ address: 'off1ana', doc: doc(many) }];
  expect(MAX_WAITING).toBe(3);
  expect(read(members).map(s => s.id)).toEqual([id(1), id(2), id(3)]);
  const room = { declined: { [id(1)]: { kind: 'int', value: 1 } } };
  expect(
    read(members, room)
      .filter(s => s.state === 'waiting')
      .map(s => s.id),
  ).toEqual([id(2), id(3), id(4)]);
});

test('says why a book can not be suggested', () => {
  const waiting = read([{ address: 'off1ana', doc: doc(said(1)) }]);
  const persuasion = book({ title: 'Persuasion' });
  const circle = [{ id: 'main', book: persuasion }];
  const problem = (b: BookMeta, me = 'off1bo', all = waiting) =>
    suggestionProblem(b, me, circle, all);
  expect(problem(book({ title: 'PERSUASION' }))).toBe('ALREADY_HERE');
  expect(problem(book())).toBe('ALREADY_SUGGESTED');
  expect(problem(book({ title: 'Sanditon' }))).toBeNull();
  const three = read([
    { address: 'off1bo', doc: doc({ ...said(1), ...said(2), ...said(3) }) },
  ]);
  expect(problem(book({ title: 'Sanditon' }), 'off1bo', three)).toBe('TOO_MANY');
});

test('what is sent is trimmed, short enough to be read, and has a whole ISBN or none', () => {
  const sent = clearedBook({
    title: `  ${'long '.repeat(100)}`,
    author: ' Jane Austen ',
    isbn: '0-14-143958-0',
    totalPages: 10,
    startDate: '2027-02-01',
    targetFinish: '2027-02-02',
  });
  expect(sent.title.length).toBeLessThanOrEqual(200);
  expect(sent.author).toBe('Jane Austen');
  expect(sent.isbn).toBe('9780141439587');
  expect(
    read([{ address: 'off1ana', doc: doc({ [id(1)]: toJsonValue({ book: sent, at: 1 }) }) }]),
  ).toHaveLength(1);
});
