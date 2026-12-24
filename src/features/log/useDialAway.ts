// SPDX-License-Identifier: AGPL-3.0-or-later
import { useEffect } from 'react';
import type { NavigationProp, ParamListBase } from '@react-navigation/native';

/** The dial steps away while something fills the screen, as in Chat. */
export function useDialAway(
  navigation: { getParent(): NavigationProp<ParamListBase> | undefined },
  away: boolean,
): void {
  useEffect(() => {
    if (!away) return;
    const tabs = navigation.getParent();
    tabs?.setOptions({ tabBarStyle: { display: 'none' } });
    return () => tabs?.setOptions({ tabBarStyle: undefined });
  }, [away, navigation]);
}
