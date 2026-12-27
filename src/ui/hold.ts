// SPDX-License-Identifier: AGPL-3.0-or-later
/** What a `Pressable` needs to open something when it is held, by finger or by a screen reader. */
import type { PressableProps } from 'react-native';

import { haptics } from './haptics';

/** How long a finger rests on a book before its Edit menu opens. */
export const HOLD_MS = 350;

export type HoldProps = Pick<
  PressableProps,
  | 'onLongPress'
  | 'delayLongPress'
  | 'accessibilityActions'
  | 'onAccessibilityAction'
>;

export const holdProps = (onHold: () => void): HoldProps => ({
  onLongPress: () => {
    haptics.open();
    onHold();
  },
  delayLongPress: HOLD_MS,
  accessibilityActions: [{ name: 'longpress', label: 'Actions' }],
  onAccessibilityAction: event => {
    if (event.nativeEvent.actionName === 'longpress') onHold();
  },
});
