// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The pull-up menu that picks a shelf (1.2; the user's design, 2026-12-26): the book standing out of
 * it, then each shelf with its symbol. A tap is the choice. Move to, Search and adding a book share it.
 */
import React from 'react';

import type { BookStatus } from '../../domain/library';
import { ActionSheet } from '../../ui/ActionSheet';
import type { SheetTop } from '../../ui/ActionSheet';
import { PILE_ICONS, PILE_ORDER, PILE_TITLES } from './piles';

export function ShelfMenu({
  visible,
  title = 'Add to my shelf',
  top,
  shelves = PILE_ORDER,
  chosen,
  onPick,
  onClose,
  onDismissed,
}: {
  visible: boolean;
  title?: string;
  top: SheetTop | undefined;
  shelves?: readonly BookStatus[];
  /** Ticked: the shelf the last book went on, say. */
  chosen?: BookStatus;
  onPick: (shelf: BookStatus) => void;
  onClose: () => void;
  /** Once it has gone: a choice that opens a screen or another box waits for this. */
  onDismissed?: () => void;
}) {
  return (
    <ActionSheet
      visible={visible}
      title={title}
      top={top}
      actions={shelves.map(shelf => ({
        title: PILE_TITLES[shelf],
        Icon: PILE_ICONS[shelf],
        ...(shelf === chosen ? { chosen: true } : {}),
        onPress: () => onPick(shelf),
      }))}
      onClose={onClose}
      onDismissed={onDismissed}
    />
  );
}
