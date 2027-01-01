// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What the demo adds (rewritten for 1.2): as few books, people and messages as show every part of the
 * app once. One book, Pride and Prejudice, has nearly everything a book can have. Its words are long
 * out of copyright. `stores/demo.ts` adds it all and takes it off again; `DEMO_GUIDE` tells the reader
 * what there is and where.
 */
import { BACK_PAGE, FRONT_PAGE } from './pagePlace';
import type { BookDetails } from './bookLookup';
import { asLetters } from './profile';
import type { ProfileLook } from './profile';
import type { TextMark } from './bookPages';
import type { Stroke } from './drawing';
import type { PrintedSize } from './editionFacts';
import type { FriendState } from './friends';
import type { FinishAnswers } from './library';
import { fileNameOf, sizeOf } from './loanFiles';
import type { LentInside, LentPage, LoanFile, LoanFileKind } from './loanFiles';
import type { Loan } from './loans';
import type { NotifyTarget, Post } from './notify';
import type { Scheduled } from './reminders';
import { NO_NOTES } from './sessionNotes';
import type { SessionNotes } from './sessionNotes';
import type { Stuck } from './stuck';
import type { CircleInput } from './validate';
import { addDays, localDate, localTime } from './week';

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

/** The demo's goals, each only when the reader has none of its kind. */
export const DEMO_GOALS = { books: 24, authors: 7, days: 5, minutes: 30 };
export const DEMO_LIST = 'Summer reads';

export interface DemoSession {
  startPage: number;
  endPage: number;
  minutes: number;
  endedAt: number;
  notes?: SessionNotes;
}

const notes = (over: Partial<SessionNotes>): SessionNotes => ({
  ...NO_NOTES,
  ...over,
});

/** The book with nearly everything on it. */
export const DEMO_SHOWCASE = {
  title: 'Pride and Prejudice',
  author: 'Jane Austen',
  isbn: '9780141439518',
  totalPages: 432,
};
/** What is known about that edition, so its details and the shape of its 3D book show offline. */
export const DEMO_DETAILS: BookDetails = {
  publisher: 'Penguin Books',
  published: '1813',
  subjects: ['Fiction', 'Romance', 'Classic Literature'],
  description:
    'Elizabeth Bennet is sure she has the measure of proud Mr Darcy. Both have a good deal to learn.',
  series: null,
  edition: {
    publisher: 'Penguin Books',
    year: '2003',
    language: 'eng',
    format: 'Paperback',
    size: { height: 19.8, width: 12.9, thickness: 1.9 },
    translator: null,
    originalTitle: null,
  },
  fetchedAt: 0,
};
/** Another edition, joined into it already, so Edit book lists two ISBNs. */
export const DEMO_JOINED = { isbn: '9780199535569', pages: 333 };
/** The same book typed in again with another page count, so Shelf offers to merge the two. */
export const DEMO_DOUBLE_PAGES = 448;

/**
 * Six weeks of timed reading, for its story, the calendar and Reading stats: short, medium and long
 * sittings, mornings and late evenings, two minutes apart, one past midnight, a quiet week, and a
 * finish near enough to draw.
 */
export function demoSessions(now: number, timeZone: string): DemoSession[] {
  const today = localDate(now, timeZone);
  type Sat = [
    daysAgo: number,
    endedAt: string,
    pages: number,
    minutes: number,
    notes?: Partial<SessionNotes>,
  ];
  const sat: Sat[] = [
    [
      40,
      '21:30',
      22,
      35,
      {
        chapter: 'Chapter 1',
        feeling: 'enjoying',
        note: 'Mr. Bennet is funnier than I remembered.',
        quote: 'You have no compassion for my poor nerves.',
        quotePage: 7,
      },
    ],
    [38, '22:10', 18, 30],
    [36, '08:20', 12, 15],
    [
      33,
      '22:00',
      30,
      52,
      { feeling: 'calm', note: 'The ball is all looking and not saying.' },
    ],
    [31, '00:20', 26, 45, { feeling: 'gripped' }],
    [20, '21:40', 20, 34],
    [19, '08:15', 13, 16, { feeling: 'slow' }],
    [17, '22:05', 34, 60],
    [15, '21:20', 14, 18],
    [
      15,
      '21:50',
      16,
      25,
      {
        feeling: 'enjoying',
        quote:
          'There is a stubbornness about me that never can bear to be frightened at the will of others.',
        quotePage: 196,
      },
    ],
    [12, '21:30', 18, 30],
    [10, '08:25', 11, 14],
    [
      4,
      '22:30',
      40,
      75,
      { feeling: 'gripped', note: "Couldn't put it down after the letter." },
    ],
    [
      3,
      '21:45',
      21,
      36,
      {
        quote: 'Till this moment I never knew myself.',
        quotePage: 280,
        note: 'She was wrong about both of them.',
      },
    ],
    [2, '20:50', 36, 62],
    [1, '22:15', 23, 38, { feeling: 'enjoying' }],
  ];
  let page = 0;
  return sat.map(([daysAgo, endedAt, pages, minutes, given]) => {
    const [hour = 0, minute = 0] = endedAt.split(':').map(Number);
    const startPage = page;
    page += pages;
    return {
      startPage,
      endPage: page,
      minutes,
      endedAt: localTime(
        addDays(today, -daysAgo),
        hour * 60 + minute,
        timeZone,
      ),
      ...(given && { notes: notes(given) }),
    };
  });
}

