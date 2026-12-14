// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Changes to a profile reach whoever sees it: the circles that see it get their member doc
 * rewritten, and friends who know it get its new card. A circle that can't be written now catches
 * up at the next change.
 */
import { useProfiles } from './profiles';
import type { ProfilePatch } from './profiles';
import { circlesUsing } from './profiles';
import { rewriteProfiles, writeOwnProfile } from './circles';

const warn = (error: unknown) => console.warn('[profiles]', error);

/** Listeners for a changed profile, such as friends sending its card. */
const changed = new Set<(profileId: string) => Promise<void>>();

export function onProfileChanged(
  fn: (profileId: string) => Promise<void>,
): () => void {
  changed.add(fn);
  return () => changed.delete(fn);
}

async function spread(profileId: string): Promise<void> {
  const circles = await circlesUsing(profileId);
  const results = await Promise.allSettled(circles.map(writeOwnProfile));
  for (const result of results)
    if (result.status === 'rejected') warn(result.reason);
  for (const fn of changed) await fn(profileId).catch(warn);
}

export async function saveProfile(
  id: string,
  patch: ProfilePatch,
): Promise<void> {
  await useProfiles.getState().update(id, patch);
  await spread(id);
}

export async function setVersionShown(
  id: string,
  until: number,
  shown: boolean,
): Promise<void> {
  await useProfiles.getState().setVersionShown(id, until, shown);
  await spread(id);
}

export async function chooseCircleProfile(
  circleId: string,
  profileId: string,
): Promise<void> {
  await useProfiles.getState().setCircle(circleId, profileId);
  await writeOwnProfile(circleId).catch(warn);
}

/** Refuses the first profile. Its circles and friends then see the first profile. */
export async function deleteProfile(id: string): Promise<boolean> {
  const first = useProfiles.getState().profiles[0]?.id;
  if (!(await useProfiles.getState().remove(id))) return false;
  await rewriteProfiles();
  if (first) for (const fn of changed) await fn(first).catch(warn);
  return true;
}
