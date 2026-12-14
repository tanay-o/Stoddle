// SPDX-License-Identifier: AGPL-3.0-or-later
import { Platform } from 'react-native';
import type { AlertButton } from 'react-native';

/**
 * Three alert buttons in the order each phone needs. iPhone stacks them as given, with the way
 * back last. Android reads them as neutral, negative and positive, so the main action goes last.
 */
export function stackedButtons(
  primary: AlertButton,
  secondary: AlertButton,
  cancel: AlertButton,
): AlertButton[] {
  return Platform.OS === 'android'
    ? [secondary, cancel, primary]
    : [primary, secondary, cancel];
}
