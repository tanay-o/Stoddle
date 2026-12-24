// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The walkthroughs (spec F10): a basic one after onboarding, one for each tab or
 * screen on its first visit, and one for each milestone. This file holds the catalogue and the
 * rule that picks the one due on a screen; the store keeps what's seen and the overlay draws it.
 */
import { localDate } from './week';

export type WalkthroughId =
  | 'basics'
  | 'circles'
  | 'messages'
  | 'events'
  | 'me'
  | 'book'
  | 'circle'
  | 'firstBook'
  | 'firstSession'
  | 'firstBloom'
  | 'firstFriend'
  | 'gemHold';

export type MilestoneKey =
  | 'firstBook'
  | 'firstSession'
  | 'firstBloom'
  | 'firstFriend'
  | 'gemHold';

export type WalkthroughScreen =
  | 'LogHome'
  | 'CirclesList'
  | 'MessagesHome'
  | 'EventsList'
  | 'MeHome'
  | 'Book'
  | 'CircleHome'
  | 'LogPage';

export interface WalkthroughStep {
  /** Registered target ids; the hole goes round all of them. Null: the card is centred. */
  target: string | string[] | null;
  title: string;
  text: string;
  /** Dropped when its target never shows (Lend on a book that isn't owned, say). */
  optional?: true;
  /** The overlay opens the dial's fan for this step and uses the dial's own dim. */
  fan?: true;
}

export type WalkthroughTrigger =
  | { kind: 'first' }
  | { kind: 'visit' }
  | { kind: 'milestone'; key: MilestoneKey };

export interface Walkthrough {
  id: WalkthroughId;
  /** Its label in Settings → Help. */
  name: string;
  trigger: WalkthroughTrigger;
  shows: WalkthroughScreen[] | 'tabRoot';
  steps: WalkthroughStep[];
}

export const TAB_ROOT_SCREENS: WalkthroughScreen[] = [
  'LogHome',
  'CirclesList',
  'MessagesHome',
  'EventsList',
  'MeHome',
];

/** The app opens on this many different days before the hold tip shows. */
export const GEM_HOLD_DAYS = 3;

