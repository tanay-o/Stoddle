// SPDX-License-Identifier: AGPL-3.0-or-later
/** How worn your copy is (1.2): opened from Your copy and from its Edit (2026-12-26). */
import React from 'react';

import { COPY_CONDITIONS, CONDITION_NAMES } from '../../domain/bookCopy';
import type { BookCopy, CopyCondition } from '../../domain/bookCopy';
import { ActionSheet } from '../../ui/ActionSheet';
import { BlockIcon } from '../../ui/icons';
import { StageBar } from '../../ui/StageBar';
import { copyTop } from '../menuTop';

export const conditionName = (copy: BookCopy | null): string | null =>
  copy?.condition ? CONDITION_NAMES[copy.condition] : null;

export function ConditionSheet({
  visible,
  book,
  copy,
  onChange,
  onClose,
}: {
  visible: boolean;
  book: Parameters<typeof copyTop>[0];
  copy: BookCopy | null;
  onChange: (condition: CopyCondition | null) => void;
  onClose: () => void;
}) {
  return (
    <ActionSheet
      visible={visible}
      title="Condition"
      message="The older it is, the more worn it looks."
      top={copyTop(book, copy?.front)}
      actions={[
        {
          title: 'Not set',
          Icon: BlockIcon,
          chosen: !copy?.condition,
          staysOpen: true,
          onPress: () => onChange(null),
        },
      ]}
      cancelTitle="Done"
      onClose={onClose}
    >
      <StageBar
        label="Condition"
        stages={COPY_CONDITIONS.map(value => CONDITION_NAMES[value])}
        value={copy?.condition ? COPY_CONDITIONS.indexOf(copy.condition) : null}
        onChange={stage => onChange(COPY_CONDITIONS[stage]!)}
      />
    </ActionSheet>
  );
}
