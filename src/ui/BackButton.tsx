// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A way back that a page draws itself, for where the system's header can't be relied on: over the
 * book view (a modal, so what it opens is one too, with no back button on iPhone) and on the
 * Bloom sky.
 */
import React from 'react';
import { HeaderBack } from './HeaderButton';

export function BackButton({ onPress }: { onPress: () => void }) {
  return <HeaderBack onPress={onPress} />;
}

/**
 * Header options with this button in place of the system's, so there is exactly one however the
 * screen is presented.
 */
export function backHeader(navigation: { goBack(): void }) {
  return {
    headerBackVisible: false,
    headerLeft: () => <BackButton onPress={() => navigation.goBack()} />,
  };
}
