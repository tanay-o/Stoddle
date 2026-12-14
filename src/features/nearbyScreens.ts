// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The screens that work over the nearby mesh, where the dial's mist shows how nearby sync is
 * (user's decision 2026-12-14): every circle, message and meetup screen, lending, and Friends.
 */
import type { TabName } from './tabBadges';

/** Tabs whose every screen is nearby. */
const NEARBY_TABS: ReadonlySet<TabName> = new Set<TabName>([
  'Circles',
  'Messages',
  'Events',
]);

/** Nearby screens in the other tabs. */
const NEARBY_SCREENS: Partial<Record<TabName, ReadonlySet<string>>> = {
  Log: new Set(['Lend']),
  Me: new Set(['Friends']),
};

/** True when the screen open in a tab uses the nearby mesh. */
export function isNearbyScreen(
  tab: TabName,
  screen: string | undefined,
): boolean {
  if (NEARBY_TABS.has(tab)) return true;
  return screen !== undefined && (NEARBY_SCREENS[tab]?.has(screen) ?? false);
}