/** After those its page was moved back, and it was read on from there. */
export const DEMO_PAGE_BACK = {
  page: 330,
  session: { startPage: 330, endPage: 341, minutes: 17 },
};

/** Quotes kept from scanned pages: one over two paragraphs, and one whose page wasn't read. */
export const DEMO_QUOTES: readonly { text: string; page: number | null }[] = [
  {
    text: '“Is he married or single?”\n“Oh, single, my dear, to be sure!”',
    page: 6,
  },
  {
    text: 'I could easily forgive his pride, if he had not mortified mine.',
    page: null,
  },
];

/** A quote still being typed, for the Drafts over the copy's quotes. */
export const DEMO_DRAFT_QUOTE = {
  text: 'She is tolerable, but not handsome',
  page: null,
};

export const DEMO_WORDS: readonly {
  word: string;
  meaning: string;
  page: number;
}[] = [
  { word: 'entail', meaning: 'who a house must pass to', page: 29 },
  { word: 'chaise', meaning: 'a light closed carriage', page: 5 },
  { word: 'solicitude', meaning: 'care, or worry, for someone', page: 38 },
  { word: 'phaeton', meaning: 'a low open carriage', page: 66 },
];

export const DEMO_COPY = {
  cameFrom:
    'The market by the station. Someone wrote “read this twice” inside.',
  condition: 'read',
} as const;

const OPENING =
  'It is a truth universally acknowledged, that a single man in possession of a good fortune, must be in want of a wife.\nHowever little known the feelings or views of such a man may be on his first entering a neighbourhood, this truth is so well fixed in the minds of the surrounding families, that he is considered as the rightful property of some one or other of their daughters.\n“My dear Mr. Bennet,” said his lady to him one day, “have you heard that Netherfield Park is let at last?”\nMr. Bennet replied that he had not.';
/** What is printed on the page the demo has a photo of. */
export const DEMO_PHOTO = {
  page: 8,
  text: 'Mr. Bennet was among the earliest of those who waited on Mr. Bingley. He had always intended to visit him, though to the last always assuring his wife that he should not go; and till the evening after the visit was paid she had no knowledge of it. It was then disclosed in the following manner. Observing his second daughter employed in trimming a hat, he suddenly addressed her with:\n“I hope Mr. Bingley will like it, Lizzy.”\n“We are not in a way to know what Mr. Bingley likes,” said her mother resentfully, “since we are not to visit.”',
};
const WRITTEN =
  'Read the letter twice on the train and missed my stop.\nAsk Wren if she trusted Wickham too.';

const marked = (
  text: string,
  words: string,
  colour: TextMark['colour'],
): TextMark => {
  const start = text.indexOf(words);
  return { start, end: start + words.length, colour };
};

export interface DemoPage {
  page: number;
  kind: 'printed' | 'written' | 'photo';
  text: string;
  marks: TextMark[];
  stuck: Stuck[];
  drawing: Stroke[];
  draft?: true;
}

/** A train and the stop it missed, under the words of the demo's written page. */
const DOODLE: Stroke[] = [
  {
    tool: 'highlighter',
    colour: 'yellow',
    points: [22, 178, 92, 178],
  },
  {
    tool: 'pen',
    colour: 'blue',
    points: [24, 150, 80, 150, 88, 158, 90, 170, 24, 170, 24, 150],
  },
  {
    tool: 'pen',
    colour: 'blue',
    points: [31, 155, 42, 155, 42, 162, 31, 162, 31, 155],
  },
  {
    tool: 'pen',
    colour: 'blue',
    points: [48, 155, 59, 155, 59, 162, 48, 162, 48, 155],
  },
  {
    tool: 'pen',
    colour: 'blue',
    points: [65, 155, 76, 155, 76, 162, 65, 162, 65, 155],
  },
  {
    tool: 'pen',
    colour: 'black',
    points: [36, 170, 33, 173, 36, 176, 39, 173, 36, 170],
  },
  {
    tool: 'pen',
    colour: 'black',
    points: [76, 170, 73, 173, 76, 176, 79, 173, 76, 170],
  },
  { tool: 'pen', colour: 'red', points: [100, 174, 100, 144] },
  { tool: 'pen', colour: 'red', points: [100, 144, 116, 149, 100, 154] },
];

