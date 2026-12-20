// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  bookStory,
  busiestHours,
  depth,
  rhythmDays,
  rhythmHours,
  storyAxis,
} from '../../src/domain/readingStats';
import { NO_NOTES } from '../../src/domain/sessionNotes';
import {
  demoBookUsed,
  demoOriginal,
  demoOriginals,
  isDemoSession,
  withoutDemoAnswers,
  demoCircles,
  demoLoans,
  demoLibrary,
  demoStatsBook,
  demoMessaging,
  demoPeople,
} from '../../src/domain/demo';
import { filterPeople } from '../../src/domain/people';
import type { Person } from '../../src/domain/people';
import { toIsbn13 } from '../../src/domain/isbn';
import { isValidRating, readingTotals } from '../../src/domain/library';
import { readingDays } from '../../src/domain/readingCalendar';
import type { LibraryBook } from '../../src/domain/library';
import { isFeeling } from '../../src/domain/sessionNotes';
import {
  validateCircleBook,
  validateCircleInput,
  validateSession,
} from '../../src/domain/validate';

const NOW = Date.UTC(2026, 10, 17, 18, 0);
const ZONE = 'Asia/Kolkata';

describe('demo circles', () => {
  const circles = demoCircles(NOW, ZONE);

  test('the first is Dune by Frank Herbert, with a meetup ahead', () => {
    expect(circles[0].input).toMatchObject({
      title: 'Dune',
      author: 'Frank Herbert',
    });
    expect(circles[0].meetup?.startsAt).toBeGreaterThan(NOW);
  });

  test('the demo covers every kind of circle: paintings, and one for chat only (0.11.0)', () => {
    expect(
      circles.filter(c => c.input.background).length,
    ).toBeGreaterThanOrEqual(2);
    const chat = circles.find(c => c.input.noBook);
    expect(chat?.input.name).toBe('Thursday Chats');
    expect(chat?.input.background).toBeDefined();
    expect(chat?.sessions).toEqual([]);
  });

  test('every circle is valid', () => {
    for (const { input } of circles)
      expect(validateCircleInput(input)).toEqual([]);
  });

  test('sessions are valid, follow on page by page and end in the past', () => {
    for (const { input, sessions } of circles) {
      let page = 0;
      let last = 0;
      for (const session of sessions) {
        expect(validateSession(session, input.totalPages)).toEqual({
          ok: true,
          confirmFast: false,
        });
        expect(session.startPage).toBe(page);
        expect(session.endedAt).toBeLessThan(NOW);
        expect(session.endedAt).toBeGreaterThan(last);
        page = session.endPage;
        last = session.endedAt;
      }
    }
  });

  test('Dune has a reading day each of the last seven days', () => {
    const days = new Set(
      circles[0].sessions.map(s => Math.floor((NOW - s.endedAt) / 86_400_000)),
    );
    expect([...days].sort()).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });
});

describe('demo library', () => {
  const books = demoLibrary(NOW);
  const circles = demoCircles(NOW, ZONE);

  test('every pile has a book, and every book and circle book has a real ISBN', () => {
    expect(new Set(books.map(b => b.status))).toEqual(
      new Set(['reading', 'want', 'finished', 'dnf']),
    );
    const isbns = [
      ...books.map(b => b.isbn),
      // A chat-only circle has no book, so no ISBN (0.11.0).
      ...circles
        .filter(c => !c.input.noBook)
        .flatMap(c => [c.isbn, ...(c.more ?? []).map(m => m.isbn)]),
    ];
    for (const isbn of isbns) expect(toIsbn13(isbn)).toBe(isbn);
  });

  test('a finished book has a rating and a review, a stopped one its reason', () => {
    for (const book of books) {
      if (book.status === 'finished') {
        expect(isValidRating(book.finish!.rating)).toBe(true);
        expect(book.finish!.review).toBeTruthy();
        expect(book.sessions.at(-1)!.endPage).toBe(book.totalPages);
      }
      if (book.status === 'dnf') expect(book.stopped).toBeTruthy();
      if (book.status === 'want') expect(book.sessions).toEqual([]);
    }
  });

  test('sessions are valid and end in the past, some with notes', () => {
    for (const book of books)
      for (const { notes, ...session } of book.sessions) {
        expect(validateSession(session, book.totalPages).ok).toBe(true);
        expect(session.endedAt).toBeLessThan(NOW);
        if (notes) expect(isFeeling(notes.feeling)).toBe(true);
      }
    expect(books.some(b => b.sessions.some(s => s.notes?.quote))).toBe(true);
  });

  test('the Dune circle reads three books', () => {
    expect(circles[0].more!.map(b => b.title)).toEqual([
      'Dune Messiah',
      'Children of Dune',
    ]);
    for (const more of circles[0].more!)
      expect(validateCircleBook(more)).toEqual([]);
  });
});