export const WALKTHROUGHS: readonly Walkthrough[] = [
  {
    id: 'basics',
    name: 'The basics',
    trigger: { kind: 'first' },
    shows: ['LogHome'],
    steps: [
      {
        target: 'dial',
        title: 'The dial',
        text: 'This is how you get around. Tap it to see every page, or hold and slide to one.',
      },
      {
        target: 'fan',
        fan: true,
        title: 'Your pages',
        text: 'Shelf holds your books. Circles are for reading together. Then Messages, Events for meetups, and Me.',
      },
      {
        target: 'gems.page',
        title: 'Gems',
        text: 'Small gems show what you can do here. They fade, and a tap on the dial brings them back.',
      },
      {
        target: ['gems.scan', 'gems.add'],
        title: 'Your first book',
        text: "Scan a book's barcode, or add one by its title.",
      },
      {
        target: null,
        title: "That's it",
        text: "That's all you need for now. A few more tips come up as you go.",
      },
    ],
  },
  {
    id: 'circles',
    name: 'Circles',
    trigger: { kind: 'visit' },
    shows: ['CirclesList'],
    steps: [
      {
        target: 'gems.create',
        title: 'Create a circle',
        text: 'Start a circle to read a book with your friends.',
      },
      {
        target: 'gems.join',
        title: 'Join a circle',
        text: "Join one by scanning a member's code when you're together.",
      },
    ],
  },
  {
    id: 'messages',
    name: 'Messages',
    trigger: { kind: 'visit' },
    shows: ['MessagesHome'],
    steps: [
      {
        target: 'gems.compose',
        title: 'New message',
        text: 'Write to a friend, or to someone nearby.',
      },
      {
        target: 'gems.friend',
        title: 'Add friend',
        text: "Add a friend when you're together.",
      },
      {
        target: 'gems.scan',
        title: 'Scan a code',
        text: "Scan a friend's code to add them straight away.",
      },
      {
        // The + is in a chat's message field, where walkthroughs never go: the card says it.
        target: null,
        title: 'Lend a book',
        text: 'To lend a friend a book, tap + in your chat, then Lend.',
      },
    ],
  },
  {
    id: 'events',
    name: 'Events',
    trigger: { kind: 'visit' },
    shows: ['EventsList'],
    steps: [
      {
        target: 'events.list',
        title: 'Meetups',
        text: "Your circles' meetups show here.",
      },
      {
        // Plan a meetup is the Events gem, for a circle's admins only.
        target: 'gems.plan',
        optional: true,
        title: 'Plan a meetup',
        text: "If you're an admin of a circle, you can plan its meetups.",
      },
    ],
  },
  {
    id: 'me',
    name: 'Me',
    trigger: { kind: 'visit' },
    shows: ['MeHome'],
    steps: [
      {
        target: 'gems.code',
        title: 'Your code',
        text: 'Friends scan this to add you.',
      },
      {
        target: 'gems.settings',
        title: 'Settings',
        text: 'Your profile, privacy, notifications and help are in Settings.',
      },
      {
        target: 'me.bloom',
        title: 'Bloom',
        text: 'Reading earns Bloom. Spend it to open new covers.',
      },
    ],
  },
  {
    id: 'book',
    name: "A book's page",
    trigger: { kind: 'visit' },
    shows: ['Book'],
    steps: [
      {
        target: 'book.tabs',
        title: 'Words, quotes, notes',
        text: "Keep this book's new words, quotes and notes here.",
      },
      {
        target: 'gems.log',
        optional: true,
        title: 'Log reading',
        text: 'Time a session here, or note the pages you read.',
      },
      {
        target: 'gems.lend',
        optional: true,
        title: 'Lend',
        text: 'Lend your copy to a friend nearby.',
      },
    ],
  },
  {
    id: 'circle',
    name: 'A circle',
    trigger: { kind: 'visit' },
    shows: ['CircleHome'],
    steps: [
      {
        target: 'circle.book',
        optional: true,
        title: "The circle's book",
        text: "The book you're reading together. Tap Log when you've read some.",
      },
      {
        target: 'circle.chat',
        title: 'The chat',
        text: "Talk about the book, or anything else. Messages reach people when you're near each other.",
      },
    ],
  },
  {
    id: 'firstBook',
    name: 'Reading now',
    trigger: { kind: 'milestone', key: 'firstBook' },
    shows: ['LogHome'],
    steps: [
      {
        target: 'reading.cover',
        title: 'Log your reading',
        text: "Swipe a cover down when you've read some.",
      },
    ],
  },
  {
    id: 'firstSession',
    name: 'Logging a session',
    trigger: { kind: 'milestone', key: 'firstSession' },
    shows: ['LogPage'],
    steps: [
      {
        target: 'disc.rings',
        title: 'Pages and minutes',
        text: 'The outer ring is for pages, the inner one for minutes.',
      },
      {
        target: 'disc.start',
        title: 'Start reading',
        text: 'Tap ▶ to time yourself as you read.',
      },
      {
        // The disc stands in for the dial here, so the card says where it will be.
        target: null,
        title: 'Leave when you like',
        text: 'The timer waits for you. The dial shows ⏸, and a tap brings you back.',
      },
    ],
  },
  {
    id: 'firstBloom',
    name: 'Bloom and covers',
    trigger: { kind: 'milestone', key: 'firstBloom' },
    shows: 'tabRoot',
    steps: [
      {
        target: 'dial',
        title: 'Your first Bloom',
        text: 'You earn a little for reading, logging and sharing.',
      },
      {
        target: null,
        title: 'New covers',
        text: 'Spend it on new covers for your books. See Me → Bloom.',
      },
    ],
  },
  {
    id: 'firstFriend',
    name: 'Lending to friends',
    trigger: { kind: 'milestone', key: 'firstFriend' },
    shows: ['MessagesHome'],
    steps: [
      {
        target: null,
        title: 'Lend a book',
        text: 'You can lend a friend a book. In your chat, tap +, then Lend.',
      },
    ],
  },
  {
    id: 'gemHold',
    name: 'Holding a tab',
    trigger: { kind: 'milestone', key: 'gemHold' },
    shows: 'tabRoot',
    steps: [
      {
        target: 'dial',
        title: 'Hold a tab',
        text: 'With the dial open, hold a page to see its gems, then lift your finger on one.',
      },
    ],
  },
];

