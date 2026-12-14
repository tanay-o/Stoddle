// SPDX-License-Identifier: AGPL-3.0-or-later
import { useIdentity } from '../../stores/identity';
import { useProfileSheet } from '../../stores/profileSheet';
import { goTo } from '../navigationRef';

/** Someone's profile sheet; your own picture or name opens Me instead. */
export function openProfile(address: string, circleId: string | null): void {
  if (address === useIdentity.getState().address) {
    goTo('Me', 'MeHome');
    return;
  }
  useProfileSheet.getState().open(address, circleId);
}