describe('demo people', () => {
  const people = demoPeople(NOW);
  const DAY = 24 * 60 * 60 * 1000;

  test('at least two of each kind', () => {
    for (const kind of ['member', 'messaged', 'nearby'] as const)
      expect(people.filter(p => p.kind === kind).length).toBeGreaterThanOrEqual(
        2,
      );
  });

  test('met in the last 30 days, at different times', () => {
    for (const { at } of people) {
      expect(at).toBeLessThan(NOW);
      expect(at).toBeGreaterThanOrEqual(NOW - 30 * DAY);
    }
    expect(new Set(people.map(p => p.at)).size).toBe(people.length);
    const ats = people.map(p => p.at);
    expect(Math.max(...ats) - Math.min(...ats)).toBeGreaterThan(7 * DAY);
  });

  test('unique fake addresses, never a real-looking off1 one', () => {
    const addresses = people.map(p => p.address);
    expect(new Set(addresses).size).toBe(addresses.length);
    for (const address of addresses)
      expect(address.startsWith('off1')).toBe(false);
  });

  test('members and messaged have names; some strangers nearby do not', () => {
    for (const p of people.filter(x => x.kind !== 'nearby'))
      expect(p.name).toBeTruthy();
    expect(people.some(p => p.kind === 'nearby' && p.name === null)).toBe(true);
  });

  test('every People filter shows someone', () => {
    // As the store writes them: a member by name, a message time, a nearby time.
    const persons: Person[] = people.map(p => ({
      address: p.address,
      name: p.name,
      look: { symbol: null, colour: null },
      about: '',
      firstSeen: p.at,
      lastNear: p.kind === 'nearby' ? p.at : null,
      nearCount: p.kind === 'nearby' ? 1 : 0,
      lastMessage: p.kind === 'messaged' ? p.at : null,
    }));
    const members = new Set(
      people.filter(p => p.kind === 'member').map(p => p.address),
    );
    for (const filter of ['circles', 'messaged', 'nearby'] as const)
      expect(
        filterPeople(persons, filter, '', a => members.has(a)).length,
      ).toBeGreaterThan(0);
  });
});

