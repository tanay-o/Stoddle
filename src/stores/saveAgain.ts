// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The end of setup taken again (1.2): the profile in use gets what was answered, or a new one is
 * added beside it and becomes the one in use. Circles and friends go on seeing the profile they
 * saw. Apart from `setupAgain`, which the identity store reads.
 */
import { draftFromProfile, emptyDraft } from '../domain/profiles';
import type { OnboardingDraft } from '../domain/profiles';
import { validateDisplayName } from '../domain/validate';
import { useIdentity } from './identity';
import { useProfiles } from './profiles';
import { saveProfile } from './profileSync';
import { useSetupAgain } from './setupAgain';

/** What setup starts from: the profile in use, or an empty page for a new one. */
export function draftForAgain(way: 'keep' | 'new'): OnboardingDraft {
  const active = useProfiles.getState().active();
  return way === 'keep' && active ? draftFromProfile(active) : emptyDraft('');
}

/** Saves it. False, with nothing changed, for a name that can't be used or a sixth profile. */
export async function saveAgain(
  way: 'keep' | 'new',
  draft: OnboardingDraft,
): Promise<boolean> {
  const name = draft.name.trim();
  if (!validateDisplayName(name)) return false;
  const profiles = useProfiles.getState();
  if (way === 'keep') {
    const active = profiles.active();
    if (!active) return false;
    if (name !== active.name) await useIdentity.getState().rename(name);
    await saveProfile(active.id, { ...draft, name });
  } else {
    const id = await profiles.addFromDraft({ ...draft, name });
    if (id === null) return false;
    await useProfiles.getState().setActive(id);
  }
  await useSetupAgain.getState().handled();
  return true;
}
