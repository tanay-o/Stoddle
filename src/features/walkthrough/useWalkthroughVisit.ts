// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A screen says it's being visited, so the walkthrough due there can start. It waits while the
 * keyboard is up, while Log reading is open over another screen or How was it? asks, and until the dial's launch
 * intro has finished (`WalkthroughWait`, set by MainTabs).
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import { NavigationContext } from '@react-navigation/native';
import { useKeyboardState } from 'react-native-keyboard-controller';

import type { WalkthroughScreen } from '../../domain/walkthroughs';
import { useHowWasIt } from '../../stores/howWasIt';
import { useLogPage } from '../../stores/logPage';
import { useWalkthroughs } from '../../stores/walkthroughs';

/** True while nothing may start yet: the launch reveal or the dial's intro is still on. */
export const WalkthroughWait = createContext(false);

/** The intro plays once a launch; once it has finished, a remount of the tabs needn't wait for it. */
let introFinished = false;

/** Lets the wait start over. For tests only. */
export function resetWalkthroughIntro(): void {
  introFinished = false;
}

/**
 * Whether walkthroughs wait for the launch: until the app is revealed and, when the dial's intro
 * plays this launch, until it has finished. `introShown` goes to the dial's `onIntroShown`.
 */
export function useIntroWait(
  revealed: boolean,
  intro: boolean,
): { wait: boolean; introShown: () => void } {
  const [finished, setFinished] = useState(introFinished);
  const introShown = useCallback(() => {
    introFinished = true;
    setFinished(true);
  }, []);
  return { wait: !revealed || (intro && !finished), introShown };
}

/** Whether the screen this hook sits in is focused; outside a navigator, always. */
function useFocused(): boolean {
  const navigation = useContext(NavigationContext);
  const [focused, setFocused] = useState(() => navigation?.isFocused() ?? true);
  useEffect(() => {
    if (!navigation) return undefined;
    setFocused(navigation.isFocused());
    const offFocus = navigation.addListener('focus', () => setFocused(true));
    const offBlur = navigation.addListener('blur', () => setFocused(false));
    return () => {
      offFocus();
      offBlur();
    };
  }, [navigation]);
  return focused;
}

export function useWalkthroughVisit(
  screen: WalkthroughScreen,
  options: { waitFor?: boolean } = {},
): void {
  const focused = useFocused();
  const keyboardUp = useKeyboardState(keyboard => keyboard.isVisible);
  const logOpen = useLogPage(state => state.open !== null);
  // After a session, How was it? asks first; a walkthrough never shows over it.
  const asking = useHowWasIt(state => state.request !== null);
  const launchWait = useContext(WalkthroughWait);
  const loaded = useWalkthroughs(state => state.loaded);
  const blocked =
    keyboardUp ||
    asking ||
    launchWait ||
    options.waitFor === true ||
    (logOpen && screen !== 'LogPage');

  useEffect(() => {
    if (focused && loaded) useWalkthroughs.getState().visit(screen, blocked);
  }, [focused, loaded, blocked, screen]);

  useEffect(() => {
    if (!focused) return undefined;
    return () => useWalkthroughs.getState().leave(screen);
  }, [focused, screen]);
}
