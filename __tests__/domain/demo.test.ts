// SPDX-License-Identifier: AGPL-3.0-or-later
import { placeOf } from '../../src/domain/pagePlace';
import { readDrawing } from '../../src/domain/drawing';
import {
  readFileName,
  readInside,
  readLentPage,
} from '../../src/domain/loanFiles';
import {
  DEMO_ADDS,
  DEMO_BORROWED,
  DEMO_FINISHED,
  DEMO_GUIDE,
  DEMO_PAGE_BACK,
  DEMO_SHOWCASE,
  DEMO_STOPPED,
  DEMO_WAITING,
  demoCircles,
  demoFriends,
  demoLoans,
  demoMeetup,
  demoMessages,
  demoNextBook,
  demoNotifications,
  demoOtherSessions,
  DEMO_LEFT_PAGE,
  demoLoanFiles,
  demoPages,
  demoPeople,
  demoSessions,
} from '../../src/domain/demo';
import {
  HIGHLIGHTERS,
  PAGE_KINDS,
  pageFits,
  readMarks,
  readStuck,
} from '../../src/domain/bookPages';
import { friendState } from '../../src/domain/friends';
import { toIsbn13 } from '../../src/domain/isbn';
import { isValidRating, readingTotals } from '../../src/domain/library';
import { filterPeople } from '../../src/domain/people';
import type { Person } from '../../src/domain/people';
import { readingDays } from '../../src/domain/readingCalendar';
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
  validateCircleBook,
  validateCircleInput,
} from '../../src/domain/validate';

const NOW = Date.UTC(2026, 10, 17, 18, 0);
const ZONE = 'Asia/Kolkata';

test('both circles are valid, one with a book and one for chat only, each with a painting', () => {
  const { reading, chat } = demoCircles(NOW, ZONE);
  expect(validateCircleInput(reading)).toEqual([]);
  expect(validateCircleInput(chat)).toEqual([]);
  expect(chat.noBook).toBe(true);
  expect(reading.background).toBeDefined();
  expect(chat.background).toBeDefined();
  expect(validateCircleBook(demoNextBook(NOW, ZONE))).toEqual([]);
  expect(demoMeetup(NOW).startsAt).toBeGreaterThan(NOW);
});

test('every book has a real ISBN, so its cover can be found', () => {
  for (const { isbn } of [
    DEMO_SHOWCASE,
    DEMO_FINISHED,
    DEMO_STOPPED,
    DEMO_WAITING,
    DEMO_BORROWED,
    demoNextBook(NOW, ZONE),
  ])
    expect(toIsbn13(isbn)).toBe(isbn);
  expect(isValidRating(DEMO_FINISHED.finish.rating!)).toBe(true);
});

test('its pages are of every kind, with every highlighter and thing to stick on, as saved', () => {
  const pages = demoPages();
  expect(new Set(pages.map(p => p.kind))).toEqual(new Set(PAGE_KINDS));
  expect(new Set(pages.flatMap(p => p.marks.map(m => m.colour)))).toEqual(
    new Set(HIGHLIGHTERS),
  );
  expect(new Set(pages.flatMap(p => p.stuck.map(s => s.item.kind)))).toEqual(
    new Set(['note', 'tab', 'strip']),
  );
  for (const { page, text, marks, stuck, drawing } of [
    ...pages,
    DEMO_LEFT_PAGE,
  ]) {
    expect(readDrawing(drawing)).toEqual(drawing);
    expect(
      placeOf(page) !== 'page' || pageFits(page, DEMO_SHOWCASE.totalPages),
    ).toBe(true);
    // Nothing is moved or dropped when it is read back.
    expect(readMarks(marks, text)).toEqual(marks);
    expect(readStuck(stuck)).toEqual(stuck);
  }
});

test('Me has a running streak, broken ones, and a day with two books', () => {
  const all = [
    ...demoSessions(NOW, ZONE).map(s => ({ ...s, bookId: 'a' })),
    { ...DEMO_PAGE_BACK.session, endedAt: NOW - 7_200_000, bookId: 'a' },
    ...demoOtherSessions(DEMO_STOPPED, 75, NOW - 15 * 86_400_000).map(s => ({
      ...s,
      bookId: 'b',
    })),
  ].map((s, i) => ({ ...s, id: `${i}`, source: 'timer' as const }));
  const { streak } = readingTotals(all, NOW, ZONE);
  expect(streak).toBeGreaterThanOrEqual(5);
  const days = [...readingDays(all, ZONE)];
  expect(days.length).toBeGreaterThan(streak);
  expect(days.some(([, day]) => day.books.length >= 2)).toBe(true);
});

