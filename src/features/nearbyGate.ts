// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The one dialog for anything that needs phones nearby. Before such an action, `ensureNearby`
 * checks sync; if it hasn't been started, Bluetooth is off or not allowed, or sync isn't running, the
 * phone's own alert says so and offers the fix (Start sync, Turn On, Continue, Open Settings, Try Again). The sync line opens the
 * same dialog with `showSyncProblem`. The words live in `domain/syncHealth.ts`.
 */
import { Alert, AppState, Platform } from 'react-native';

import { syncProblemText } from '../domain/syncHealth';
import type { SyncProblem } from '../domain/syncHealth';
import { meshReady } from '../stores/identity';
import { useSyncAsk } from '../stores/syncAsk';
import { currentSyncProblem, useSyncHealth } from '../stores/syncHealth';

const warn = (error: unknown) => console.warn('[nearbyGate]', error);

/**
 * Start sync, by a tap: the first time, it asks whether people nearby may find this phone, before any
 * radio starts. What tries again by itself never comes this way.
 */
export async function beginSync(): Promise<void> {
  await useSyncAsk.getState().askVisible();
  await useSyncHealth.getState().fix();
}

/** The one tap that puts right what stands in sync's way. */
export function fixSync(): Promise<void> {
  return currentSyncProblem() === 'sync_off'
    ? beginSync()
    : useSyncHealth.getState().fix();
}

/** Problems already shown for a queued action since the app came to the front. */
const shown = new Set<SyncProblem>();
let listening = false;

function forgetOnLeave(): void {
  if (listening) return;
  listening = true;
  AppState.addEventListener('change', state => {
    if (state === 'background') shown.clear();
  });
}

/**
 * Shows the dialog for a problem. Resolves true once the reader fixed it from there (sync then has
 * nothing in its way), false otherwise, including for Not Now.
 */
export function showSyncProblem(problem: SyncProblem): Promise<boolean> {
  const text = syncProblemText(problem, Platform.OS);
  return new Promise(resolve => {
    const notNow = () => resolve(false);
    if (!text.action || !text.actionLabel) {
      Alert.alert(text.title, text.message, [{ text: 'OK', onPress: notNow }], {
        cancelable: true,
        onDismiss: notNow,
      });
      return;
    }
    Alert.alert(
      text.title,
      text.message,
      [
        { text: 'Not now', style: 'cancel', onPress: notNow },
        {
          text: text.actionLabel,
          isPreferred: true,
          onPress: () => {
            fixSync()
              .then(() => resolve(currentSyncProblem() === null))
              .catch(error => {
                warn(error);
                resolve(false);
              });
          },
        },
      ],
      { cancelable: true, onDismiss: notNow },
    );
  });
}

/**
 * Call before an action that needs phones nearby. Resolves true to go on.
 *
 * `queued`: the action waits and goes later by itself (a message): Not Now still goes on, and each
 * problem is shown once until the app has been left, so it doesn't stand in the way of every
 * message. Otherwise (an invite, a scan, a loan) Not Now stops the action.
 */
export async function ensureNearby({
  queued = false,
}: { queued?: boolean } = {}): Promise<boolean> {
  forgetOnLeave();
  await meshReady();
  let problem = currentSyncProblem();
  while (problem && problem !== 'starting') {
    if (queued && shown.has(problem)) return true;
    if (queued) shown.add(problem);
    if (await showSyncProblem(problem)) return true;
    // Starting sync can uncover the next thing in its way, such as Bluetooth being off.
    const after = currentSyncProblem();
    if (after === problem) return queued;
    problem = after;
  }
  return true;
}

/** Tests only. */
export function forgetShownProblems(): void {
  shown.clear();
}
