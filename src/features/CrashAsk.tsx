// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * After a crash, the next launch asks once whether to send a report (spec F17). MainTabs holds it,
 * so it never shows during onboarding. It waits for the launch animation, and for anything else
 * that has the reader's attention: a walkthrough, Log reading, How was it? or the keyboard.
 */
import React, { useEffect, useRef, useState } from 'react';
import { useKeyboardState } from 'react-native-keyboard-controller';

import { useCrashReport } from '../stores/crashReport';
import { useHowWasIt } from '../stores/howWasIt';
import { useLogPage } from '../stores/logPage';
import { useWalkthroughs } from '../stores/walkthroughs';
import { ActionSheet } from '../ui/ActionSheet';
import { goTo } from './navigationRef';

/** How long nothing else may be showing first; a walkthrough due at launch starts within it. */
export const CRASH_ASK_MS = 1000;

const warn = (error: unknown) => console.warn('[crash]', error);

/** `wait`: the launch reveal or the dial's intro is still on. */
export function CrashAsk({ wait }: { wait: boolean }) {
  const waiting = useCrashReport(state => state.report !== null);
  const tipsReady = useWalkthroughs(
    state => state.loaded && state.active === null,
  );
  const logOpen = useLogPage(state => state.open !== null);
  const rating = useHowWasIt(state => state.request !== null);
  const keyboardUp = useKeyboardState(keyboard => keyboard.isVisible);
  const [phase, setPhase] = useState<'waiting' | 'open' | 'answered'>(
    'waiting',
  );
  const seeing = useRef(false);
  const clear =
    waiting && tipsReady && !wait && !logOpen && !rating && !keyboardUp;

  useEffect(() => {
    if (!clear || phase !== 'waiting') return undefined;
    const timer = setTimeout(() => {
      setPhase('open');
      useCrashReport.getState().asked().catch(warn);
    }, CRASH_ASK_MS);
    return () => clearTimeout(timer);
  }, [clear, phase]);

  return (
    <ActionSheet
      visible={phase === 'open'}
      title="Stoddle closed by itself last time"
      message="Would you send a report? You'll see all of it first."
      actions={[
        {
          title: 'See the report',
          onPress: () => {
            seeing.current = true;
          },
        },
      ]}
      cancelTitle="Not now"
      onClose={() => setPhase('answered')}
      // On iOS a page opened while the sheet is still closing is dropped.
      onDismissed={() => {
        if (seeing.current) goTo('Me', 'CrashReport');
        else useCrashReport.getState().forget();
      }}
    />
  );
}
