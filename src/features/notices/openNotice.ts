// SPDX-License-Identifier: AGPL-3.0-or-later
/** Where a tap on a notice goes (0.12.0): the person, the meetup, the conversation or Bloom. */
import type { Notice } from '../../domain/notices';
import { listOccurrences } from '../../domain/events';
import type { NotifyTarget } from '../../domain/notify';
import { useCircles } from '../../stores/circles';
import { deviceTimeZone } from '../../stores/device';
import { useEvents } from '../../stores/events';
import { goTo } from '../navigationRef';

export function openNotice(
  notice: Pick<Notice, 'ref' | 'kind'>,
  now = Date.now(),
): void {
  const { ref } = notice;
  switch (ref.type) {
    case 'person':
      if (notice.kind === 'friend_review') goTo('Me', 'Review');
      else goTo('Messages', 'Person', { address: ref.address });
      return;
    case 'invite':
      goTo('Circles', 'CirclesList');
      return;
    case 'join':
      useCircles.getState().openCircle(ref.circleId);
      goTo('Circles', 'CircleHome');
      return;
    case 'suggestion':
      useCircles.getState().openCircle(ref.circleId);
      goTo('Circles', 'CircleInfo');
      return;
    case 'meetup': {
      const event = useEvents
        .getState()
        .byCircle[ref.circleId]?.events.find(e => e.id === ref.eventId);
      if (!event) return;
      const next =
        listOccurrences(event, deviceTimeZone()).find(o => o.endsAt >= now) ??
        listOccurrences(event, deviceTimeZone())[0];
      goTo('Events', 'EventDetail', {
        circleId: ref.circleId,
        eventId: ref.eventId,
        n: next?.n ?? 0,
      });
      return;
    }
    case 'conversation':
      if (ref.kind === 'direct') goTo('Messages', 'Direct', { address: ref.id });
      else {
        useCircles.getState().openCircle(ref.id);
        goTo('Circles', 'CircleHome');
      }
      return;
    case 'bloom':
      // In Log's stack, over Notifications, so back returns there.
      goTo('Log', 'Bloom');
  }
}

/** Where a tap on a notification goes: where its notice would, or Log for the reading reminder. */
export function openTarget(target: NotifyTarget, now = Date.now()): void {
  if (target.type === 'log') goTo('Log', 'LogHome');
  // Only a review notice goes somewhere else for the same ref, and none is ever posted.
  else openNotice({ ref: target, kind: 'unread' }, now);
}
