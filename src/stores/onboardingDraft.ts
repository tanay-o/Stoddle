// SPDX-License-Identifier: AGPL-3.0-or-later
/** What onboarding has gathered so far, step by step. Nothing is saved until the last step. */
import { create } from 'zustand';

import type { Goals } from '../domain/goals';
import type { PickPlace } from '../domain/picks';
import { emptyDraft } from '../domain/profiles';
import type { OnboardingDraft } from '../domain/profiles';

interface DraftState {
  draft: OnboardingDraft;
  /** What the goals questions got; null until they are answered. */
  goals: Goals | null;
  /** The Internet page has been answered: before that, setup looks nothing up. */
  internetAnswered: boolean;
  /** Where the Stoddle picks go once setup is done (1.2); null for none. */
  picks: PickPlace | null;
  /** The handle follows the name until it is edited by hand. */
  handleEdited: boolean;
  patch(p: Partial<OnboardingDraft>): void;
  setGoals(goals: Goals): void;
  answerInternet(): void;
  setPicks(picks: PickPlace | null): void;
  setHandleEdited(edited: boolean): void;
  reset(): void;
}

export const useOnboardingDraft = create<DraftState>()(set => ({
  draft: emptyDraft(''),
  goals: null,
  internetAnswered: false,
  handleEdited: false,
  patch: p => set(state => ({ draft: { ...state.draft, ...p } })),
  setGoals: goals => set({ goals }),
  answerInternet: () => set({ internetAnswered: true }),
  picks: null,
  setPicks: picks => set({ picks }),
  setHandleEdited: edited => set({ handleEdited: edited }),
  reset: () =>
    set({
      draft: emptyDraft(''),
      goals: null,
      internetAnswered: false,
      picks: null,
      handleEdited: false,
    }),
}));

/** Adds or removes one item of a list field. */
export function toggled<T>(list: readonly T[], item: T): T[] {
  return list.includes(item) ? list.filter(x => x !== item) : [...list, item];
}
