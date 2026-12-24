// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What the demo added before 1.2, kept only so that a phone which still has it can take it off again
 * and lose nothing of the reader's. Those demos wrote down which books they made, or nothing at all,
 * but not what was in them: that is told by comparing it with this. Never add to it.
 */
import type { BookStatus } from './library';
import { NO_NOTES } from './sessionNotes';
import type { SessionNotes } from './sessionNotes';

type OldSession = [
  startPage: number,
  endPage: number,
  minutes: number,
  notes?: Partial<SessionNotes>,
];

export interface OldDemoBook {
  title: string;
  author: string;
  /** Every page count it was left with. */
  pages: number[];
  status: BookStatus;
  rating?: number;
  review?: string;
  reason?: string;
  pageSet?: number;
  sessions?: OldSession[];
}

export const OLD_DEMO_BOOKS: readonly OldDemoBook[] = [
  {
    title: 'Dune',
    author: 'Frank Herbert',
    pages: [896],
    status: 'reading',
    sessions: [
      [0, 22, 35],
      [22, 53, 45],
      [53, 71, 25],
      [71, 111, 60],
      [111, 138, 40],
      [138, 173, 50],
      [173, 197, 30],
    ],
  },
  {
    title: 'Pride and Prejudice',
    author: 'Jane Austen',
    pages: [432],
    status: 'reading',
    pageSet: 30,
    sessions: [
      [0, 30, 40],
      [30, 55, 35],
      [30, 42, 18],
    ],
  },
  {
    title: 'The Left Hand of Darkness',
    author: 'Ursula K. Le Guin',
    pages: [304, 320],
    status: 'reading',
    sessions: [[0, 24, 35, { note: 'The ice, and the two of them on it.' }]],
  },
  {
    title: 'Project Hail Mary',
    author: 'Andy Weir',
    pages: [476],
    status: 'reading',
    sessions: [
      [
        0,
        34,
        45,
        {
          chapter: 'Chapter 1',
          feeling: 'gripped',
          note: 'Waking up with no memory is such a good hook.',
          quote: "What's two plus two?",
          quotePage: 1,
        },
      ],
      [
        34,
        75,
        50,
        {
          feeling: 'enjoying',
          note: 'The classroom flashbacks explain just enough.',
          quote: 'Good good good.',
          quotePage: 62,
        },
      ],
      [
        75,
        103,
        35,
        {
          chapter: 'Chapter 6',
          feeling: 'calm',
          note: 'I like how each experiment answers one thing.',
          quote: 'You are leaky space blob.',
          quotePage: 118,
        },
      ],
      [
        103,
        155,
        70,
        {
          chapter: 'Chapter 9',
          feeling: 'enjoying',
          note: 'Rocky changes the whole book.',
          quote: 'Fist my bump.',
          quotePage: 150,
        },
      ],
    ],
  },
  {
    title: 'The Hobbit',
    author: 'J. R. R. Tolkien',
    pages: [300],
    status: 'finished',
    rating: 4.5,
    review: 'Cosy and brave. The riddles in the dark are the best part.',
    sessions: [
      [0, 60, 80],
      [60, 135, 95],
      [135, 225, 110],
      [225, 300, 90],
    ],
  },
  {
    title: 'Circe',
    author: 'Madeline Miller',
    pages: [393],
    status: 'finished',
    rating: 5,
    review: 'Read it in a week. Gorgeous.',
    sessions: [
      [0, 80, 100],
      [80, 175, 110],
      [175, 285, 120],
      [285, 393, 115],
    ],
  },
  {
    title: 'Ulysses',
    author: 'James Joyce',
    pages: [783],
    status: 'dnf',
    reason: 'Lost the thread. Maybe with a guide next year.',
    sessions: [
      [0, 40, 70],
      [40, 75, 65],
    ],
  },
  { title: 'Piranesi', author: 'Susanna Clarke', pages: [272], status: 'want' },
  {
    title: 'Frankenstein',
    author: 'Mary Shelley',
    pages: [273, 0],
    status: 'want',
  },
  {
    title: 'Jane Eyre',
    author: 'Charlotte Brontë',
    pages: [578],
    status: 'reading',
    sessions: [
      [
        0,
        22,
        35,
        {
          feeling: 'enjoying',
          quote: 'There was no possibility of taking a walk that day.',
          quotePage: 9,
        },
      ],
      [22, 40, 30],
      [40, 52, 15],
      [52, 82, 52, { feeling: 'calm' }],
      [82, 108, 45, { feeling: 'gripped' }],
      [108, 128, 34],
      [128, 141, 16, { feeling: 'slow' }],
      [141, 175, 60],
      [175, 189, 18],
      [189, 205, 25, { feeling: 'enjoying' }],
      [205, 223, 30],
      [223, 234, 14],
      [234, 274, 75, { feeling: 'gripped', note: "Couldn't put it down." }],
      [
        274,
        295,
        36,
        { quote: 'I am no bird; and no net ensnares me.', quotePage: 293 },
      ],
      [295, 331, 62],
      [331, 354, 38, { feeling: 'enjoying' }],
    ],
  },
  {
    title: 'The Remains of the Day',
    author: 'Kazuo Ishiguro',
    pages: [245],
    status: 'reading',
  },
];

