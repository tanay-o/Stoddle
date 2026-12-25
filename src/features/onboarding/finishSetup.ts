// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Saves what setup gathered, on its last page: the profile first, then the goals, then the picks. A
 * part that is done isn't done again when the reader taps Try again. The phone counts as set up once
 * the profile is saved, so closing the app after that loses nothing.
 */
import { hasGoals } from '../../domain/goals';
import { useGoalsPage } from '../../stores/goalsPage';
import { useIdentity } from '../../stores/identity';
import { useLibrary } from '../../stores/library';
import { useOnboardingDraft } from '../../stores/onboardingDraft';
import { saveAgain } from '../../stores/saveAgain';

export interface Saved {
  profile: boolean;
  goals: boolean;
  picks: boolean;
}

/** False when a part didn't save; `saved` says which are in. */
export async function saveEverything(saved: Saved): Promise<boolean> {
  const { way, draft, goals, picks } = useOnboardingDraft.getState();
  if (!saved.profile) {
    const ok =
      way === 'keep' || way === 'new'
        ? await saveAgain(way, draft)
        : await useIdentity.getState().saveSetup(draft);
    if (!ok) return false;
    saved.profile = true;
  }
  if (!saved.goals) {
    const page = useGoalsPage.getState();
    if (goals) await page.save(goals);
    else {
      // An export's own goals aren't asked for again this year.
      await useLibrary.getState().refresh();
      if (hasGoals(useLibrary.getState().goals)) await page.handled();
    }
    saved.goals = true;
  }
  if (!saved.picks) {
    if (picks) await useLibrary.getState().addPicks(draft.genres, picks);
    saved.picks = true;
  }
  return true;
}
