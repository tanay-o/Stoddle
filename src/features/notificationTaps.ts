// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A tap on a notification opens what the bell would. The tap may be what launched the app, so it
 * waits for the screens, and for a meetup to have loaded.
 */
import type { NotifyTarget } from '../domain/notify';
import type { Notifier } from '../notify/Notifier';
import { useEvents } from '../stores/events';
import { useIdentity } from '../stores/identity';
import { navigationRef } from './navigationRef';
import { openTarget } from './notices/openNotice';

const RETRY_MS = 250;
const GIVE_UP_MS = 20_000;

function canOpen(target: NotifyTarget): boolean {
  if (!navigationRef.isReady() || useIdentity.getState().phase !== 'ready')
    return false;
  return (
    target.type !== 'meetup' ||
    (useEvents
      .getState()
      .byCircle[target.circleId]?.events.some(e => e.id === target.eventId) ??
      false)
  );
}

export function attachNotificationTaps(notifier: Notifier): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const stop = notifier.onOpen(target => {
    // The latest tap wins.
    if (timer) clearTimeout(timer);
    const attempt = (waited: number) => {
      timer = null;
      if (canOpen(target)) openTarget(target);
      else if (waited < GIVE_UP_MS)
        timer = setTimeout(() => attempt(waited + RETRY_MS), RETRY_MS);
    };
    attempt(0);
  });
  return () => {
    stop();
    if (timer) clearTimeout(timer);
  };
}
