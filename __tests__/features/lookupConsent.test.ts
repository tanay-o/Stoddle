// SPDX-License-Identifier: AGPL-3.0-or-later
import { Alert, Linking, Platform } from 'react-native';
import type { AlertButton, AlertOptions } from 'react-native';

import { goTo } from '../../src/features/navigationRef';
import { useSyncHealth } from '../../src/stores/syncHealth';
import {
  BOOK_VIEW_CONSENT,
  confirmLookup,
  detailsConsent,
  explainLookupsOff,
  lookupFailureText,
  offlineText,
  OTHERS_TOO,
  SEARCH_CONSENT,
} from '../../src/features/lookupConsent';

jest.mock('../../src/features/navigationRef', () => ({ goTo: jest.fn() }));

const allowAlways = jest.fn(async () => {});
const ask = () => confirmLookup({ choice: 'ask', allowAlways }, SEARCH_CONSENT);

let alert: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  Platform.OS = 'ios';
  alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

const buttons = () => alert.mock.calls[0][2] as AlertButton[];
const press = (text: string) =>
  buttons().find(b => b.text === text)!.onPress!();

test('it asks as iOS does: a question, and Allow Once, Always Allow, Don’t Allow', () => {
  ask();
  expect(alert.mock.calls[0][0]).toBe(
    'Allow “Stoddle” to look up this book online?',
  );
  expect(buttons().map(b => b.text)).toEqual([
    'Allow once',
    'Always allow',
    "Don't allow",
  ]);
  expect(buttons()[2].style).toBe('cancel');
});

test('Allow Once says yes and keeps asking', async () => {
  const answer = ask();
  press('Allow once');
  await expect(answer).resolves.toBe(true);
  expect(allowAlways).not.toHaveBeenCalled();
});

test('Always Allow says yes and stops asking', async () => {
  const answer = ask();
  press('Always allow');
  await expect(answer).resolves.toBe(true);
  expect(allowAlways).toHaveBeenCalled();
});

test("Don't Allow says no this time and changes no setting", async () => {
  const answer = ask();
  press("Don't allow");
  await expect(answer).resolves.toBe(false);
  expect(allowAlways).not.toHaveBeenCalled();
});

test('dismissing it on Android says no', async () => {
  const answer = ask();
  (alert.mock.calls[0][3] as AlertOptions).onDismiss!();
  await expect(answer).resolves.toBe(false);
  expect(allowAlways).not.toHaveBeenCalled();
});

test('each prompt names the app and says that nothing else is sent', () => {
  for (const prompt of [
    SEARCH_CONSENT,
    BOOK_VIEW_CONSENT,
    detailsConsent(1),
    detailsConsent(3),
  ]) {
    expect(prompt.title).toMatch(/^Allow “Stoddle” to .+\?$/);
    expect(prompt.message).toMatch(/Open Library.*Nothing else is sent\.$/);
  }
  expect(detailsConsent(3).title).toBe(
    'Allow “Stoddle” to look up 3 books online?',
  );
  expect(detailsConsent(1).message).toBe(
    `To get its cover and page count, Stoddle sends Open Library its ISBN. ${OTHERS_TOO} Nothing else is sent.`,
  );
});

describe('when a lookup cannot happen', () => {
  const lastButtons = (): AlertButton[] => alert.mock.calls.at(-1)[2];
  beforeEach(() => useSyncHealth.getState().reset());

  test('lookups set to Never say so, and Settings opens Privacy in the app', () => {
    explainLookupsOff();
    expect(alert.mock.calls[0][0]).toBe('Internet lookups are off');
    lastButtons().find(b => b.text === 'Settings')!.onPress!();
    expect(goTo).toHaveBeenCalledWith('Me', 'Privacy');
  });

  test('offline has its own words', () => {
    expect(offlineText('fill')).toBe(
      "You're offline. You can fill in the details yourself.",
    );
  });

  test('a failure is told by its cause, with no dialog when Settings cannot help', () => {
    useSyncHealth.setState({ connection: 'wifi' });
    expect(lookupFailureText({ kind: 'timeout' }, 'later')).toMatch(
      /took too long/,
    );
    expect(lookupFailureText(new Error('?'), 'later')).toMatch(
      /isn't answering/,
    );
    expect(alert).not.toHaveBeenCalled();
  });

  test('on iOS mobile data, a request that never went out offers Settings', () => {
    const open = jest
      .spyOn(Linking, 'openSettings')
      .mockResolvedValue(undefined);
    useSyncHealth.setState({ connection: 'cellular' });
    expect(lookupFailureText({ kind: 'network' }, 'fill')).toMatch(
      /Check in Settings that it may use mobile data/,
    );
    lastButtons().find(b => b.text === 'Open Settings')!.onPress!();
    expect(open).toHaveBeenCalled();
  });
});
