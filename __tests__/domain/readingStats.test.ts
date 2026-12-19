// SPDX-License-Identifier: AGPL-3.0-or-later
import type { BookRead, LibraryBook } from '../../src/domain/library';
import { NO_NOTES } from '../../src/domain/sessionNotes';
import type { SessionNotes } from '../../src/domain/sessionNotes';
import {
  bookStory,
  busiestHours,
  depth,
  finishRange,
  nearestSitting,
  rhythmDays,
  rhythmHours,
  sittings,
  storyAxis,
  thisRead,
} from '../../src/domain/readingStats';
import type { NotedSession } from '../../src/domain/readingStats';

const TZ = 'UTC';
const MIN = 60_000;
const DAY = 86_400_000;
/** Wednesday 16 December 2026, noon. */
const NOW = Date.UTC(2026, 11, 16, 12);
const at = (d: number, h = 12, min = 0) => Date.UTC(2026, 11, d, h, min);

let nextId = 0;
const timed = (
  startPage: number,
  endPage: number,
  minutes: number,
  endedAt: number,
  notes: Partial<SessionNotes> = {},
): NotedSession => ({
  id: `s${nextId++}`,
  startPage,
  endPage,
  minutes,
  endedAt,
  source: 'timer',
  notes: { ...NO_NOTES, ...notes },
});
const typed = (...args: Parameters<typeof timed>): NotedSession => ({
  ...timed(...args),
  source: 'manual',
});

const book = (over: Partial<LibraryBook> = {}): LibraryBook => ({
  id: 'b1',
  isbn: null,
  title: 'Middlemarch',
  author: 'George Eliot',
  totalPages: 400,
  binding: null,
  status: 'reading',
  addedAt: at(1),
  finishedAt: null,
  pageFloor: 0,
  startedAt: at(1),
  rating: null,
  review: null,
  stoppedPage: null,
  dnfReason: null,
  importKey: null,
  ...over,
});

const read = (finishedAt: number, over: Partial<BookRead> = {}): BookRead => ({
  startedAt: null,
  finishedAt,
  stoppedPage: null,
  rating: null,
  review: null,
  reason: null,
  ...over,
});

describe('sittings', () => {
  it('joins timed sessions 9 minutes apart', () => {
    const [only, ...rest] = sittings([
      timed(0, 10, 20, at(10, 20, 0)),
      timed(10, 18, 15, at(10, 20, 24)),
    ]);
    expect(rest).toEqual([]);
    expect(only).toMatchObject({
      startedAt: at(10, 19, 40),
      endedAt: at(10, 20, 24),
      minutes: 35,
      pages: 18,
      startPage: 0,
      endPage: 18,
    });
  });

  it('keeps timed sessions 10 minutes apart as two', () => {
    expect(
      sittings([
        timed(0, 10, 20, at(10, 20, 0)),
        timed(10, 18, 15, at(10, 20, 25)),
      ]),
    ).toHaveLength(2);
  });

  it('never joins typed sessions, which are stamped when saved', () => {
    expect(
      sittings([typed(0, 10, 30, at(10, 20)), typed(10, 30, 40, at(10, 20, 1))]),
    ).toHaveLength(2);
  });

  it('puts them in time order, whatever order they come in', () => {
    const list = sittings([
      timed(10, 20, 20, at(11)),
      timed(0, 10, 20, at(10)),
    ]);
    expect(list.map(s => s.endPage)).toEqual([10, 20]);
  });

  it('keeps the feelings and quotes of every session in it', () => {
    const [only] = sittings([
      timed(0, 10, 20, at(10, 20, 0), { feeling: 'calm' }),
      timed(10, 18, 15, at(10, 20, 20), { feeling: 'gripped', quote: 'Q' }),
    ]);
    expect(only).toMatchObject({ feelings: ['calm', 'gripped'], quotes: ['Q'] });
  });
});

