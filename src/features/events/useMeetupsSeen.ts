// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Marks meetup news seen on leaving a screen that showed it, so Events' number on the dial clears
 * there too, not only from the bell or Messages (2026-12-07).
 */
import { useEffect } from 'react';

import { noticesNow, useNoticeState } from '../../stores/notices';

interface Leavable {
  addListener(event: 'blur', run: () => void): () => void;
}

/** Every meetup's news, or only the meetup given. */
export function useMeetupsSeen(
  navigation: Leavable,
  only?: { circleId: string; eventId: string },
): void {
  const circleId = only?.circleId;
  const eventId = only?.eventId;
  useEffect(() => {
    const mark = () => {
      const shown = noticesNow(Date.now()).filter(
        ({ ref }) =>
          ref.type === 'meetup' &&
          (eventId === undefined ||
            (ref.circleId === circleId && ref.eventId === eventId)),
      );
      useNoticeState
        .getState()
        .markSeen(shown)
        .catch(error => console.warn('[notices]', error));
    };
    const stop = navigation.addListener('blur', mark);
    // Going back takes the screen away, which may skip its blur.
    return () => {
      stop();
      mark();
    };
  }, [navigation, circleId, eventId]);
}
