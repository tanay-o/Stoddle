// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Whether nothing else has the reader's attention, for a page that opens by itself: the goals
 * questions and the invitation to the new setup. Never in the launch of a setup or a crash question.
 */
import { useRef } from 'react';
import { useKeyboardState } from 'react-native-keyboard-controller';

import { useBookPhoto } from '../stores/bookPhoto';
import { useCameBack } from '../stores/cameBack';
import { useCrashReport } from '../stores/crashReport';
import { useGoalsPage } from '../stores/goalsPage';
import { useHowWasIt } from '../stores/howWasIt';
import { useIdentity } from '../stores/identity';
import { useImporting } from '../stores/importing';
import { useLibrary } from '../stores/library';
import { useLogPage } from '../stores/logPage';
import { usePageScan } from '../stores/pageScan';
import { useWalkthroughs } from '../stores/walkthroughs';

export function useQuiet(wait: boolean): boolean {
  const goalsOpen = useGoalsPage(state => state.visible);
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
  return (
    libraryLoaded &&
    tipsReady &&
    !goalsOpen &&
    !settingUp &&
    !crashed.current &&
    !wait &&
    !logOpen &&
    !rating &&
    !cameBack &&
    !importing &&
    !scanning &&
    !photographing &&
    !keyboardUp
  );
}
