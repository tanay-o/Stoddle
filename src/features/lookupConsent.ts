// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Whether the app may look a book up on Open Library, from Settings: ask each time, always, or
 * never. Every place that looks a book up asks the same way, and every ask offers Always Allow.
 */
import { Alert, Linking, Platform } from 'react-native';

import type { InternetChoice } from '../domain/look';
import { lookupErrorText } from '../domain/lookupErrorText';
import type {
  BusyReason,
  LookupFailure,
  LookupTail,
} from '../domain/lookupErrorText';
import { useAppearance } from '../stores/appearance';
import { useSyncHealth } from '../stores/syncHealth';
import { stackedButtons } from '../ui/alerts';
import { goTo } from './navigationRef';

export const LOOKUPS_OFF =
  'Internet lookups are off in Settings. You can fill in the details yourself.';

export function useLookupConsent(): {
  choice: InternetChoice;
  /** Looks books up from now on without asking; Settings can change it back. */
  allowAlways: () => Promise<void>;
} {
  const choice = useAppearance(state => state.internet);
  return {
    choice,
    allowAlways: () =>
      useAppearance
        .getState()
        .setInternet('always')
        .catch(error => console.warn('[internet]', error)),
  };
}

/** A permission question, as iOS asks one, and what is sent if the answer is yes. */
export interface ConsentPrompt {
  title: string;
  message: string;
}

/** `Allow “Stoddle” to …?` */
export const allowTitle = (to: string) => `Allow “Stoddle” to ${to}?`;

/** What a search by title sends, said before it is sent. */
export const SEARCH_CONSENT: ConsentPrompt = {
  title: allowTitle('look up this book online'),
  message:
    'To get its cover, details and editions, Stoddle sends Open Library the title and author, then the ID Open Library has for it. Nothing else is sent.',
};

/** What Search sends (F25, 1.2), said once for a whole search before it is sent. */
export const FIND_CONSENT: ConsentPrompt = {
  title: allowTitle('search for books online'),
  message:
    'The words you typed, then the Open Library numbers of the books found and of their covers, are sent to Open Library to show the books, their covers and descriptions. A book you add is looked up once more for its details and editions. Nothing else is sent.',
};

/** What fetching a book's details and editions sends, said before it is sent. */
export const BOOK_VIEW_CONSENT: ConsentPrompt = {
  title: allowTitle('look up this book online'),
  message:
    'To get its details and covers, Stoddle sends Open Library its ISBN, or its title and author, then the ID Open Library has for it. Nothing else is sent.',
};

/** What filling in imported books sends, said before it is sent. */
export function detailsConsent(count: number): ConsentPrompt {
  return {
    title: allowTitle(
      `look up ${count} ${count === 1 ? 'book' : 'books'} online`,
    ),
    message:
      count === 1
        ? 'To get its cover and page count, Stoddle sends Open Library its ISBN. Nothing else is sent.'
        : 'To get covers and page counts, Stoddle sends Open Library their ISBNs. Nothing else is sent.',
  };
}

/** What finding a pasted list sends (1.1), said once for the whole list before it is sent. */
export function pastedConsent(count: number): ConsentPrompt {
  return {
    title: allowTitle(
      `look up ${count} ${count === 1 ? 'book' : 'books'} online`,
    ),
    message:
      count === 1
        ? 'To find the book and its cover, Stoddle sends Open Library its title and author, or its ISBN. Nothing else is sent.'
        : 'To find the books and their covers, Stoddle sends Open Library their titles and authors, or ISBNs. Nothing else is sent.',
  };
}

/** Find more covers while Internet is Never (2026-12-16): nothing is sent. */
export const LOOKUPS_OFF_FIND =
  "Internet lookups are off in Settings, so Stoddle can't look for more covers.";

/** Why an unlock didn't happen; no Bloom is spent either way. */
export const UNLOCK_FAILED: Record<'short' | 'missing' | 'taken', string> = {
  short: 'You need a little more Bloom to open this cover.',
  missing: "This cover isn't on your phone yet. Choose another.",
  taken: "You've already opened this cover.",
};

/**
 * Asks before a lookup, as Settings says: never is no, always is yes, and ask shows `prompt` with
 * Allow Once, Always Allow and Don't Allow. Don't Allow answers this time only.
 */
export function confirmLookup(
  consent: ReturnType<typeof useLookupConsent>,
  prompt: ConsentPrompt,
): Promise<boolean> {
  if (consent.choice !== 'ask')
    return Promise.resolve(consent.choice === 'always');
  return new Promise(resolve => {
    Alert.alert(
      prompt.title,
      prompt.message,
      stackedButtons(
        { text: 'Allow once', onPress: () => resolve(true) },
        {
          text: 'Always allow',
          onPress: () => {
            consent.allowAlways();
            resolve(true);
          },
        },
        { text: "Don't allow", style: 'cancel', onPress: () => resolve(false) },
      ),
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}

/**
 * Internet lookups are Never and the reader asked for one: say so in the phone's alert, with the
 * way to the setting (Settings → Privacy & Security) in the app.
 */
export function explainLookupsOff(): void {
  Alert.alert(
    'Internet lookups are off',
    'To look up books on Open Library, turn them on in Settings → Privacy & security.',
    [
      { text: 'Not now', style: 'cancel' },
      {
        text: 'Settings',
        isPreferred: true,
        onPress: () => goTo('Me', 'Privacy'),
      },
    ],
  );
}

/** What to say when the phone is offline. */
export function offlineText(tail: LookupTail): string {
  return lookupErrorText('offline', tail, 'offline', Platform.OS).text;
}

/**
 * What to say when a lookup failed, by its cause: too slow, Open Library down, or no way online.
 * When the phone's Settings may fix it (iOS with mobile data off for Stoddle), the phone's alert
 * offers them too.
 */
export function lookupFailureText(error: unknown, tail: LookupTail): string {
  const { kind = 'server', busy } =
    (error as { kind?: LookupFailure; busy?: BusyReason } | null) ?? {};
  const { connection } = useSyncHealth.getState();
  const said = lookupErrorText(kind, tail, connection, Platform.OS, busy);
  if (said.settings) {
    Alert.alert("Stoddle couldn't go online", said.text, [
      { text: 'Not now', style: 'cancel' },
      {
        text: 'Open Settings',
        isPreferred: true,
        onPress: () => {
          Linking.openSettings().catch(() => {});
        },
      },
    ]);
  }
  return said.text;
}
