// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What is wrong with nearby sync, if anything, and the words for it. One reading of the phone's
 * state feeds the sync line, the dialog on a nearby action, Settings and the "nobody nearby" notes.
 */

/** What the phone allows for one permission. Blocked means only its Settings can change it. */
export type PermissionState = 'allowed' | 'askable' | 'blocked' | 'unavailable';

/** Sync as the reader asked for it (2026-12-28): off until they tap Start sync. */
export type SyncStatus =
  | 'off'
  | 'starting'
  | 'on'
  | 'bluetooth_denied'
  | 'failed';

export type SyncProblem =
  /** Nobody has tapped Start sync. Red on nearby screens, so it is seen (user, 2026-12-28). */
  | 'sync_off'
  | 'access_askable'
  | 'access_blocked'
  | 'bluetooth_off'
  | 'not_running'
  | 'starting';

export interface SyncState {
  status: SyncStatus;
  /** Bluetooth access, or null before the first check. */
  access: PermissionState | null;
  /** The radio, or null when the phone could not say. */
  bluetoothOn: boolean | null;
}

/**
 * The one problem to show, most fixable first, or null. With sync off, what the phone allows
 * doesn't matter yet: starting it comes first.
 */
export function syncProblem({
  status,
  access,
  bluetoothOn,
}: SyncState): SyncProblem | null {
  if (status === 'off') return 'sync_off';
  if (access === 'askable') return 'access_askable';
  if (access === 'blocked') return 'access_blocked';
  // Refused, but the check hasn't come back yet: only Settings is sure to help.
  if (status === 'bluetooth_denied')
    return access === 'allowed' ? 'starting' : 'access_blocked';
  if (bluetoothOn === false && access !== 'unavailable') return 'bluetooth_off';
  if (status === 'failed') return 'not_running';
  if (status === 'starting') return 'starting';
  return null;
}

export type SyncAction = 'start' | 'ask' | 'settings' | 'turnOn' | 'retry';

export interface SyncProblemText {
  /** The short line under a header; tapping it opens the dialog. */
  line: string;
  /** The dialog's title and message. */
  title: string;
  message: string;
  /** The dialog's main button, or null for OK only. */
  action: SyncAction | null;
  actionLabel: string | null;
  /** For an action that failed because of this problem. */
  error: string;
  /** Under "Nobody nearby". */
  nearby: string;
}

export function syncProblemText(
  problem: SyncProblem,
  os: string,
): SyncProblemText {
  switch (problem) {
    case 'sync_off':
      return {
        line: 'Sync is off. Tap to start it.',
        title: 'Start sync?',
        message:
          'This needs a phone nearby, with sync on there too. Sync looks for your friends and circles over Bluetooth, until you stop it or close Stoddle.',
        action: 'start',
        actionLabel: 'Start sync',
        error: 'Sync is off. Start it, then try again.',
        nearby: "Sync is off, so Stoddle isn't looking for phones nearby.",
      };
    case 'access_askable':
      return {
        line: "Stoddle can't use Bluetooth yet. Tap to allow it.",
        title: 'Allow Bluetooth?',
        message:
          "Stoddle uses Bluetooth to find your friends' phones nearby. No internet needed.",
        action: 'ask',
        actionLabel: 'Continue',
        error: 'Stoddle needs Bluetooth to find readers nearby.',
        nearby: "Stoddle can't use Bluetooth, so it can't see phones nearby.",
      };
    case 'access_blocked':
      return {
        line: "Stoddle can't use Bluetooth yet. Tap to allow it.",
        title: "Stoddle can't use Bluetooth",
        message:
          'To find readers nearby, allow Bluetooth for Stoddle in Settings.',
        action: 'settings',
        actionLabel: 'Open Settings',
        error: 'Allow Bluetooth for Stoddle in Settings, then try again.',
        nearby: "Stoddle can't use Bluetooth, so it can't see phones nearby.",
      };
    case 'bluetooth_off':
      // iOS has no public way to open its Bluetooth page or turn the radio on.
      return os === 'ios'
        ? {
            line: 'Bluetooth is off. Turn it on in Control Centre.',
            title: 'Bluetooth is off',
            message:
              'To find readers nearby, turn on Bluetooth in Control Centre.',
            action: null,
            actionLabel: null,
            error: 'Bluetooth is off. Turn it on, then try again.',
            nearby: "Bluetooth is off, so Stoddle can't see phones nearby.",
          }
        : {
            line: 'Bluetooth is off. Tap to turn it on.',
            title: 'Bluetooth is off',
            message: 'To find readers nearby, turn on Bluetooth.',
            action: 'turnOn',
            actionLabel: 'Turn on',
            error: 'Bluetooth is off. Turn it on, then try again.',
            nearby: "Bluetooth is off, so Stoddle can't see phones nearby.",
          };
    case 'not_running':
      return {
        line: "Your phone isn't looking for others right now. Tap to try again.",
        title: 'Not looking for phones nearby',
        message:
          "Stoddle couldn't start looking for phones nearby. Your books are fine.",
        action: 'retry',
        actionLabel: 'Try again',
        error:
          "Your phone isn't looking for others right now. Check that Bluetooth is on, then try again.",
        nearby: "Your phone isn't looking for others right now.",
      };
    case 'starting':
      return {
        line: 'Looking for phones nearby…',
        title: 'Just a moment',
        message:
          'Stoddle is starting to look for phones nearby. Try again in a moment.',
        action: null,
        actionLabel: null,
        error:
          'Stoddle is still starting to look for phones. Try again in a moment.',
        nearby: 'Looking for phones nearby…',
      };
  }
}