describe('demoMessaging', () => {
  const m = demoMessaging(NOW);
  const circleNames = demoCircles(NOW, 'UTC').map(c => c.input.name);

  test('messaging covers unread, spoiler, reply, failed, every friend state, blocked and an empty circle', () => {
    const wren = m.directs.filter(d => d.peer === 'demo1wren');
    expect(wren).toHaveLength(8);
    expect(wren.some(d => d.spoiler)).toBe(true);
    expect(wren.some(d => d.quoteOf !== undefined)).toBe(true);
    expect(m.unreadFrom.demo1wren).toBe(2);
    const marlow = m.directs.filter(d => d.peer === 'demo1marlow');
    expect(marlow).toHaveLength(4);
    expect(marlow[marlow.length - 1].fromMe).toBe(true);
    expect(marlow.some(d => d.fromMe && d.status === 'failed')).toBe(true);
    expect(m.directs.filter(d => d.peer === 'demo1irulan')).toHaveLength(1);
    const arrakis = m.circleChats.filter(c => c.circle === 'Arrakis Readers');
    expect(arrakis.filter(c => c.book === 'main')).toHaveLength(5);
    expect(arrakis.some(c => c.page > 197)).toBe(true);
    expect(arrakis.some(c => c.replyTo !== undefined)).toBe(true);
    expect(arrakis.filter(c => c.book === null)).toHaveLength(3);
    expect(m.circleUnread['Arrakis Readers']).toBe(3);
    expect(m.circleUnread['Thursday Chats']).toBe(1);
    expect(m.circleChats.some(c => c.circle === 'Night Owls')).toBe(false);
    expect(new Set(m.friends.map(f => f.state))).toEqual(
      new Set(['active', 'pending_in', 'pending_out']),
    );
    const stilgar = m.friends.find(f => f.address === 'demo1stilgar')!;
    expect(stilgar.since + stilgar.days * 86_400_000).toBeLessThan(NOW);
    expect(m.blocked).toEqual(['demo1nearby3m9x']);
    expect(Object.keys(m.nearAgo).sort()).toEqual([
      'demo1nearby7k2q',
      'demo1tessa',
    ]);
  });

  test('no demo address looks like off1', () => {
    expect(JSON.stringify(m)).not.toMatch(/off1/);
  });

  test('every circle chat names a demo circle', () => {
    for (const c of m.circleChats) expect(circleNames).toContain(c.circle);
  });

  test('messages end in the past', () => {
    for (const at of [...m.directs, ...m.circleChats].map(x => x.at))
      expect(at).toBeLessThan(NOW);
  });
});

describe('demoLoans', () => {
  test('one loan in every state, on both sides, with demo addresses only', () => {
    const now = Date.UTC(2026, 11, 2);
    const ids = {
      Circe: 'c',
      Piranesi: 'p',
      'The Hobbit': 'h',
      Ulysses: 'u',
      borrowed: 'r',
    };
    const loans = demoLoans(now, ids);
    const seen = loans.map(l => `${l.role}:${l.state}`).sort();
    expect(seen).toEqual(
      [
        'borrower:active',
        'borrower:offered',
        'lender:active',
        'lender:giving_back',
        'lender:offered',
        'lender:returned',
      ].sort(),
    );
    expect(loans.every(l => l.peer.address?.startsWith('demo1'))).toBe(true);
    expect(loans.find(l => l.state === 'giving_back')?.extras).toBeTruthy();
    expect(
      loans.find(l => l.role === 'lender' && l.state === 'active'),
    ).toMatchObject({
      bookId: 'c',
      progress: { page: 120 },
    });
    expect(
      loans.find(l => l.role === 'borrower' && l.state === 'offered')?.bookId,
    ).toBe('');
  });
});

test('Me’s calendar has a running streak, broken ones, and days with two books (1.1)', () => {
  const all = [
    ...demoCircles(NOW, ZONE).map(c => ({ id: c.input.title, of: c.sessions })),
    ...demoLibrary(NOW).map(b => ({ id: b.title, of: b.sessions })),
    { id: 'Jane Eyre', of: demoStatsBook(NOW, ZONE).sessions },
  ].flatMap(({ id, of }) =>
    of.map((s, i) => ({
      ...s,
      id: `${id}${i}`,
      bookId: id,
      source: 'timer' as const,
      endedAt: s.endedAt ?? NOW,
    })),
  );
  const { streak } = readingTotals(all, NOW, ZONE);
  expect(streak).toBeGreaterThanOrEqual(5);
  const days = [...readingDays(all, ZONE)];
  expect(days.length).toBeGreaterThan(streak);
  expect(days.some(([, day]) => day.books.length >= 2)).toBe(true);
});

