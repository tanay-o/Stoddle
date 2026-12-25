// SPDX-License-Identifier: AGPL-3.0-or-later
/** Restores a Stoddle export in setup, and goes on with the pages it leaves to ask. */
import { hasGoals } from '../../domain/goals';
import { restore } from '../../stores/exportData';
import type { RestorePlan } from '../../domain/exportData';
import { useLibrary } from '../../stores/library';
import { useOnboardingDraft } from '../../stores/onboardingDraft';
import { useProfiles } from '../../stores/profiles';

/** False when the export has no profile in it: its books are in, and setup asks for the rest. */
export async function bringBack(plan: RestorePlan): Promise<boolean> {
  await restore(plan);
  const setup = useOnboardingDraft.getState();
  if (plan.counts.newBooks > 0) setup.brought();
  const main = useProfiles.getState().active();
  if (!main) return false;
  await useLibrary.getState().refresh();
  // Setup finishes on the restored main profile; no new profile is made.
  setup.patch({ name: main.name, handle: main.handle, genres: main.genres });
  setup.start('restored', {
    goalsRestored: hasGoals(useLibrary.getState().goals),
  });
  return true;
}
