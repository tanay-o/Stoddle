// SPDX-License-Identifier: AGPL-3.0-or-later
import type { ReaderProfile, ShareField } from '../../domain/profiles';

/** Whether a profile has anything in a field, so a switch for it means something. */
export function hasData(
  p: ReaderProfile,
  field: ShareField,
  pastVersions = 0,
): boolean {
  switch (field) {
    case 'about':
      return p.about !== '';
    case 'pace':
      return p.pace !== null;
    case 'pastVersions':
      return pastVersions > 0;
    default:
      return p[field].length > 0;
  }
}