describe('the book with a story (1.1)', () => {
  const read = demoStatsBook(NOW, ZONE);
  const sessions = read.sessions.map((s, i) => ({
    ...s,
    id: `s${i}`,
    source: 'timer' as const,
    notes: s.notes ?? NO_NOTES,
  }));

  test('its sessions follow on page by page and end in the past', () => {
    sessions.forEach((s, i) => {
      expect(s.startPage).toBe(i === 0 ? 0 : sessions[i - 1]!.endPage);
      expect(s.endPage).toBeGreaterThan(s.startPage);
      expect(s.endPage).toBeLessThan(read.totalPages);
      expect(s.endedAt).toBeLessThan(NOW);
      if (i > 0) expect(s.endedAt).toBeGreaterThan(sessions[i - 1]!.endedAt);
      const { quotePage } = s.notes;
      if (quotePage !== null) {
        expect(quotePage).toBeGreaterThanOrEqual(s.startPage);
        expect(quotePage).toBeLessThanOrEqual(s.endPage);
      }
    });
  });

  test('it fills every part of Reading stats', () => {
    const d = depth(sessions, NOW, ZONE);
    expect(d.usual).not.toBeNull();
    expect(d.pace.every(p => p.pagesPerHour !== null)).toBe(true);
    expect(rhythmDays(sessions, NOW, ZONE).busiest).not.toBeNull();
    const hours = rhythmHours(sessions, NOW, ZONE);
    expect(busiestHours(hours.minutes)).not.toBeNull();
    // One runs past midnight.
    expect(hours.minutes[0]).toBeGreaterThan(0);
  });

  test('its story has joined sittings, feelings, quotes and days to finish in', () => {
    const book = {
      status: 'reading' as const,
      totalPages: read.totalPages,
      pageFloor: 0,
    };
    const story = bookStory(book, sessions, [], NOW, ZONE)!;
    expect(story.sittings.length).toBe(sessions.length - 1);
    expect(story.sittings.some(s => s.feelings.length > 0)).toBe(true);
    expect(story.sittings.some(s => s.quotes.length > 0)).toBe(true);
    expect(
      storyAxis(story.line, 'reading', story.finish, NOW, ZONE).band,
    ).not.toBeNull();
  });
});

describe('telling the demo’s books from the reader’s (1.1)', () => {
  const hobbit = demoOriginal({
    title: 'The Hobbit',
    author: 'J. R. R. Tolkien',
  })!;
  const book = {
    title: hobbit.title,
    author: hobbit.author,
    totalPages: hobbit.totalPages,
    status: hobbit.status,
    rating: hobbit.rating,
    review: hobbit.review,
    dnfReason: null,
    stoppedPage: null,
  } as LibraryBook;
  const use = (change: object) =>
    demoBookUsed({
      book,
      sessions: hobbit.sessions,
      words: [],
      reads: 0,
      elsewhere: false,
      ...change,
    });

  test('titles are known once each, and an untouched book is the demo’s', () => {
    const titles = demoOriginals().map(o => o.title);
    expect(new Set(titles).size).toBe(titles.length);
    expect(use({})).toBe(false);
  });

  test.each([
    ['a rating', { book: { ...book, rating: 3 } }],
    ['a review', { book: { ...book, review: 'Mine' } }],
    ['a move', { book: { ...book, status: 'want' } }],
    ['a page set', { book: { ...book, pageSet: 10 } }],
    ['a new title', { book: { ...book, title: 'Hobbit' } }],
    ['a session', { sessions: [{ startPage: 0, endPage: 5, minutes: 5 }] }],
    ['a word', { words: [{ word: 'burglar', meaning: null }] }],
    ['a second read', { reads: 1 }],
    ['a place elsewhere', { elsewhere: true }],
  ])('%s makes it the reader’s', (_what, change) => {
    expect(use(change)).toBe(true);
  });

  test('a note written on a demo session makes the session the reader’s', () => {
    const [session] = hobbit.sessions;
    expect(isDemoSession(hobbit, session!)).toBe(true);
    expect(
      isDemoSession(hobbit, {
        ...session!,
        notes: { ...NO_NOTES, note: 'Mine' },
      }),
    ).toBe(false);
  });

  test('only the demo’s own answers are taken off', () => {
    expect(withoutDemoAnswers({ ...book, rating: 3 })).toMatchObject({
      rating: 3,
      review: null,
    });
  });
});
