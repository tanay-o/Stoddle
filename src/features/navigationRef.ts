// SPDX-License-Identifier: AGPL-3.0-or-later
/** The app's navigation container, for the few things that live outside every navigator. */
import { createNavigationContainerRef } from '@react-navigation/native';

export const navigationRef = createNavigationContainerRef();

/** The name of the screen in front, once the container is ready. */
export function currentRouteName(): string | null {
  if (!navigationRef.isReady()) return null;
  const route = navigationRef.getCurrentRoute() as { name: string } | undefined;
  return route?.name ?? null;
}

/**
 * The params for a jump into another tab's stack. `initial: false` keeps the tab's first page
 * underneath when nothing has opened the tab yet; without it the linked page is the tab's only
 * one, with no way back. Every jump into a tab goes through here.
 */
export function nested(screen: string, params?: object) {
  return { screen, params, initial: false } as const;
}

/** Goes to a tab and a screen in its stack, once the container is ready. */
export function goTo(tab: string, screen: string, params?: object): void {
  if (!navigationRef.isReady()) return;
  // The tabs and stacks are typed per navigator; this crosses them on purpose.
  (navigationRef.navigate as (...args: unknown[]) => void)(
    tab,
    nested(screen, params),
  );
}

/** Shelf itself, whatever was open over it. */
export function openShelf(): void {
  if (!navigationRef.isReady()) return;
  (navigationRef.navigate as (...args: unknown[]) => void)('Log', {
    screen: 'LogHome',
    pop: true,
  });
}
