// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The report kept when the app crashes (spec F17). `catchCrashes` saves it as the app goes down,
 * and the next launch asks about it once (`CrashAsk`). It never leaves the phone by itself.
 */
import { Platform } from 'react-native';
import {
  getBrand,
  getBuildNumber,
  getModel,
  getSystemVersion,
  getVersion,
} from 'react-native-device-info';
import { create } from 'zustand';

import { kvDelete, kvGet } from '../data/kv';
import { crashText, phoneName } from '../domain/feedback';
import type { AppLines } from '../domain/feedback';
import { deviceTimeZone } from './device';
import { services } from './services';

export const KV_CRASH_REPORT = 'crash_report';

/** The app's version and the phone, for the foot of a draft and the head of a report. */
export function appLines(): AppLines {
  return {
    version: getVersion(),
    build: getBuildNumber(),
    system: `${
      Platform.OS === 'ios' ? 'iOS' : 'Android'
    } ${getSystemVersion()}`,
    phone: phoneName(getBrand(), getModel()),
  };
}

/**
 * Keeps a report of an error that closes the app, then always lets the app crash as it would have,
 * so the phone's own crash counts stay right. Crashes outside our JavaScript aren't seen. `saveNow`
 * (`data/db.ts`) is passed in, so nothing else that reads this store loads the native database.
 */
export function catchCrashes(
  saveNow: (key: string, value: string) => void,
): void {
  const before = ErrorUtils.getGlobalHandler();
  ErrorUtils.setGlobalHandler((error: unknown, isFatal?: boolean) => {
    try {
      if (isFatal)
        saveNow(
          KV_CRASH_REPORT,
          crashText(error, appLines(), Date.now(), deviceTimeZone()),
        );
    } catch {
      // Nothing to do: the app is closing, and the error itself matters more.
    } finally {
      before(error, isFatal);
    }
  });
}

interface CrashReportState {
  /** The report waiting for an answer. */
  report: string | null;
  load(): Promise<void>;
  /** The question is on screen: the saved copy goes, so it is asked only once. */
  asked(): Promise<void>;
  /** Answered, or Reset this phone. */
  forget(): void;
}

export const useCrashReport = create<CrashReportState>()(set => ({
  report: null,
  async load() {
    set({ report: await kvGet(await services().db, KV_CRASH_REPORT) });
  },
  async asked() {
    await kvDelete(await services().db, KV_CRASH_REPORT);
  },
  forget: () => set({ report: null }),
}));