describe('rhythmDays', () => {
  it('adds minutes by weekday, Monday first, typed sessions too', () => {
    const days = rhythmDays(
      [
        typed(0, 10, 30, at(14)), // Monday
        timed(10, 20, 20, at(7)), // Monday
        timed(20, 30, 45, at(13)), // Sunday
      ],
      NOW,
      TZ,
    );
    expect(days.minutes).toEqual([50, 0, 0, 0, 0, 0, 45]);
    expect(days.busiest).toBe(0);
  });

  it('counts a session past midnight on the day it ended', () => {
    const { minutes } = rhythmDays([timed(0, 9, 40, at(15, 0, 20))], NOW, TZ);
    expect(minutes[1]).toBe(40); // Tuesday
    expect(minutes[0]).toBe(0);
  });

  it('follows the time zone', () => {
    const { minutes } = rhythmDays(
      [timed(0, 9, 30, at(14, 20))],
      NOW,
      'Asia/Kolkata',
    );
    expect(minutes[1]).toBe(30); // 01:30 on Tuesday there
  });

  it('looks at the last 84 days only, today included', () => {
    const { minutes } = rhythmDays(
      [typed(0, 5, 10, NOW - 83 * DAY), typed(0, 5, 99, NOW - 84 * DAY)],
      NOW,
      TZ,
    );
    expect(minutes.reduce((a, b) => a + b, 0)).toBe(10);
  });

  it('has no busiest day before three days read', () => {
    const two = [typed(0, 5, 10, at(14)), typed(5, 9, 10, at(15))];
    expect(rhythmDays(two, NOW, TZ).busiest).toBeNull();
    expect(
      rhythmDays([...two, typed(9, 12, 30, at(16, 9))], NOW, TZ).busiest,
    ).toBe(2);
  });
});

describe('rhythmHours', () => {
  it('spreads a session over the hours it ran through, across midnight', () => {
    const { minutes } = rhythmHours([timed(0, 9, 100, at(15, 0, 30))], NOW, TZ);
    expect(minutes[22]).toBe(10);
    expect(minutes[23]).toBe(60);
    expect(minutes[0]).toBe(30);
    expect(minutes.reduce((a, b) => a + b, 0)).toBe(100);
  });

  it('puts a session ending on the hour in the hour before', () => {
    const { minutes } = rhythmHours([timed(0, 9, 30, at(15, 22))], NOW, TZ);
    expect(minutes[21]).toBe(30);
    expect(minutes[22]).toBe(0);
  });

  it('leaves typed sessions out', () => {
    const hours = rhythmHours([typed(0, 9, 30, at(15, 22))], NOW, TZ);
    expect(hours.minutes.every(m => m === 0)).toBe(true);
    expect(hours.enough).toBe(false);
  });

  it('works in a half-hour time zone', () => {
    const { minutes } = rhythmHours(
      [timed(0, 9, 60, at(15, 12))],
      NOW,
      'Asia/Kolkata',
    );
    expect([minutes[16], minutes[17]]).toEqual([30, 30]);
  });

  it('skips the hour lost when the clocks go forward', () => {
    // New York, 8 March 2026: 01:59 is followed by 03:00.
    const end = Date.UTC(2026, 2, 8, 7, 30); // 03:30 there
    const { minutes } = rhythmHours(
      [timed(0, 9, 60, end)],
      end + DAY,
      'America/New_York',
    );
    expect([minutes[1], minutes[2], minutes[3]]).toEqual([30, 0, 30]);
  });

  it('is enough from three timed sessions', () => {
    const three = [13, 14, 15].map(d => timed(0, 9, 30, at(d, 22)));
    expect(rhythmHours(three.slice(1), NOW, TZ).enough).toBe(false);
    expect(rhythmHours(three, NOW, TZ).enough).toBe(true);
  });
});

describe('busiestHours', () => {
  const hours = (over: Record<number, number>) =>
    Array.from({ length: 24 }, (_, h) => over[h] ?? 0);

  it('finds the fewest hours in a row that hold half your reading', () => {
    expect(busiestHours(hours({ 8: 20, 21: 30, 22: 30, 23: 5 }))).toEqual({
      from: 21,
      to: 23,
    });
  });

  it('goes over midnight', () => {
    expect(busiestHours(hours({ 23: 30, 0: 30, 12: 40 }))).toEqual({
      from: 23,
      to: 1,
    });
  });

  it('finds none when reading is spread through the day, or there is none', () => {
    expect(busiestHours(Array(24).fill(10))).toBeNull();
    expect(busiestHours(Array(24).fill(0))).toBeNull();
  });
});