/** A page of each kind, with every highlighter and everything that can be stuck on. */
export function demoPages(): DemoPage[] {
  return [
    {
      // Still being written, so it shows Put in the book.
      draft: true,
      page: 171,
      kind: 'written',
      text: 'Ask Jonah what he made of the letter.',
      marks: [],
      stuck: [],
      drawing: [],
    },
    {
      // At the front, where no page has a number.
      page: FRONT_PAGE,
      kind: 'written',
      text: 'For whoever reads this next. Start with the letters.',
      marks: [],
      stuck: [],
      drawing: [],
    },
    {
      // At the back, after the last page.
      page: BACK_PAGE,
      kind: 'written',
      text: 'Finished by the sea. Read it again in ten years.',
      marks: [],
      stuck: [],
      drawing: [],
    },
    {
      drawing: [],
      page: 5,
      kind: 'printed',
      text: OPENING,
      marks: [
        marked(OPENING, 'a truth universally acknowledged', 'yellow'),
        marked(OPENING, 'the rightful property', 'pink'),
        marked(OPENING, 'Netherfield Park', 'green'),
      ],
      stuck: [
        {
          id: 'demo-tab',
          item: { kind: 'tab', colour: 'neon-Pink' },
          side: 'right',
          at: 0.2,
        },
        {
          id: 'demo-strip',
          item: { kind: 'strip', colour: 'normal-Blue' },
          // Under the last line, so it hides no words.
          side: 'bottom',
          at: 0.93,
        },
      ],
    },
    {
      // Round the line worth finding again.
      drawing: [
        {
          tool: 'pen',
          colour: 'red',
          points: [
            20, 176, 60, 170, 120, 170, 156, 178, 150, 192, 90, 198, 30, 194,
            18, 184, 24, 174,
          ],
        },
      ],
      page: DEMO_PHOTO.page,
      kind: 'photo',
      text: '',
      marks: [],
      stuck: [
        {
          id: 'demo-photo-tab',
          item: { kind: 'tab', colour: 'glitter-Gold' },
          side: 'right',
          at: 0.45,
        },
      ],
    },
    {
      drawing: DOODLE,
      page: 280,
      kind: 'written',
      text: WRITTEN,
      marks: [marked(WRITTEN, 'missed my stop', 'blue')],
      stuck: [
        {
          id: 'demo-note',
          item: { kind: 'note', colour: 'normal-Yellow', shape: 'square' },
          // Over the edge, so it shows on the closed book too, without what is on it.
          x: 160,
          y: 218,
          text: 'Worth it!',
          drawing: SMILE,
        },
      ],
    },
  ];
}

/** The other books, one for each shelf and state the first can't show. */
export const DEMO_FINISHED = {
  title: 'Circe',
  author: 'Madeline Miller',
  isbn: '9780316556347',
  totalPages: 393,
  finish: { rating: 4.5, review: 'Read it in a week.' } as FinishAnswers,
};
export const DEMO_STOPPED = {
  title: 'Ulysses',
  author: 'James Joyce',
  isbn: '9780679722762',
  totalPages: 783,
  stopped: 'Lost the thread. Maybe with a guide next year.',
};
/** Its page count isn't known, so Edit book can scan its last page. */
export const DEMO_WAITING = {
  title: 'Frankenstein',
  author: 'Mary Shelley',
  isbn: '9780141439471',
  totalPages: 0,
};
/** A small, a large and a broad book, so Shelf shows them so. The last has no known size: its cover does. */
export const DEMO_SIZED: readonly {
  title: string;
  author: string;
  isbn: string;
  totalPages: number;
  size: PrintedSize | null;
}[] = [
  {
    title: 'Children of Dune',
    author: 'Frank Herbert',
    isbn: '9780441104024',
    totalPages: 408,
    size: { height: 17.5, width: 10.6, thickness: 2.9 },
  },
  {
    title: 'The Lorax',
    author: 'Dr. Seuss',
    isbn: '9780394823379',
    totalPages: 72,
    size: { height: 29, width: null, thickness: null },
  },
  {
    title: 'The Very Hungry Caterpillar',
    author: 'Eric Carle',
    isbn: '9780399226908',
    totalPages: 25,
    size: null,
  },
];
export const DEMO_BORROWED = {
  title: 'The Remains of the Day',
  author: 'Kazuo Ishiguro',
  isbn: '9780679731726',
  totalPages: 245,
};

