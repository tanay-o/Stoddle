// SPDX-License-Identifier: AGPL-3.0-or-later
import React, { useRef, useState } from 'react';

import { ActionSheet } from './ActionSheet';
import type { SheetAction, SheetTop } from './ActionSheet';

/** What is asked before something the reader just tapped is done. */
export interface Confirmation {
  title?: string;
  message: string;
  /** What it is about, for a menu asked this way: its choices are then a list with icons. */
  top?: SheetTop;
  action: SheetAction;
  /** Other choices, under the first. */
  more?: SheetAction[];
  /** The way back, where "Cancel" would be unclear. */
  cancelTitle?: string;
  /**
   * Run the chosen action only once the sheet has fully closed, for one that leaves the screen or opens
   * another: on iOS a screen change while the sheet is still closing is dropped.
   */
  afterClose?: boolean;
}

/**
 * The confirmation sheet from the bottom. Render `sheet` in the component that asks, so it opens
 * over whatever modal that component is in.
 */
export function useConfirm(): {
  ask: (confirmation: Confirmation) => void;
  sheet: React.ReactNode;
} {
  const [asked, setAsked] = useState<Confirmation | null>(null);
  const later = useRef<(() => void) | null>(null);
  const actions = asked ? [asked.action, ...(asked.more ?? [])] : [];
  return {
    ask: setAsked,
    sheet: (
      <ActionSheet
        visible={asked !== null}
        title={asked?.title}
        message={asked?.message}
        top={asked?.top}
        actions={
          asked?.afterClose
            ? actions.map(action => ({
                ...action,
                onPress: () => {
                  later.current = action.onPress;
                },
              }))
            : actions
        }
        cancelTitle={asked?.cancelTitle}
        onClose={() => setAsked(null)}
        onDismissed={() => {
          const run = later.current;
          later.current = null;
          run?.();
        }}
      />
    ),
  };
}