export const OLD_DEMO_CIRCLES: readonly string[] = [
  'Arrakis Readers',
  'Sunday Classics',
  'Night Owls',
  'Thursday Chats',
  'Hail Mary Crew',
];
export const OLD_DEMO_LIST_BOOKS: readonly string[] = [
  'Project Hail Mary',
  'The Hobbit',
];
const QUOTES: readonly { text: string; page: number | null }[] = [
  { text: 'Mr. Bennet replied that he had not.', page: 3 },
  { text: 'You have no compassion for my poor nerves.', page: null },
  {
    text: '“Is he married or single?”\n“Oh, single, my dear, to be sure! A single man of large fortune; four or five thousand a year.”',
    page: 4,
  },
];
const WORDS: readonly { word: string; meaning: string }[] = [
  { word: 'astrophage', meaning: 'the microbe eating the Sun' },
  { word: 'albedo', meaning: 'how much light a surface reflects' },
  { word: 'xenonite', meaning: "Rocky's building material" },
  { word: 'parsec', meaning: 'about 3.26 light years' },
  { word: 'spectrometer', meaning: 'splits light to read it' },
];
/** Where its copy of Pride and Prejudice came from. */
export const OLD_DEMO_CAME_FROM =
  'Second-hand, the market by the station. Someone wrote “read this twice” inside.';
/** The session it left waiting. */
export const OLD_DEMO_DRAFT = {
  thought: 'Rocky is the best part so far.',
  minutes: 18,
};

export const oldDemoBook = (book: {
  title: string;
  author: string;
}): OldDemoBook | undefined =>
  OLD_DEMO_BOOKS.find(o => o.title === book.title && o.author === book.author);

/** Until 1.2 its apostrophes were curly (’). They are the same words. */
const straight = <T>(value: T): T | string =>
  typeof value === 'string' ? value.replace(/’/g, "'") : value;
export const sameText = (a: unknown, b: unknown): boolean =>
  straight(a) === straight(b);

const sameNotes = (a: SessionNotes, b: SessionNotes) =>
  (Object.keys(NO_NOTES) as (keyof SessionNotes)[]).every(k =>
    sameText(a[k], b[k]),
  );

/** Whether a session is one it logged, unchanged. The first demos logged some without notes. */
export function isOldDemoSession(
  book: { title: string; author: string },
  session: {
    startPage: number;
    endPage: number;
    minutes: number;
    notes?: SessionNotes;
  },
): boolean {
  const given = session.notes ?? NO_NOTES;
  return (oldDemoBook(book)?.sessions ?? []).some(
    ([startPage, endPage, minutes, notes]) =>
      startPage === session.startPage &&
      endPage === session.endPage &&
      minutes === session.minutes &&
      (sameNotes(given, NO_NOTES) ||
        sameNotes(given, { ...NO_NOTES, ...notes })),
  );
}

export const isOldDemoQuote = (quote: {
  text: string;
  page: number | null;
}): boolean =>
  QUOTES.some(q => sameText(q.text, quote.text) && q.page === quote.page);

export const isOldDemoWord = (word: {
  word: string;
  meaning: string | null;
}): boolean =>
  WORDS.some(w => w.word === word.word && sameText(w.meaning, word.meaning));
