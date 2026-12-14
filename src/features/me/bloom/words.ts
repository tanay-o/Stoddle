// SPDX-License-Identifier: AGPL-3.0-or-later
/** The Bloom pages' words: the ways to earn, and what a ledger row says. */
import { RULES } from '../../../domain/bloom';
import type { BloomRow } from '../../../domain/bloom';
import { TIER_NAMES } from '../../../domain/unlocks';
import { useCircles } from '../../../stores/circles';
import { useLibrary } from '../../../stores/library';
import { useUnlocks } from '../../../stores/unlocks';

export const BLOOM_FOOTER =
  "Bloom stays on this phone. It can't be bought, sent or traded.";

export interface Way {
  title: string;
  amount: number;
}

export const READING: Way[] = [
  { title: 'Adding a book with an ISBN scan', amount: RULES.reading.scan },
  {
    title: 'Reaching 25%, 50% and 75% of a book (each)',
    amount: RULES.reading.quarter,
  },
  { title: 'Finishing a book', amount: RULES.reading.finish },
  {
    title: 'A 7-day reading streak, then every 7 more days',
    amount: RULES.reading.streak,
  },
  { title: 'Checking in at a meetup', amount: RULES.reading.meetup },
];

/** Everyday actions: with `kind` and `perDay`, the Bloom screen counts what is left today. */
export const EVERYDAY: (Way & {
  kind?: BloomRow['kind'];
  perDay?: number;
  note?: string;
})[] = [
  {
    title: 'Opening the app on a new day',
    amount: RULES.open.amount,
    kind: 'open',
    perDay: RULES.open.perDay,
  },
  {
    title: 'Saving a reading session',
    amount: RULES.log.amount,
    kind: 'log',
    perDay: RULES.log.perDay,
  },
  {
    title: 'Reading with the timer, every 10 minutes',
    amount: RULES.timed.amount,
    note: `up to ${RULES.timed.amountPerDay} a day`,
  },
  {
    title: 'Chat messages',
    amount: RULES.chat.amount,
    kind: 'chat',
    perDay: RULES.chat.perDay,
  },
  {
    title: 'Meeting someone new nearby',
    amount: RULES.nearby.amount,
    kind: 'nearby',
    perDay: RULES.nearby.perDay,
  },
  {
    title: 'Rating or reviewing a finished book',
    amount: RULES.rate.amount,
    note: 'once per read',
  },
  {
    title: 'Creating a circle',
    amount: RULES.circleCreate.amount,
    note: 'once per circle',
  },
  {
    title: 'Joining a circle',
    amount: RULES.circleJoin.amount,
    note: 'once per circle',
  },
  {
    title: 'Adding a book you read before',
    amount: RULES.import.amount,
    note: `up to ${RULES.import.perBatch} for an import`,
  },
  { title: 'Setting your picture', amount: RULES.picture.amount, note: 'once' },
  {
    title: 'Writing your About line',
    amount: RULES.about.amount,
    note: 'once',
  },
  {
    title: 'Arranging the dial for the first time',
    amount: RULES.dial.amount,
    note: 'once',
  },
  {
    title: 'Earning a new dial gem',
    amount: RULES.gem.amount,
    note: 'once per gem',
  },
];

const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

export interface Words {
  title(bookId: string | null): string;
  circle(id: string | null): string;
  unlockTier(key: string): string | null;
}

/** What a ledger row says, in plain words. */
export function wording(row: BloomRow, words: Words): string {
  const book = words.title(row.ref);
  switch (row.kind) {
    case 'welcome':
      return 'Welcome';
    case 'token':
      return `Moved from an unlock token for ${book}`;
    case 'unlock': {
      const tier = words.unlockTier(row.key);
      return `Unlocked ${tier ? `a ${tier} cover` : 'a cover'} of ${book}`;
    }
    case 'reading': {
      const milestone = row.key.split(':').slice(3).join(':');
      if (milestone === 'scan') return `Started ${book}`;
      if (milestone === 'finish') return `Finished ${book}`;
      if (milestone.startsWith('streak:'))
        return `A reading streak, with ${book}`;
      if (milestone.startsWith('meetup:'))
        return `Checked in at a meetup, reading ${book}`;
      return `Reached ${milestone.slice(1)}% of ${book}`;
    }
    case 'open':
      return 'Opened the app';
    case 'log':
      return 'Saved a reading session';
    case 'timed':
      return 'Read with the timer';
    case 'rate':
      return `Rated ${book}`;
    case 'chat':
      return 'Sent a chat message';
    case 'circleCreate':
      return `Created ${words.circle(row.ref)}`;
    case 'circleJoin':
      return `Joined ${words.circle(row.ref)}`;
    case 'nearby':
      return 'Met someone new nearby';
    case 'import':
      return `Added ${book}, read before`;
    case 'picture':
      return 'Set your picture';
    case 'about':
      return 'Wrote your About line';
    case 'dial':
      return 'Arranged your dial';
    case 'gem':
      return `Earned the ${capital(row.ref ?? '')} gem`;
    case 'demo':
      // 0 Bloom: never shown in the history.
      return '';
  }
}

/** The names a ledger row's words need, from the library, circles and covers. */
export function useBloomWords(): Words {
  const books = useLibrary(state => state.books);
  const unlocks = useUnlocks(state => state.unlocks);
  const circles = useCircles(state => state.circles);
  return {
    title: id => books.find(b => b.id === id)?.title ?? 'a book',
    circle: id => circles.find(c => c.id === id)?.name || 'a circle',
    unlockTier: key => {
      const [, bookId, coverId] = key.split(':');
      const found = unlocks.find(
        u => u.bookId === bookId && String(u.coverId) === coverId,
      );
      return found?.tier ? TIER_NAMES[found.tier] : null;
    },
  };
}

/** The ways to earn the Bloom page shows before View more: the ones that pay the most. */
export const TOP_WAYS: Way[] = [
  READING[2]!,
  READING[3]!,
  READING[4]!,
  READING[1]!,
];