/** Two sittings, a day apart. */
export const demoOtherSessions = (
  book: { totalPages: number },
  upTo: number,
  endedAt: number,
): DemoSession[] => {
  const half = Math.round(upTo / 2);
  return [
    { startPage: 0, endPage: half, minutes: half, endedAt: endedAt - DAY_MS },
    {
      startPage: half,
      endPage: Math.min(upTo, book.totalPages),
      minutes: upTo - half,
      endedAt,
    },
  ];
};

/** The session left waiting on the dial. */
export const DEMO_DRAFT = {
  minutes: 12,
  pages: 9,
  thought: 'Pemberley, at last.',
};

/** A circle that reads the first book, and one for chat alone. */
export function demoCircles(
  now: number,
  timeZone: string,
): { reading: CircleInput; chat: CircleInput } {
  const today = localDate(now, timeZone);
  return {
    reading: {
      name: 'Sunday Classics',
      background: 7,
      ...DEMO_SHOWCASE,
      startDate: addDays(today, -20),
      targetFinish: addDays(today, 14),
    },
    chat: {
      name: 'Thursday Chats',
      noBook: true,
      background: 6,
      title: '',
      author: '',
      totalPages: 0,
      startDate: '',
      targetFinish: '',
    },
  };
}

/** What the circle reads after it. */
export function demoNextBook(now: number, timeZone: string) {
  const today = localDate(now, timeZone);
  return {
    title: 'Persuasion',
    author: 'Jane Austen',
    isbn: '9780141439686',
    totalPages: 249,
    startDate: addDays(today, 15),
    targetFinish: addDays(today, 45),
  };
}

export function demoMeetup(now: number) {
  const startsAt = Math.ceil((now + 4 * DAY_MS) / HOUR_MS) * HOUR_MS;
  return {
    title: 'The last hundred pages',
    place: 'The café by the library',
    startsAt,
    endsAt: startsAt + 90 * 60_000,
  };
}

/** A book Wren suggests, which waits for the reader's answer (F18). */
export function demoSuggestion(now: number, timeZone: string) {
  const today = localDate(now, timeZone);
  return {
    title: 'The Old Man and the Sea',
    author: 'Ernest Hemingway',
    isbn: '9780684801223',
    totalPages: 127,
    startDate: addDays(today, 46),
    targetFinish: addDays(today, 60),
  };
}

/** A meetup somebody else plans, so it waits as news (2026-12-28). */
export function demoTheirMeetup(now: number) {
  const startsAt = Math.ceil((now + 9 * DAY_MS) / HOUR_MS) * HOUR_MS;
  return {
    title: 'Tea and first impressions',
    place: "Wren's kitchen",
    startsAt,
    endsAt: startsAt + 60 * 60_000,
    hostAddress: DEMO_WREN,
  };
}

/** The made-up people. No address looks like a real `off1…` one, and nothing is ever sent to them. */
export const DEMO_WREN = 'demo1wren';
export const DEMO_MARLOW = 'demo1marlow';
export const DEMO_ELINOR = 'demo1elinor';
export const DEMO_JONAH = 'demo1jonah';
export const DEMO_TESSA = 'demo1tessa';
export const DEMO_STRANGER = 'demo1nearby7k2q';

export interface DemoPerson {
  address: string;
  name: string | null;
  kind: 'member' | 'messaged' | 'nearby';
  at: number;
  /** Their picture, where it isn't their initials. */
  look?: ProfileLook;
}

export function demoPeople(now: number): DemoPerson[] {
  const ago = (days: number) => now - days * DAY_MS;
  return [
    { address: DEMO_ELINOR, name: 'Elinor', kind: 'member', at: ago(12) },
    { address: DEMO_JONAH, name: 'Jonah', kind: 'member', at: ago(19) },
    { address: DEMO_MARLOW, name: 'Marlow', kind: 'messaged', at: ago(3) },
    {
      address: DEMO_WREN,
      name: 'Wren',
      kind: 'messaged',
      at: ago(0.2),
      look: { symbol: 'owl', colour: 'buckram' },
    },
    {
      address: DEMO_TESSA,
      name: 'Tessa',
      kind: 'nearby',
      at: ago(1),
      look: { symbol: asLetters('TES'), colour: 'plum' },
    },
    { address: DEMO_STRANGER, name: null, kind: 'nearby', at: ago(2) },
  ];
}

