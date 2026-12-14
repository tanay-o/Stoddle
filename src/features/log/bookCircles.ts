// SPDX-License-Identifier: AGPL-3.0-or-later
/** The circles a library book counts in, for its badges and the glow, and opening one from Log. */
import type { NavigationProp, ParamListBase } from '@react-navigation/native';

import { useCircles } from '../../stores/circles';
import type { CircleSummary } from '../../stores/circles';
import { linksOf } from '../../stores/library';
import type { BadgeCircle } from '../../ui/CircleBadges';
import { nested } from '../navigationRef';
import { DEFAULT_PLACE } from '../../domain/paintingPlace';
import type { Focus } from '../../domain/paintingPlace';

type Links = Parameters<typeof linksOf>[0];

/** In the order the book was added to them. Circles this phone has left are skipped. */
export function circlesOfBook(
  links: Links,
  circles: CircleSummary[],
  bookId: string,
): BadgeCircle[] {
  return linksOf(links, bookId)
    .map(link => circles.find(c => c.id === link.circleId))
    .filter((c): c is CircleSummary => !!c)
    .map(c => ({
      id: c.id,
      name: c.name,
      binding: c.binding,
      background: c.background ?? null,
      backgroundPlace: c.backgroundPlace,
    }));
}

/** That painting with where its circle placed it behind Reading now (0.11.1), or null. */
export function readingPainting(
  circles: BadgeCircle[],
): { id: number; focus: Focus } | null {
  const circle = circles.find(c => c.background);
  if (!circle?.background) return null;
  return {
    id: circle.background,
    focus: (circle.backgroundPlace ?? DEFAULT_PLACE).reading,
  };
}

/** Opens a circle on the Circles tab. */
export function openCircleFrom(
  navigation: Pick<NavigationProp<ParamListBase>, 'getParent'>,
  id: string,
): void {
  useCircles.getState().openCircle(id);
  navigation.getParent()?.navigate('Circles', nested('CircleHome'));
}