describe('depth', () => {
  it('gives the usual and the longest sitting', () => {
    const d = depth(
      [
        timed(0, 10, 10, at(10)),
        timed(10, 30, 30, at(11)),
        timed(30, 99, 110, at(12)),
      ],
      NOW,
      TZ,
    );
    expect(d).toMatchObject({ usual: 30, longest: 110 });
  });

  it('needs three sittings for a usual one', () => {
    const d = depth(
      [timed(0, 10, 10, at(10)), timed(10, 30, 30, at(11))],
      NOW,
      TZ,
    );
    expect(d).toMatchObject({ usual: null, longest: 30 });
  });

  it('leaves typed sessions out', () => {
    const d = depth(
      [10, 11, 12].map(n => typed(0, 50, 60, at(n))),
      NOW,
      TZ,
    );
    expect(d).toMatchObject({ usual: null, longest: null });
    expect(d.pace.every(p => p.pagesPerHour === null)).toBe(true);
  });

  it('puts 19 minutes in short, 20 and 45 in medium, 46 in long', () => {
    const of = (minutes: number, pages: number) =>
      [10, 11, 12].map(n => timed(0, pages, minutes, at(n)));
    const paceOf = (minutes: number) =>
      depth(of(minutes, 10), NOW, TZ)
        .pace.filter(p => p.pagesPerHour !== null)
        .map(p => p.length);
    expect(paceOf(19)).toEqual(['short']);
    expect(paceOf(20)).toEqual(['medium']);
    expect(paceOf(45)).toEqual(['medium']);
    expect(paceOf(46)).toEqual(['long']);
  });

  it('gives the middle pace of a length, from three sittings', () => {
    const list = [
      timed(0, 10, 30, at(10)), // 20 an hour
      timed(0, 20, 30, at(11)), // 40
      timed(0, 40, 30, at(12)), // 80
    ];
    expect(depth(list, NOW, TZ).pace[1]).toEqual({
      length: 'medium',
      pagesPerHour: 40,
    });
    expect(depth(list.slice(1), NOW, TZ).pace[1]!.pagesPerHour).toBeNull();
  });

  it('leaves sittings under 5 minutes out of the pace, as Speed does', () => {
    const list = [10, 11, 12].map(n => timed(0, 10, 4, at(n)));
    expect(depth(list, NOW, TZ).pace[0]!.pagesPerHour).toBeNull();
  });
});

describe('thisRead', () => {
  const first = typed(0, 400, 60, at(3));
  const second = typed(0, 50, 60, at(10));

  it('is every session of a book read once', () => {
    expect(thisRead(book(), [first, second], [])).toEqual([first, second]);
  });

  it('starts after the last finish', () => {
    expect(thisRead(book(), [first, second], [read(at(4))])).toEqual([second]);
  });

  it('keeps going through a book you stopped and took up again', () => {
    const stopped = read(at(4), { stoppedPage: 120 });
    expect(thisRead(book(), [first, second], [stopped])).toHaveLength(2);
  });

  it('is empty when you have just started again', () => {
    expect(thisRead(book(), [first], [read(at(4))])).toEqual([]);
  });

  it('is your last read for a book you are not reading', () => {
    expect(
      thisRead(book({ status: 'want' }), [first], [read(at(4))]),
    ).toEqual([first]);
  });
});

describe('finishRange', () => {
  // 70 pages in the last 7 days, 35 the 7 before: 10 and 5 pages a day.
  const steady = [
    typed(0, 35, 60, NOW - 10 * DAY),
    typed(35, 105, 90, NOW - 2 * DAY),
  ];

  it('runs from your faster weeks to your slower ones', () => {
    // 295 left: 30 days at 10 a day, 59 at 5 a day.
    expect(finishRange(book(), steady, [], NOW, TZ)).toEqual({
      from: '2027-01-15',
      to: '2027-02-13',
      openEnded: false,
    });
  });

  it('needs two weeks with reading', () => {
    expect(finishRange(book(), steady.slice(1), [], NOW, TZ)).toBeNull();
  });

  it('passes over weeks without reading, but still holds the projected finish', () => {
    const gap = [
      typed(0, 70, 60, NOW - 24 * DAY),
      typed(70, 140, 60, NOW - 2 * DAY),
    ];
    // 260 left: 26 days at 10 a day; the 14-day pace of 5 gives 52.
    expect(finishRange(book(), gap, [], NOW, TZ)).toEqual({
      from: '2027-01-11',
      to: '2027-02-06',
      openEnded: false,
    });
  });

  it('does not count pages past the page you moved back to', () => {
    const wrong = [
      typed(0, 35, 60, NOW - 10 * DAY),
      typed(35, 390, 60, NOW - 3 * DAY),
    ];
    const moved = book({ pageSet: 70, pageSetAt: NOW - 2 * DAY });
    // 35 pages in each week: 5 a day, 330 left.
    expect(finishRange(moved, wrong, [], NOW, TZ)).toEqual({
      from: '2027-02-20',
      to: '2027-02-20',
      openEnded: false,
    });
  });

  it('is open ended when the later date is over a year away', () => {
    const slow = [
      typed(0, 2, 60, NOW - 10 * DAY),
      typed(2, 72, 90, NOW - 2 * DAY),
    ];
    expect(finishRange(book(), slow, [], NOW, TZ)).toMatchObject({
      openEnded: true,
    });
  });

  it('is none for a book not being read, read to the end, or of unknown length', () => {
    expect(
      finishRange(book({ status: 'finished' }), steady, [], NOW, TZ),
    ).toBeNull();
    expect(
      finishRange(book({ totalPages: 105 }), steady, [], NOW, TZ),
    ).toBeNull();
    expect(
      finishRange(book({ totalPages: 0 }), steady, [], NOW, TZ),
    ).toBeNull();
  });
});