/** Each state a friend can be in, one by one: friends, run out, asking you, and asked by you. */
export function demoFriends(
  now: number,
): { address: string; state: FriendState; days: number; since: number }[] {
  const ago = (days: number) => now - days * DAY_MS;
  return [
    { address: DEMO_WREN, state: 'active', days: 30, since: ago(6) },
    { address: DEMO_JONAH, state: 'active', days: 30, since: ago(40) },
    { address: DEMO_TESSA, state: 'pending_in', days: 30, since: ago(1) },
    { address: DEMO_ELINOR, state: 'pending_out', days: 30, since: ago(2) },
  ];
}

/** One of the demo's made-up people, whom nothing is ever sent to. */
export const isDemoPerson = (address: string): boolean =>
  address.startsWith('demo1');

export interface DemoMessage {
  /** A person's conversation, or one of the demo's circles. */
  to: 'demo1wren' | 'demo1marlow' | 'reading' | 'chat';
  /** Null for the reader's own. */
  from: string | null;
  text: string;
  at: number;
  /** The page the sender was on, in the circle's book chat. */
  page?: number;
  /** The one before it, quoted. */
  replies?: boolean;
  spoiler?: boolean;
  failed?: boolean;
  /** Still on this phone, so Take back shows. */
  waiting?: boolean;
  unread?: boolean;
}

/**
 * Eight messages: a quote, a spoiler, one that didn't send and one that waits among people, and in the
 * circles a reply,
 * one past the reader's page, and one in a circle with no book. Three are unread.
 */
export function demoMessages(now: number): DemoMessage[] {
  const ago = (hours: number) => now - hours * HOUR_MS;
  return [
    {
      to: DEMO_WREN,
      from: DEMO_WREN,
      text: 'Is Ulysses worth it?',
      at: ago(30),
    },
    {
      to: DEMO_WREN,
      from: null,
      text: 'Keep it as long as you like.',
      at: ago(29),
      replies: true,
    },
    {
      to: DEMO_WREN,
      from: DEMO_WREN,
      text: 'It ends on the word yes.',
      at: ago(5),
      spoiler: true,
      unread: true,
    },
    {
      to: DEMO_MARLOW,
      from: null,
      text: 'Bring Circe on Sunday?',
      at: ago(50),
      failed: true,
    },
    {
      to: DEMO_MARLOW,
      from: null,
      text: 'Or lend it to Wren first.',
      at: ago(49),
      waiting: true,
    },
    {
      to: 'reading',
      from: DEMO_ELINOR,
      text: 'Mrs. Bennet is a delight.',
      at: ago(26),
      page: 20,
    },
    {
      to: 'reading',
      from: DEMO_JONAH,
      text: 'Wait for the last chapter.',
      at: ago(8),
      page: 425,
      replies: true,
      unread: true,
    },
    {
      to: 'chat',
      from: DEMO_MARLOW,
      text: 'What is everyone reading this week?',
      at: ago(3),
      unread: true,
    },
  ];
}

const NOTIFY_FROM_MS = 5_000;
const NOTIFY_EVERY_MS = 4_000;

/**
 * One notification of each of the four kinds, a few seconds apart, in the app's own words. Their ids
 * start `demo:`, so the app's own scheduling leaves them alone.
 */
export function demoNotifications(
  now: number,
  meetup: NotifyTarget | null,
): Scheduled[] {
  const posts: [string, Omit<Post, 'id'>][] = [
    [
      'message',
      {
        channel: 'messages',
        title: 'Wren',
        body: 'Spoiler',
        threadId: DEMO_WREN,
        target: { type: 'person', address: DEMO_WREN },
      },
    ],
    [
      'friend',
      {
        channel: 'requests',
        title: 'Tessa',
        body: 'Would like to be friends',
        threadId: 'requests',
        target: { type: 'person', address: DEMO_TESSA },
      },
    ],
    [
      'meetup',
      {
        channel: 'meetups',
        title: 'The last hundred pages',
        body: 'In 1 hour · The café by the library · Sunday Classics',
        threadId: 'meetups',
        target: meetup ?? { type: 'log' },
      },
    ],
    [
      'reading',
      {
        channel: 'reminder',
        title: 'A quiet moment to read',
        body: 'Pick up where you left off.',
        threadId: 'reading',
        target: { type: 'log' },
      },
    ],
  ];
  return posts.map(([id, post], i) => ({
    ...post,
    id: `demo:${id}`,
    at: now + NOTIFY_FROM_MS + i * NOTIFY_EVERY_MS,
  }));
}

