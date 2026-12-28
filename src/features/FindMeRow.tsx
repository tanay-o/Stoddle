// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The Visible nearby switch, the same wherever it stands: Settings, setup, My code, Add a friend and
 * New message (1.2, user-approved pictures 2026-12-28).
 */
import React from 'react';

import { useHello } from '../stores/hello';
import { SwitchRow } from '../ui/FormRows';
import { NearbyIcon } from '../ui/icons';
import { sizes, useColors } from '../ui/theme';

const warn = (error: unknown) => console.warn('[visible]', error);

export const FIND_ME = 'Let people nearby find me';
export const HIDDEN_PAIR =
  "If your friend is hidden too, your phones won't find each other.";

export function FindMeRow({
  detail,
  value,
  onChange,
}: {
  detail?: string;
  /** Setup keeps its own until Next; elsewhere it is the saved choice. */
  value?: boolean;
  onChange?: (on: boolean) => void;
}) {
  const colors = useColors();
  const visible = useHello(state => state.visible);
  return (
    <SwitchRow
      title={FIND_ME}
      detail={detail}
      left={<NearbyIcon color={colors.buckram} size={sizes.menuIcon} />}
      value={value ?? visible}
      onChange={
        onChange ?? (on => useHello.getState().setVisible(on).catch(warn))
      }
      trackOn={colors.buckram}
    />
  );
}