describe('bookStory', () => {
  const sessions = [
    timed(0, 30, 40, at(10, 20)),
    timed(30, 70, 50, at(12, 21), { feeling: 'gripped' }),
  ];

  it('draws the page from where the first sitting began to where each ended', () => {
    const story = bookStory(book(), sessions, [], NOW, TZ)!;
    expect(story.line).toEqual([
      { at: at(10, 19, 20), page: 0 },
      { at: at(10, 20), page: 30 },
      { at: at(12, 21), page: 70 },
    ]);
    expect(story.sittings).toHaveLength(2);
    expect(story.pages).toBe(400);
  });

  it('marks a quote kept on its own on the sitting it was kept in', () => {
    const quote = (text: string, createdAt: number) => ({
      id: text,
      bookId: 'b',
      text,
      page: null,
      createdAt,
    });
    const story = bookStory(book(), sessions, [], NOW, TZ, [
      quote('during', at(12, 20, 30)),
      quote('before a pause', at(10, 19)),
      quote('another day', at(11, 12)),
      quote('after the last', at(13)),
    ])!;
    expect(story.sittings.map(s => s.quotes)).toEqual([
      ['before a pause'],
      ['during'],
    ]);
  });

  it('drops where you moved your page back', () => {
    const moved = book({ pageSet: 20, pageSetAt: at(13) });
    expect(bookStory(moved, sessions, [], NOW, TZ)!.line.at(-1)).toEqual({
      at: at(13),
      page: 20,
    });
  });

  it('leaves out the page 0 a new read starts with', () => {
    const again = book({ pageSet: 0, pageSetAt: at(9) });
    expect(
      bookStory(again, sessions, [read(at(8))], NOW, TZ)!.line,
    ).toHaveLength(3);
  });

  it('is none with fewer than two sessions in this read', () => {
    expect(bookStory(book(), sessions.slice(1), [], NOW, TZ)).toBeNull();
    expect(bookStory(book(), sessions, [read(at(11))], NOW, TZ)).toBeNull();
  });

  it('measures a book of unknown length by the furthest page', () => {
    expect(
      bookStory(book({ totalPages: 0 }), sessions, [], NOW, TZ)!.pages,
    ).toBe(70);
  });
});

describe('storyAxis', () => {
  const line = [
    { at: NOW - 10 * DAY, page: 0 },
    { at: NOW - 2 * DAY, page: 80 },
  ];

  it('runs to today for a book you are reading', () => {
    expect(storyAxis(line, 'reading', null, NOW, TZ)).toEqual({
      from: NOW - 10 * DAY,
      to: NOW,
      band: null,
    });
  });

  it('ends at the last sitting for any other book', () => {
    expect(storyAxis(line, 'finished', null, NOW, TZ).to).toBe(NOW - 2 * DAY);
  });

  it('makes room for the days you may finish in', () => {
    const axis = storyAxis(
      line,
      'reading',
      { from: '2026-12-18', to: '2026-12-20', openEnded: false },
      NOW,
      TZ,
    );
    expect(axis.to).toBe(at(20, 12));
    expect(axis.band).toEqual({ from: at(18, 12), to: at(20, 12) });
  });

  it('never gives the days ahead more room than the days behind', () => {
    const range = { from: '2026-12-18', to: '2027-06-01', openEnded: false };
    const axis = storyAxis(line, 'reading', range, NOW, TZ);
    expect(axis.to).toBe(NOW + 10 * DAY);
    expect(axis.band).toEqual({ from: at(18, 12), to: NOW + 10 * DAY });
    const far = { from: '2027-03-01', to: '2027-06-01', openEnded: false };
    expect(storyAxis(line, 'reading', far, NOW, TZ)).toEqual({
      from: NOW - 10 * DAY,
      to: NOW,
      band: null,
    });
  });

  it('is never of no width', () => {
    const one = [{ at: NOW, page: 1 }];
    const axis = storyAxis(one, 'finished', null, NOW, TZ);
    expect(axis.to - axis.from).toBeGreaterThanOrEqual(MIN);
  });
});

describe('nearestSitting', () => {
  const list = sittings([10, 12, 15].map(d => timed(0, 9, 30, at(d))));

  it('finds the sitting that ended closest to a moment', () => {
    expect(nearestSitting(list, at(10, 20))).toBe(0);
    expect(nearestSitting(list, at(13))).toBe(1);
    expect(nearestSitting(list, at(14))).toBe(2);
  });

  it('gives the first or last one past either end', () => {
    expect(nearestSitting(list, at(1))).toBe(0);
    expect(nearestSitting(list, at(30))).toBe(2);
  });
});
