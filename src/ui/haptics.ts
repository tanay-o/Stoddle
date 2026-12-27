// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The app's haptics, named for what they mean. This is the only file that imports the haptics
 * package. Android's system setting wins: with touch feedback off, nothing plays. Haptics are not
 * motion, so they still play with Reduce Motion on. The Haptics switch in Settings turns them all off.
 */
import { trigger, triggerPattern } from 'react-native-haptic-feedback';

import { ARRIVAL_HAPTIC, HAPTIC_PATTERNS, UNLOCK_HAPTIC } from '../domain/celebrations';
import type { CelebrationKind } from '../domain/celebrations';
import type { StepFeel } from '../domain/disc';

/** How a wheel step feels under the thumb: a firm knock at the ends, a stronger tick every ten. */
export type DialStepFeel = StepFeel;

const options = {
  enableVibrateFallback: false,
  ignoreAndroidSystemSettings: false,
};

let enabled = true;

/** Follows the Haptics switch in Settings. App keeps it in step with the saved choice. */
export function setHapticsEnabled(on: boolean): void {
  enabled = on;
}

function play(kind: Parameters<typeof trigger>[0]): void {
  if (enabled) trigger(kind, options);
}

export const haptics = {
  /** The dial's fan opens under a held thumb. */
  open: () => play('impactMedium'),
  /** A held gem brings out its sub-gems on the dial's outer ring. */
  reveal: () => play('impactMedium'),
  /** The dial's pointer moves onto another tab. */
  tick: () => play('selection'),
  /** A book reaches the middle of a shelf. Firmer than the dial's tick, so it is felt mid-swipe. */
  shelf: () => play('impactMedium'),
  /** A book reaches the middle of Reading now: firmer than the other shelves (0.9.2). */
  shelfStrong: () => play('impactHeavy'),
  /** A swipe on the middle cover has done its thing. */
  swipe: () => play('impactLight'),
  /** Log's logo gives up its Easter egg. */
  egg: () => play('soft'),
  /** A tab, or anything else, is chosen. Firmer since 1.2. Choices in a pop-up menu are silent. */
  choose: () => play('impactMedium'),
  /** Setup goes on to its next step (1.2). */
  step: () => play('impactLight'),
  /** Setup goes back a step, or skips one: softer than going on. */
  stepBack: () => play('soft'),
  /** The 3D book lands: in setup, in its view, and back on Shelf (1.2). */
  landed: () => play('impactMedium'),
  /** A book is moved to another shelf (1.2). */
  moved: () => play('impactMedium'),
  /** A book, a page or a message came from a friend (1.2): a light double tap. */
  arrived: () => {
    if (enabled) triggerPattern(ARRIVAL_HAPTIC, options);
  },
  /** The thumb lifts without choosing, and the fan folds away. */
  cancel: () => play('soft'),
  /**
   * One beat of holding a locked cover, `step` from 0: light ticks that grow firmer until it
   * unlocks.
   */
  hold: (step: number) =>
    play(
      step < 2
        ? 'selection'
        : step < 4
        ? 'impactLight'
        : step < 6
        ? 'impactMedium'
        : 'impactHeavy',
    ),
  /**
   * The page dial or the minutes wheel moves one notch: a tick each page, firmer every ten, and a
   * heavy knock at the first or last page.
   */
  dial: (feel: DialStepFeel) =>
    play(
      feel === 'edge'
        ? 'impactHeavy'
        : feel === 'ten'
        ? 'impactMedium'
        : 'selection',
    ),
  /** A moment worth marking: a book added, a book finished, a circle joined, the goal reached. */
  celebrate: (kind: CelebrationKind) => {
    if (enabled) triggerPattern(HAPTIC_PATTERNS[kind], options);
  },
  /** An export saved, or a restore done (0.16.0). */
  saved: () => play('notificationSuccess'),
  /** A reading session saved from the Log reading page (0.13.0). */
  logged: () => play('notificationSuccess'),
  /** Bloom was earned: a light tap as the dial shows it. */
  bloomEarned: () => play('impactLight'),
  /** A hold on a locked cover without the Bloom for it: a short "no". */
  notEnough: () => play('notificationError'),
  /** A cover opens. */
  unlocked: () => {
    if (enabled) triggerPattern(UNLOCK_HAPTIC, options);
  },
};