/** The phone's own ids of the demo's books. */
export interface DemoBookIds {
  showcase: string;
  finished: string;
  stopped: string;
  waiting: string;
  borrowed: string;
}

/** A loan in every state, on both sides. Demo addresses never send. */
export function demoLoans(now: number, ids: DemoBookIds): Loan[] {
  const ago = (days: number) => now - days * DAY_MS;
  const loan = (
    id: string,
    bookId: string,
    role: Loan['role'],
    [address, name]: [string, string],
    book: { title: string; author: string; isbn: string; totalPages: number },
    rest: Pick<Loan, 'state' | 'createdAt'> & Partial<Loan>,
  ): Loan => ({
    id: `demo-loan-${id}`,
    bookId,
    role,
    peer: { address, name, emoji: '', colour: '' },
    edition: {
      isbn: book.isbn,
      title: book.title,
      author: book.author,
      totalPages: book.totalPages,
      published: null,
      publisher: null,
      coverId: null,
    },
    profileId: '',
    returnBy: null,
    progress: null,
    progressAt: null,
    extras: null,
    coverFileId: null,
    restored: false,
    closedAt: null,
    ...rest,
  });
  return [
    // What Jonah left is inside the 3D book, among the reader's own pages.
    loan('back', ids.showcase, 'lender', [DEMO_JONAH, 'Jonah'], DEMO_SHOWCASE, {
      state: 'returned',
      extras: {
        rating: 5,
        review: 'Funnier than anyone told me.',
        quotes: [
          {
            text: 'For what do we live, but to make sport for our neighbours, and laugh at them in our turn?',
            page: 350,
          },
        ],
        words: [
          {
            word: 'countenance',
            meaning: 'a face, and what it shows',
            page: 58,
          },
        ],
        notes: ['Read the letters aloud.'],
      },
      // So lending it again offers What earlier readers left.
      pass: { later: true, name: true },
      peerFiles: true,
      createdAt: ago(120),
      closedAt: ago(60),
    }),
    loan(
      'coming-back',
      ids.finished,
      'lender',
      [DEMO_MARLOW, 'Marlow'],
      DEMO_FINISHED,
      {
        state: 'giving_back',
        progress: {
          page: DEMO_FINISHED.totalPages,
          totalPages: DEMO_FINISHED.totalPages,
          status: 'finished',
          lastReadAt: ago(3),
        },
        progressAt: ago(3),
        extras: {
          rating: 5,
          words: [
            { word: 'loom', meaning: 'a frame for weaving cloth', page: 204 },
          ],
          notes: ['I want the island.'],
          ask: true,
        },
        // One of its pages never gets here, so its place stays empty.
        pagesBack: 3,
        peerFiles: true,
        createdAt: ago(50),
      },
    ),
    loan('lent', ids.stopped, 'lender', [DEMO_WREN, 'Wren'], DEMO_STOPPED, {
      state: 'active',
      returnBy: now + 40 * DAY_MS,
      progress: {
        page: 210,
        totalPages: DEMO_STOPPED.totalPages,
        status: 'reading',
        lastReadAt: ago(2),
      },
      progressAt: ago(2),
      peerFiles: true,
      createdAt: ago(10),
    }),
    loan(
      'offered',
      ids.waiting,
      'lender',
      [DEMO_MARLOW, 'Marlow'],
      DEMO_WAITING,
      { state: 'offered', createdAt: ago(1) },
    ),
    loan(
      'offer',
      '',
      'borrower',
      [DEMO_WREN, 'Wren'],
      {
        title: 'Klara and the Sun',
        author: 'Kazuo Ishiguro',
        isbn: '9780593318171',
        totalPages: 303,
      },
      {
        state: 'offered',
        returnBy: now + 90 * DAY_MS,
        createdAt: now,
        coming: { files: 4, bytes: 285_000 },
      },
    ),
    loan(
      'borrowed',
      ids.borrowed,
      'borrower',
      [DEMO_JONAH, 'Jonah'],
      DEMO_BORROWED,
      {
        state: 'active',
        peerFiles: true,
        returnBy: now + 30 * DAY_MS,
        createdAt: ago(10),
      },
    ),
  ];
}

/** On the demo's sticky note, under its words, in the note's own points. */
const SMILE: Stroke[] = [
  {
    tool: 'pen',
    colour: 'red',
    points: [
      60, 62, 48, 66, 42, 78, 46, 91, 58, 97, 71, 93, 77, 81, 73, 68, 60, 62,
    ],
  },
  { tool: 'pen', colour: 'red', points: [54, 75, 54.5, 75] },
  { tool: 'pen', colour: 'red', points: [66, 75, 66.5, 75] },
  { tool: 'pen', colour: 'red', points: [51, 84, 59, 90, 68, 84] },
];

