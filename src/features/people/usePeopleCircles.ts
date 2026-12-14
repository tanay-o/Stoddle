// SPDX-License-Identifier: AGPL-3.0-or-later
/** Which of your circles each person is in now, from the circles' own members. */
import { useMemo } from 'react';

import { useEvents } from '../../stores/events';

export function usePeopleCircles(): Map<string, string[]> {
  const byCircle = useEvents(state => state.byCircle);
  return useMemo(() => {
    const circles = new Map<string, string[]>();
    for (const circle of Object.values(byCircle))
      for (const member of circle.members)
        circles.set(member.address, [
          ...(circles.get(member.address) ?? []),
          circle.circleName,
        ]);
    return circles;
  }, [byCircle]);
}