const RETRY_MS = [2_000, 5_000, 15_000, 30_000, 60_000];

/** How long to wait before the next automatic try at starting sync (0 is the first retry). */
export function retryDelay(attempt: number): number {
  return RETRY_MS[
    Math.min(Math.max(0, Math.floor(attempt)), RETRY_MS.length - 1)
  ];
}

/**
 * The colour of the mist behind the dial on a nearby screen: red while sync is off or Bluetooth
 * stands in the way,
 * amber while sync has failed or is retrying, a brief green once it is back after either.
 */
export type SyncMistTone = 'normal' | 'alarm' | 'struggle' | 'recovered';

/** Every colour the mist can have: sync's, and the accent while the book scanner finds a book (1.1). */
export type MistTone = SyncMistTone | 'seeking';

/** The lasting tone a sync problem gives the mist, or null. Starting is not a problem worth colour. */
export function syncTone(
  problem: SyncProblem | null,
): 'alarm' | 'struggle' | null {
  switch (problem) {
    case 'sync_off':
    case 'access_askable':
    case 'access_blocked':
    case 'bluetooth_off':
      return 'alarm';
    case 'not_running':
      return 'struggle';
    default:
      return null;
  }
}

/**
 * The mist's lasting tone after the phone reports `problem`, given the one it had. Starting keeps
 * the colour it had, so a retry never flickers; `recovered` is true once sync runs again after red
 * or amber, for the green moment.
 */
export function nextMistTone(
  previous: 'alarm' | 'struggle' | null,
  problem: SyncProblem | null,
): { tone: 'alarm' | 'struggle' | null; recovered: boolean } {
  if (problem === 'starting') return { tone: previous, recovered: false };
  const tone = syncTone(problem);
  return { tone, recovered: previous !== null && problem === null };
}

/** The capsule above the dial while the mist has a colour: why, and whether tapping shows the fix. */
export interface MistCapsuleText {
  text: string;
  /** The problem whose dialog a tap opens, or null when there is nothing to fix. */
  fix: SyncProblem | null;
}

/**
 * What the capsule says for the mist's `tone` and the phone's current `problem` (user's decision
 * 2026-12-14). Nothing with the usual mist. While a retry starts, the colour stays and so does the
 * capsule, without a fix to offer.
 */
export function mistCapsule(
  tone: SyncMistTone,
  problem: SyncProblem | null,
): MistCapsuleText | null {
  if (tone === 'normal') return null;
  // Also after the first start of a launch, when nothing is "back".
  if (tone === 'recovered') return { text: 'Sync is on', fix: null };
  switch (problem) {
    case 'sync_off':
      return { text: 'Sync is off. Tap to start', fix: problem };
    case 'access_askable':
    case 'access_blocked':
      return { text: "Stoddle can't use Bluetooth", fix: problem };
    case 'bluetooth_off':
      return { text: 'Bluetooth is off', fix: problem };
    case 'not_running':
      return { text: 'Not looking for phones', fix: problem };
    default:
      return { text: 'Trying again…', fix: null };
  }
}
