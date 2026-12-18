// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What is wrong with nearby sync, if anything, and the words for it. One reading of the phone's
 * state feeds the sync line, the dialog on a nearby action, Settings and the "nobody nearby" notes.
 */

/** What the phone allows for one permission. Blocked means only its Settings can change it. */
export type PermissionState = 'allowed' | 'askable' | 'blocked' | 'unavailable';

/** The same values as the identity store's `meshStatus`. */
export type SyncStatus =
  | 'idle'
  | 'starting'
  | 'running'
  | 'bluetooth_denied'
  | 'failed';

export type SyncProblem =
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
 * The one problem to show, most fixable first, or null. Idle is a pause the reader chose (or sync
 * hasn't been asked for yet), so it is never a problem.
 */
export function syncProblem({
  status,
  access,
  bluetoothOn,
}: SyncState): SyncProblem | null {
  if (status === 'idle') return null;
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

export type SyncAction = 'ask' | 'settings' | 'turnOn' | 'retry';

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
    case 'access_askable':
      return {
        line: 'Bluetooth access is off. Tap to fix.',
        title: 'Allow Bluetooth?',
        message:
          'Stoddle uses Bluetooth to reach readers nearby, without the internet.',
        action: 'ask',
        actionLabel: 'Continue',
        error: 'Stoddle needs Bluetooth access to reach readers nearby.',
        nearby: "Bluetooth access is off, so phones nearby can't be seen.",
      };
    case 'access_blocked':
      return {
        line: 'Bluetooth access is off. Tap to fix.',
        title: 'Bluetooth Access Is Off',
        message:
          'Allow Bluetooth for Stoddle in Settings to reach readers nearby.',
        action: 'settings',
        actionLabel: 'Open Settings',
        error:
          'Bluetooth access is off for Stoddle. Allow it in Settings, then try again.',
        nearby: "Bluetooth access is off, so phones nearby can't be seen.",
      };
    case 'bluetooth_off':
      // iOS has no public way to open its Bluetooth page or turn the radio on.
      return os === 'ios'
        ? {
            line: 'Bluetooth is off. Turn it on in Control Centre.',
            title: 'Bluetooth Is Off',
            message:
              'Turn on Bluetooth in Control Centre to reach readers nearby.',
            action: null,
            actionLabel: null,
            error: 'Bluetooth is off. Turn it on, then try again.',
            nearby: "Bluetooth is off, so phones nearby can't be seen.",
          }
        : {
            line: 'Bluetooth is off. Tap to turn on.',
            title: 'Bluetooth Is Off',
            message: 'Turn on Bluetooth to reach readers nearby.',
            action: 'turnOn',
            actionLabel: 'Turn On',
            error: 'Bluetooth is off. Turn it on, then try again.',
            nearby: "Bluetooth is off, so phones nearby can't be seen.",
          };
    case 'not_running':
      return {
        line: "Sync isn't running. Tap to try again.",
        title: "Sync Isn't Running",
        message: "Stoddle couldn't start nearby sync.",
        action: 'retry',
        actionLabel: 'Try Again',
        error: "Sync isn't running. Make sure Bluetooth is on, then try again.",
        nearby: "Sync isn't running, so phones nearby can't be seen.",
      };
    case 'starting':
      return {
        line: 'Starting sync…',
        title: 'Starting Sync',
        message: 'Nearby sync is starting. Try again in a moment.',
        action: null,
        actionLabel: null,
        error: 'Sync is still starting. Try again in a moment.',
        nearby: 'Sync is starting…',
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
 * The colour of the mist behind the dial on a nearby screen: red while Bluetooth stands in the way,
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
  if (tone === 'recovered') return { text: 'Back in sync', fix: null };
  switch (problem) {
    case 'access_askable':
    case 'access_blocked':
      return { text: 'Bluetooth access is off', fix: problem };
    case 'bluetooth_off':
      return { text: 'Bluetooth is off', fix: problem };
    case 'not_running':
      return { text: "Sync isn't running", fix: problem };
    default:
      return { text: 'Trying again…', fix: null };
  }
}