/** The page Jonah left in Pride and Prejudice when it came back. */
export const DEMO_LEFT_PAGE: DemoPage = {
  page: 58,
  kind: 'written',
  text: 'I laughed at this one on the bus. You will too.',
  marks: [],
  stuck: [],
  drawing: [
    {
      tool: 'pen',
      colour: 'green',
      points: [30, 150, 50, 166, 80, 166, 100, 150],
    },
    { tool: 'pen', colour: 'green', points: [48, 132, 48.5, 132] },
    { tool: 'pen', colour: 'green', points: [82, 132, 82.5, 132] },
  ],
};

const demoLentPage = (
  id: string,
  page: number,
  text: string,
  earlier: LentPage['earlier'],
): string =>
  JSON.stringify({
    id,
    page,
    kind: 'written',
    text,
    marks: [],
    stuck: [
      {
        id: `${id}-tab`,
        item: { kind: 'tab', colour: 'normal-Blue' },
        side: 'right',
        at: page < 100 ? 0.3 : 0.6,
      },
    ],
    drawing: [],
    photo: null,
    earlier,
  } satisfies LentPage);

/** What went with the loan to Wren, and what came with the one from Jonah. Nothing is sent. */
export function demoLoanFiles(): LoanFile[] {
  const file = (
    loan: 'lent' | 'borrowed' | 'coming-back',
    kind: LoanFileKind,
    rest: Pick<LoanFile, 'label' | 'body' | 'done' | 'place'> &
      Partial<Pick<LoanFile, 'size'>>,
    pageId?: string,
  ): LoanFile => {
    const loanId = `demo-loan-${loan}`;
    return {
      loanId,
      name: fileNameOf(loanId, kind, pageId),
      way: loan === 'lent' ? 'out' : 'in',
      kind,
      size: sizeOf(rest.body),
      ...rest,
    };
  };
  const page = (
    id: string,
    text: string,
    at: number,
    earlier: LentPage['earlier'],
  ) =>
    file(
      'borrowed',
      'page',
      {
        label: '',
        done: true,
        place: 5,
        body: demoLentPage(id, at, text, earlier),
      },
      id,
    );
  return [
    file('lent', 'front', {
      label: 'Front',
      body: '',
      done: true,
      place: 0,
      size: 94_000,
    }),
    file('lent', 'inside', {
      label: 'Quotes',
      body: '',
      done: true,
      place: 3,
      size: 900,
    }),
    file(
      'lent',
      'page',
      {
        label: 'Page 42',
        body: demoLentPage('d1', 42, 'Start here if you get lost.', null),
        done: false,
        place: 5,
      },
      'd1',
    ),
    file('borrowed', 'inside', {
      label: '',
      done: true,
      place: 3,
      body: JSON.stringify({
        condition: 'read',
        quotes: [],
        words: [
          { word: 'dignity', meaning: 'calm, whatever happens', page: 33 },
        ],
      } satisfies LentInside),
    }),
    page('d2', 'Read this part slowly.', 60, null),
    ...[
      demoLentPage('d4', 88, 'The best chapter so far.', null),
      demoLentPage('d5', 171, 'Read this one by the sea.', null),
    ].map((body, i) =>
      file(
        'coming-back',
        'left',
        { label: '', done: false, place: 5, body },
        `d${i + 4}`,
      ),
    ),
    page('d3', 'I cried here. No shame in it.', 201, { name: null }),
  ];
}

/** What the demo adds, said before it is added. */
export const DEMO_ADDS =
  'Adds eight books and a double, two circles, eight messages and six people, so you can try everything. Nothing is sent to anyone, and it all comes off again.';

