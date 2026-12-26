// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The one way to change tabs, for the dial and for a swipe from the screen's edge (1.2, F19): as
 * the stock tab bar does, so listeners and pop-to-top still work.
 */
import { CommonActions } from '@react-navigation/native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';

import { useLogPage } from '../stores/logPage';
import { TAB_ROOTS } from './tabGems';
import type { TabName } from './tabBadges';

type Tabs = Pick<BottomTabBarProps, 'navigation' | 'state'>;

/**
 * The screen a tab has open. A tab not navigated inside has no stack state yet: it is on the
 * screen it was opened with, else its first.
 */
export function openScreen(
  route: BottomTabBarProps['state']['routes'][number],
) {
  const stack = route.state;
  if (stack) return stack.routes[stack.index ?? stack.routes.length - 1]?.name;
  const params = route.params as { screen?: string } | undefined;
  return params?.screen ?? TAB_ROOTS[route.name as TabName];
}

/** Goes to a tab. `after` runs once there: a secondary gem picked on another tab's ring. */
export function goToTab(
  { navigation, state }: Tabs,
  name: TabName | undefined,
  after?: () => void,
  params?: object,
): void {
  const routeIndex = state.routes.findIndex(r => r.name === name);
  const route = state.routes[routeIndex];
  if (!route) return;
  const event = navigation.emit({
    type: 'tabPress',
    target: route.key,
    canPreventDefault: true,
  });
  if (state.index === routeIndex || event.defaultPrevented) return;
  const navigate = () => {
    navigation.dispatch({
      ...CommonActions.navigate(route.name, params ?? route.params),
      target: state.key,
    });
    after?.();
  };
  // An open Log reading page closes first, asking when something was typed.
  const leave = useLogPage.getState().leave;
  if (leave) leave(navigate);
  else navigate();
}
