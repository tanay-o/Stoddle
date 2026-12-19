// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The nav dial floats over every tab: screens run the full height and their content scrolls behind
 * it. These say how much room the dial takes at the bottom, so a screen can pad its content to end
 * above it.
 */
import { useContext } from 'react';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { sizes, spacing } from './theme';

/** Where the dial's bottom edge sits above the screen's: the safe area (at least 8 pt) and 4 pt. */
export function dialBottom(bottomInset: number): number {
  return Math.max(bottomInset, spacing.sm) + spacing.xs;
}

/** The space the dial takes at the bottom: the safe area (at least 8 pt), then its clearance. */
export function dialSpace(bottomInset: number): number {
  return Math.max(bottomInset, spacing.sm) + sizes.dialClearance;
}

/** How far the mist behind the dial reaches above the dial's space, in the middle. */
const MIST_OVER = 52;
/** The mist's top is too faint to see for this much, so content can end inside it. */
const MIST_FAINT = 12;

/** How tall the mist behind the dial is (`DialMist`). */
export function mistHeight(bottomInset: number): number {
  return dialSpace(bottomInset) + MIST_OVER;
}

/** Where in the lifted mist the dial's name has its top: in the thick of it, as a share of its height. */
const NAME_AT = 0.65;

/** How tall the mist stands behind the open dial, for a name whose top is this far up the screen. */
export function liftedMist(nameTop: number): number {
  return Math.round(nameTop / NAME_AT);
}

/** The bottom padding a screen's content takes, so its last row ends clear of the dial's mist. */
export function dialInset(bottomInset: number): number {
  return mistHeight(bottomInset) - MIST_FAINT;
}

/** `mistHeight` for this phone's safe area. */
export function useMistHeight(): number {
  return mistHeight(useContext(SafeAreaInsetsContext)?.bottom ?? 0);
}

/** `dialInset` for this phone's safe area (none outside a safe-area provider). */
export function useDialInset(): number {
  return dialInset(useContext(SafeAreaInsetsContext)?.bottom ?? 0);
}
