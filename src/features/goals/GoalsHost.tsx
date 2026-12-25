// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The goals questions over the tabs and the dial (F22), opening from the dial and closing into it.
 * They are opened from the year on the dial, Me, Shelf's goal tile and Settings → Reading. They
 * also open by themselves: once, the first time, then each January (`goalsDue`). They wait for the
 * launch, a walkthrough and anything else that has the reader's attention, and never come in the
 * same launch as the crash question or setup.
 */
import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useKeyboardState } from 'react-native-keyboard-controller';
import {
  ReduceMotion,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { dialYear, goalYear, goalsDue } from '../../domain/goals';
import { useBookPhoto } from '../../stores/bookPhoto';
import { useCameBack } from '../../stores/cameBack';
import { useCrashReport } from '../../stores/crashReport';
import { deviceTimeZone } from '../../stores/device';
import { useGoalsPage } from '../../stores/goalsPage';
import { useHowWasIt } from '../../stores/howWasIt';
import { useIdentity } from '../../stores/identity';
import { useImporting } from '../../stores/importing';
import { useLibrary } from '../../stores/library';
import { useLogPage } from '../../stores/logPage';
import { usePageScan } from '../../stores/pageScan';
import { useWalkthroughs } from '../../stores/walkthroughs';
import { CentreWipe } from '../../ui/CentreWipe';
import { dialBottom } from '../../ui/dialInset';
import { ease } from '../../ui/motion';
import { sizes } from '../../ui/theme';
import { GoalsFlow } from './GoalsFlow';

/** How long nothing else may be showing before they open by themselves. */
export const GOALS_ASK_MS = 1500;

const warn = (error: unknown) => console.warn('[goals]', error);
const OPENS = {
  duration: 420,
  easing: ease.inOut,
  reduceMotion: ReduceMotion.Never,
};

export function GoalsHost({ wait }: { wait: boolean }) {
  useAsk(wait);
  const visible = useGoalsPage(state => state.visible);
  const still = useReducedMotion();
  const open = useSharedValue(0);
  /** Drawn while it opens, shows and closes. */
  const [shown, setShown] = useState(false);
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (visible) {
      setShown(true);
      open.value = still ? 1 : withTiming(1, OPENS);
      return;
    }
    const gone = () => setShown(false);
    if (still || open.value === 0) {
      open.value = 0;
      gone();
    } else
      open.value = withTiming(0, OPENS, done => {
        if (done) scheduleOnRN(gone);
      });
  }, [visible, still, open]);

  if (!shown) return null;
  const now = Date.now();
  const timeZone = deviceTimeZone();
  const { close, save } = useGoalsPage.getState();
  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents={visible ? 'auto' : 'none'}
      testID="goals-host"
    >
      <CentreWipe
        open={open}
        width={width}
        height={height}
        y={height - dialBottom(insets.bottom) - sizes.dial / 2}
      >
        <GoalsFlow
          year={goalYear(now, timeZone)}
          initial={useLibrary.getState().goals}
          turnsInto={dialYear(now, timeZone)}
          onLeave={close}
          onDone={goals => {
            save(goals).catch(warn);
            close();
          }}
        />
      </CentreWipe>
    </View>
  );
}

/** Opens the questions by themselves when they are due and nothing else is going on. */
function useAsk(wait: boolean) {
  const loaded = useGoalsPage(state => state.loaded);
  const handledFor = useGoalsPage(state => state.handledFor);
  const visible = useGoalsPage(state => state.visible);
  const libraryLoaded = useLibrary(state => state.loaded);
  const settingUp = useIdentity(state => state.onboardedThisLaunch);
  const crash = useCrashReport(state => state.report !== null);
  const crashed = useRef(false);
  if (crash) crashed.current = true;
  const tipsReady = useWalkthroughs(
    state => state.loaded && state.active === null,
  );
  const logOpen = useLogPage(state => state.open !== null);
  const rating = useHowWasIt(state => state.request !== null);
  const cameBack = useCameBack(state => state.loanId !== null);
  const importing = useImporting(state => state.open);
  const scanning = usePageScan(state => state.open !== null);
  const photographing = useBookPhoto(state => state.open !== null);
  const keyboardUp = useKeyboardState(keyboard => keyboard.isVisible);
  const clear =
    loaded &&
    libraryLoaded &&
    tipsReady &&
    !visible &&
    !settingUp &&
    !crashed.current &&
    !wait &&
    !logOpen &&
    !rating &&
    !cameBack &&
    !importing &&
    !scanning &&
    !photographing &&
    !keyboardUp;
  useEffect(() => {
    if (!clear || !goalsDue(handledFor, Date.now(), deviceTimeZone()))
      return undefined;
    const timer = setTimeout(() => {
      const page = useGoalsPage.getState();
      page.show();
      page.handled().catch(warn);
    }, GOALS_ASK_MS);
    return () => clearTimeout(timer);
  }, [clear, handledFor]);
}