/** What there is to try, and where (Settings → What the demo shows). */
export const DEMO_GUIDE: readonly {
  header: string;
  rows: readonly { title: string; subtitle: string }[];
}[] = [
  {
    header: 'On Shelf',
    rows: [
      {
        title: 'Pride and Prejudice',
        subtitle:
          'Nearly everything is on this one: six weeks of reading, quotes, words and thoughts. Tap the round button to put your own copy’s cover on, turn it in 3D, then tap the pages to open it.',
      },
      {
        title: 'Inside it',
        subtitle:
          'A scanned page, a photo of one and a handwritten one, with highlights, drawings, a sticky note with writing on it, tabs and a strip, among what Jonah left. A quote and a word are pages too. Tap + to add your own: write, draw, add stickers, then say where it goes. One page is at the front, one at the back, and one is a draft: put it in the book when it is done.',
      },
      {
        title: 'Books of every size',
        subtitle:
          'On Want to read, a pocket book, a large picture book and a broad one stand side by side at their own size. No library says how large the last one is, so it is as tall as most books, or a little less, in the shape of its cover. Their covers need the internet.',
      },
      {
        title: 'Your copy',
        subtitle:
          'Tap the 3D book. Tap Quotes or Words to pick which are pages in it, or to finish a draft quote, and Edit for its photos.',
      },
      {
        title: 'Photos still missing',
        subtitle:
          'Frankenstein, Circe and Ulysses are yours, with no photos yet. Open one and tap the small camera beside it.',
      },
      {
        title: 'The same book twice',
        subtitle: 'Shelf offers to merge the two. Every session is kept.',
      },
      {
        title: 'Two ISBNs, one book',
        subtitle:
          'Another edition is joined into Pride and Prejudice: Edit book lists both ISBNs. To join one yourself, paste a list with a book you have, tap it, then Join with my copy.',
      },
      {
        title: 'A session waiting',
        subtitle: 'Twelve minutes on the dial. Save it, or discard it.',
      },
      {
        title: 'Frankenstein',
        subtitle:
          'Its page count is missing: scan the last page from Edit book.',
      },
      {
        title: 'Circe and Ulysses',
        subtitle:
          'One finished with a rating, one put down with the reason. Both are on the list Summer reads.',
      },
    ],
  },
  {
    header: 'Lending',
    rows: [
      {
        title: 'Every step of a loan',
        subtitle:
          'Ulysses is with Wren, Circe is on its way back, Frankenstein is offered to Marlow, and The Remains of the Day is borrowed from Jonah. Wren offers you a book too.',
      },
      {
        title: 'How far it is',
        subtitle:
          'Tap Ulysses on Lent, then See how far it is: a page is still to go to Wren, who is out of reach. In Messages, Wren’s offer says how much comes with it.',
      },
      {
        title: 'What came back',
        subtitle:
          'On Circe, tap I have it back. Marlow left things in it: untick what you don’t want, then put the rest in the book.',
      },
      {
        title: 'Borrowed',
        subtitle:
          'The Remains of the Day is on Borrowed, just above Lent. It is Jonah’s copy, so its cover stays as it is.',
      },
      {
        title: 'What goes with a book',
        subtitle:
          'Ulysses shows what has reached Wren. Open Jonah’s copy to see what came with it. Lend Pride and Prejudice to pick pages, quotes and words to send.',
      },
    ],
  },
  {
    header: 'Circles and messages',
    rows: [
      {
        title: 'Sunday Classics',
        subtitle:
          'Reads Pride and Prejudice, with a book after it, a meetup, a shared quote, and a message from past your page.',
      },
      {
        title: 'A suggested book',
        subtitle:
          'Wren suggests The Old Man and the Sea to Sunday Classics. Add it, change it first or decline it, on the circle’s page or in Notifications.',
      },
      {
        title: 'Thursday Chats',
        subtitle: 'A circle with no book, only a chat.',
      },
      {
        title: 'The friends bar',
        subtitle:
          'On Messages, the ring round a face shows what they wait for. Wren has a book and a message, Marlow a book, Tessa a request. Tap one and answer with the buttons or a swipe.',
      },
      {
        title: 'Messages',
        subtitle:
          "A spoiler from Wren, and two to Marlow: one didn't send, and one waits, so you can take it back. These people are made up, so nobody answers.",
      },
      {
        title: 'People',
        subtitle:
          'A friend, one whose time ran out, one asking you, one you asked, and a blocked phone.',
      },
    ],
  },
  {
    header: 'On Me',
    rows: [
      {
        title: 'Your calendar and stats',
        subtitle:
          'Made-up reading counts here until you remove the demo. It earns no Bloom.',
      },
    ],
  },
  {
    header: 'A few seconds later',
    rows: [
      {
        title: 'Four notifications',
        subtitle:
          "One of each kind, only if you've already allowed notifications.",
      },
      {
        title: 'Covers',
        subtitle:
          'They come one by one if internet lookups are on, and Circe gets a second cover to open.',
      },
    ],
  },
  {
    header: 'The new setup',
    rows: [
      {
        title: 'Take setup again',
        subtitle:
          'In Settings → Help. Pick Keep my profile to see every page: nothing about your profile changes until the end.',
      },
      {
        title: 'Your picture',
        subtitle:
          'In setup, choose text or an emoji, then drag the colour round. On Messages, Wren wears an emoji and Tessa has letters of their own.',
      },
    ],
  },
];