describe('the book with a story (1.1)', () => {
  const read = DEMO_SHOWCASE;
  const sessions = demoSessions(NOW, ZONE).map((s, i) => ({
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

describe('the made-up people', () => {
  const people = demoPeople(NOW);

  test('unique addresses, never like a real one, met lately', () => {
    const addresses = people.map(p => p.address);
    expect(new Set(addresses).size).toBe(addresses.length);
    for (const { address, at } of people) {
      expect(address).toMatch(/^demo1/);
      expect(at).toBeLessThan(NOW);
      expect(at).toBeGreaterThan(NOW - 30 * 86_400_000);
    }
  });

  test('every People filter shows someone', () => {
    const rows = people.map(
      ({ address, name, kind, at }): Person =>
        ({
          address,
          name,
          lastNear: kind === 'nearby' ? at : null,
          nearCount: kind === 'nearby' ? 1 : 0,
          lastMessage: kind === 'messaged' ? at : null,
        } as Person),
    );
    const members = people.filter(p => p.kind === 'member').map(p => p.address);
    for (const filter of ['circles', 'messaged', 'nearby'] as const)
      expect(
        filterPeople(rows, filter, '', a => members.includes(a)).length,
      ).toBeGreaterThan(0);
  });

  test('friends in every state, one whose time ran out', () => {
    const friends = demoFriends(NOW);
    expect(new Set(friends.map(f => f.state))).toEqual(
      new Set(['active', 'pending_in', 'pending_out']),
    );
    const lapsed = friends.filter(
      f =>
        f.state === 'active' &&
        friendState(
          { ...f, lapsesAt: f.since + f.days * 86_400_000 } as never,
          NOW,
        ) === 'lapsed',
    );
    expect(lapsed).toHaveLength(1);
  });

  test('eight messages show every kind once, from known people', () => {
    const messages = demoMessages(NOW);
    expect(messages).toHaveLength(8);
    for (const only of ['spoiler', 'failed', 'waiting'] as const)
      expect(messages.filter(m => m[only])).toHaveLength(1);
    expect(messages.some(m => m.replies)).toBe(true);
    expect(messages.some(m => (m.page ?? 0) > DEMO_PAGE_BACK.page)).toBe(true);
    expect(messages.filter(m => m.unread)).toHaveLength(3);
    const known = [null, ...people.map(p => p.address)];
    for (const { from, at } of messages) {
      expect(known).toContain(from);
      expect(at).toBeLessThan(NOW);
    }
  });

  test('a loan in every state, on both sides', () => {
    const ids = {
      showcase: 'a',
      finished: 'b',
      stopped: 'c',
      waiting: 'd',
      borrowed: 'e',
    };
    const loans = demoLoans(NOW, ids);
    expect(loans.map(l => `${l.role} ${l.state}`).sort()).toEqual([
      'borrower active',
      'borrower offered',
      'lender active',
      'lender giving_back',
      'lender offered',
      'lender returned',
    ]);
    expect(new Set(loans.map(l => l.id)).size).toBe(loans.length);
    for (const { id, peer } of loans) {
      expect(id).toMatch(/^demo-loan-/);
      expect(peer.address).toMatch(/^demo1/);
    }
    // One book is never on two open loans.
    const open = loans.filter(l => l.state !== 'returned' && l.bookId);
    expect(new Set(open.map(l => l.bookId)).size).toBe(open.length);
  });
});

test('four notifications, one of each kind, a few seconds apart', () => {
  const all = demoNotifications(NOW, null);
  expect(all.map(n => n.channel)).toEqual([
    'messages',
    'requests',
    'meetups',
    'reminder',
  ]);
  expect(all.every(n => n.id.startsWith('demo:') && n.at > NOW)).toBe(true);
  expect(new Set(all.map(n => n.at)).size).toBe(all.length);
});

test('the guide names every book and circle the demo adds', () => {
  const said = JSON.stringify(DEMO_GUIDE);
  const { reading, chat } = demoCircles(NOW, ZONE);
  for (const name of [
    DEMO_SHOWCASE.title,
    DEMO_FINISHED.title,
    DEMO_STOPPED.title,
    DEMO_WAITING.title,
    DEMO_BORROWED.title,
    reading.name,
    chat.name,
  ])
    expect(said).toContain(name);
  expect(DEMO_ADDS).toContain('eight messages');
});

test('what goes with its loans can be read, and belongs to a loan', () => {
  const ids = {
    showcase: 'a',
    finished: 'b',
    stopped: 'c',
    waiting: 'd',
    borrowed: 'e',
  };
  const loans = demoLoans(NOW, ids).map(l => l.id);
  for (const { loanId, name, kind, body } of demoLoanFiles()) {
    expect(loans).toContain(loanId);
    expect(readFileName(name)).toMatchObject({ loanId, kind });
    if (body && (kind === 'page' || kind === 'left'))
      expect(readLentPage(body)).not.toBeNull();
    if (body && kind === 'inside') expect(readInside(body)).not.toBeNull();
  }
});
