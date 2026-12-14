// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';

import { localDate } from '../domain/week';
import { useLibrary } from '../stores/library';
import { deviceTimeZone } from '../stores/stats';
import { NumberPrompt } from '../ui/NumberPrompt';

/** Set or remove this year's reading goal, in place: from Log and from Settings → Reading. */
export function GoalPrompt({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const goal = useLibrary(state => state.goal);
  const year = Number(localDate(Date.now(), deviceTimeZone()).slice(0, 4));
  const save = async (value: number | null) => {
    await useLibrary.getState().setGoal(value);
    onClose();
  };
  return (
    <NumberPrompt
      visible={visible}
      heading={`Your goal for ${year}`}
      message="How many books do you mean to finish this year? Only this phone keeps it."
      label="Books"
      action="Save"
      invalid="The goal must be a whole number above 0."
      initial={goal}
      clear={
        goal === null
          ? undefined
          : { title: 'Remove goal', onPress: () => save(null) }
      }
      onCancel={onClose}
      onSave={save}
    />
  );
}
