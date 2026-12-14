// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Confirmation } from '../../ui/useConfirm';

/** What is asked before someone is blocked, from their page or from a held conversation. */
export function blockConfirmation(
  name: string,
  onPress: () => void,
): Confirmation {
  return {
    message: `Messages from ${name} will no longer reach this phone. They won't be told.`,
    action: { title: 'Block', destructive: true, onPress },
  };
}
