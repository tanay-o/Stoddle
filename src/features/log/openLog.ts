// SPDX-License-Identifier: AGPL-3.0-or-later
import { Alert } from 'react-native';

import type { Rect } from '../../domain/coverFlight';
import { useLibrary } from '../../stores/library';
import { useLog } from '../../stores/log';
import { useLogDraft } from '../../stores/logDraft';
import { useLogPage } from '../../stores/logPage';
import type { LogPageMode } from '../../stores/logPage';
import { stackedButtons } from '../../ui/alerts';

/**
 * Opens the Log reading page for a library book, in place over the screen you're on: the one way
 * into Log reading, from everywhere. `from` is the cover's place in the window, when one is on
 * screen, for the cover to zoom out of.
 *
 * With a page already waiting for the same book, it comes back as it was. With one holding
 * something for another book (or for a saved session being edited), it asks first.
 */
export function openLogFor(
  bookId: string,
  options: { from?: Rect | null; as?: LogPageMode } = {},
): void {
  const as = options.as ?? { mode: 'new' };
  const show = () => {
    useLibrary.getState().select(bookId);
    useLogPage.getState().show({ bookId, from: options.from ?? null, as });
  };
  const { open, holds, restore } = useLogPage.getState();
  if (!open || !holds?.()) {
    show();
    return;
  }
  if (open.bookId === bookId && as.mode === 'new') {
    useLibrary.getState().select(bookId);
    restore();
    return;
  }
  const title = useLibrary
    .getState()
    .books.find(b => b.id === open.bookId)?.title;
  Alert.alert(
    "You're already logging a book",
    `If you start this one, what you typed for ${
      title ?? 'another book'
    } isn't saved and its timer stops.`,
    stackedButtons(
      { text: 'Go back to it', onPress: restore },
      {
        text: 'Discard and start this',
        style: 'destructive',
        onPress: () => {
          discardTimer(open.bookId);
          // What the other page held goes with it, so it doesn't come back after a restart.
          useLogDraft
            .getState()
            .clear()
            .catch(error => console.warn('[logDraft]', error));
          show();
        },
      },
      { text: 'Cancel', style: 'cancel' },
    ),
  );
}

/** Ends the timer without logging it, when it runs for `bookId`. */
export function discardTimer(bookId: string): void {
  if (useLog.getState().timer?.bookId === bookId) useLog.getState().stopTimer();
}
