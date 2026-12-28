// SPDX-License-Identifier: AGPL-3.0-or-later
/** A finger resting on a cover that takes gestures: the 3D book, and the big cover of a book's page. */
import { Gesture } from 'react-native-gesture-handler';

import { haptics } from './haptics';
import { HOLD_MS } from './hold';

export const holdGesture = (onHold: () => void) =>
  Gesture.LongPress()
    .minDuration(HOLD_MS)
    .runOnJS(true)
    .onStart(() => {
      haptics.open();
      onHold();
    });
