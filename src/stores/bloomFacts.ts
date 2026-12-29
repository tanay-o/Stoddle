// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The one-time things already done on this phone, for Bloom's back-pay at launch. Read from the
 * phone's own storage and the mesh, not from other stores, so it is right however early it runs.
 */
import { photographedBooks } from '../data/bookCopies';
import { listCircleIds } from '../data/circles';
import { kvGet } from '../data/kv';
import type { onceBackPay } from '../domain/bloom';
import { GEMS, parseGemList } from '../domain/gems';
import { cleanAbout } from '../domain/profile';
import { KV_DIAL_GEMS, KV_GEMS_EARNED } from './gems';
import { KV_PROFILE_ABOUT, KV_PROFILE_PICTURE } from './identity';
import { services } from './services';

export type BloomDone = Parameters<typeof onceBackPay>[0];

/**
 * Gems earned (not the ones every phone has), whether the dial was ever arranged, and the circles
 * you are in: an admin's count as created, a member's as joined. A circle whose roles can't be
 * read yet (sync not running) is left for a later launch. And the books photographed whole.
 */
export async function bloomDone(): Promise<BloomDone> {
  const { db: dbPromise, mesh } = services();
  const db = await dbPromise;
  const [earned, dial, picture, about, circleIds, photographed] =
    await Promise.all([
      kvGet(db, KV_GEMS_EARNED),
      kvGet(db, KV_DIAL_GEMS),
      kvGet(db, KV_PROFILE_PICTURE),
      kvGet(db, KV_PROFILE_ABOUT),
      listCircleIds(db),
      photographedBooks(db),
    ]);
  const always = new Set(GEMS.filter(g => g.always).map(g => g.id));
  const circlesCreated: string[] = [];
  const circlesJoined: string[] = [];
  const me = mesh.address();
  if (me)
    for (const id of circleIds) {
      const role = await mesh
        .roles(id)
        .then(roles => roles[me])
        .catch(() => undefined);
      if (role === 'admin') circlesCreated.push(id);
      else if (role === 'member') circlesJoined.push(id);
    }
  return {
    picture: picture !== null && picture !== 'initials',
    about: cleanAbout(about) !== '',
    dial: dial !== null,
    circlesCreated,
    circlesJoined,
    gems: parseGemList(earned).filter(id => !always.has(id)),
    photographed,
  };
}