const IDS = new Set<string>(WALKTHROUGHS.map(w => w.id));
const MILESTONES = new Set<string>(
  WALKTHROUGHS.flatMap(w =>
    w.trigger.kind === 'milestone' ? [w.trigger.key] : [],
  ),
);

export function walkthroughById(id: WalkthroughId): Walkthrough {
  const found = WALKTHROUGHS.find(w => w.id === id);
  if (!found) throw new Error(`Unknown walkthrough ${id}`);
  return found;
}

export interface WalkthroughMemory {
  seen: WalkthroughId[];
  reached: MilestoneKey[];
  showTips: boolean;
  /** The local days the app opened on, up to GEM_HOLD_DAYS of them. */
  days: string[];
}

export const NEW_MEMORY: WalkthroughMemory = {
  seen: [],
  reached: [],
  showTips: true,
  days: [],
};

function showsOn(w: Walkthrough, screen: WalkthroughScreen): boolean {
  return w.shows === 'tabRoot'
    ? TAB_ROOT_SCREENS.includes(screen)
    : w.shows.includes(screen);
}

/** The walkthrough to start on this screen now, if any: one at a time, in catalogue order. */
export function dueWalkthrough(
  memory: WalkthroughMemory,
  screen: WalkthroughScreen,
  blocked: boolean,
): WalkthroughId | null {
  if (blocked || !memory.showTips) return null;
  const basicsSeen = memory.seen.includes('basics');
  for (const w of WALKTHROUGHS) {
    if (memory.seen.includes(w.id) || !showsOn(w, screen)) continue;
    const met =
      w.trigger.kind === 'first' ||
      (basicsSeen &&
        (w.trigger.kind === 'visit' || memory.reached.includes(w.trigger.key)));
    if (met) return w.id;
  }
  return null;
}

/** Adds today's local date if it's new, keeping at most GEM_HOLD_DAYS days. */
export function countDay(
  days: string[],
  now: number,
  timeZone: string,
): string[] {
  const today = localDate(now, timeZone);
  if (days.includes(today)) return days;
  return [...days, today].slice(-GEM_HOLD_DAYS);
}

function strings(value: unknown, keep: (s: string) => boolean): string[] {
  return Array.isArray(value)
    ? value.filter((v): v is string => typeof v === 'string' && keep(v))
    : [];
}

/** The saved memory; bad or missing JSON gives NEW_MEMORY, and unknown ids are dropped. */
export function parseMemory(raw: string | null): WalkthroughMemory {
  if (raw == null) return NEW_MEMORY;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return NEW_MEMORY;
  }
  if (typeof data !== 'object' || data === null) return NEW_MEMORY;
  const obj = data as Record<string, unknown>;
  return {
    seen: strings(obj.seen, s => IDS.has(s)) as WalkthroughId[],
    reached: strings(obj.reached, s => MILESTONES.has(s)) as MilestoneKey[],
    showTips: typeof obj.showTips === 'boolean' ? obj.showTips : true,
    days: strings(obj.days, s => /^\d{4}-\d{2}-\d{2}$/.test(s)).slice(
      -GEM_HOLD_DAYS,
    ),
  };
}
