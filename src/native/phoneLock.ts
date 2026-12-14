// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Whether the phone was locked (0.14.0), so the reading timer can count time with the phone
 * locked and drop time spent in other apps. The native module notes it each time the app goes to
 * the background. iOS can only tell with a passcode asked for within seconds of locking.
 */
import { NativeModules } from 'react-native';

interface PhoneLockModule {
  lockedSinceLeaving(): Promise<boolean>;
  canTellLock(): Promise<boolean>;
}

// Read on each call, and touched at import so the module is there before the app first leaves.
const native = () =>
  NativeModules.RCPhoneLock as PhoneLockModule | undefined;
native();

/** Whether the phone locked since the app last went to the background. */
export async function lockedSinceLeaving(): Promise<boolean> {
  try {
    return (await native()?.lockedSinceLeaving()) === true;
  } catch {
    return false;
  }
}

/** False only when the phone says it can't tell (an iPhone without a passcode). */
export async function canTellLock(): Promise<boolean> {
  try {
    return (await native()?.canTellLock()) !== false;
  } catch {
    return true;
  }
}
