// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Plays each celebration: its haptic (the Haptics switch decides), and for milestones the
 * confetti (the Celebrations switch and Reduce Motion decide). Mounted once, over everything.
 */
import React, { useEffect, useState } from 'react';

import { hasConfetti } from '../domain/celebrations';
import { useAppearance } from '../stores/appearance';
import { useCelebrate } from '../stores/celebrate';
import { Confetti } from '../ui/Confetti';
import { haptics } from '../ui/haptics';

export function Celebrations() {
  const [burst, setBurst] = useState(0);

  useEffect(
    () =>
      useCelebrate.subscribe((state, previous) => {
        if (state.count === previous.count || !state.kind) return;
        haptics.celebrate(state.kind);
        if (hasConfetti(state.kind) && useAppearance.getState().celebrations)
          setBurst(n => n + 1);
      }),
    [],
  );

  return <Confetti burst={burst} />;
}
