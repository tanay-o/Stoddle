// SPDX-License-Identifier: AGPL-3.0-or-later
/** What onboarding has gathered so far, step by step. Nothing is saved until the last step. */
import { create } from 'zustand';

import type { Goals } from '../domain/goals';
import type { PickPlace } from '../domain/picks';
import { emptyDraft } from '../domain/profiles';
import type { OnboardingDraft } from '../domain/profiles';
import type { SetupWay } from '../domain/setupFlow';

interface DraftState {
  /** Which reader this is, for the pages they see (`domain/setupFlow`). */
  way: SetupWay;
  /** An export that was brought back holds goals. */
  goalsRestored: boolean;
  /** A file or a list brought books in. */
  broughtBooks: boolean;
  draft: OnboardingDraft;
  /** What the goals questions got; null until they are answered. */
  goals: Goals | null;
  /** Where the Stoddle picks go once setup is done (1.2); null for none. */
  picks: PickPlace | null;
  /** The Internet page has been answered: before that, setup looks nothing up. */
  internetAnswered: boolean;
  /** The handle follows the name until it is edited by hand. */
  handleEdited: boolean;
  /** Setup starts, or a file changes what is left to ask. */
  start(
    way: SetupWay,
    known?: Partial<Pick<DraftState, 'draft' | 'goals' | 'goalsRestored'>>,
  ): void;
  brought(): void;
  patch(p: Partial<OnboardingDraft>): void;
  setGoals(goals: Goals): void;
  setPicks(picks: PickPlace | null): void;
  answerInternet(): void;
  setHandleEdited(edited: boolean): void;
  reset(): void;
}

const NOTHING = () => ({
  way: 'first' as SetupWay,
  goalsRestored: false,
  broughtBooks: false,
  draft: emptyDraft(''),
  goals: null,
  picks: null as PickPlace | null,
  internetAnswered: false,
  handleEdited: false,
});

export const useOnboardingDraft = create<DraftState>()(set => ({
  ...NOTHING(),
  start: (way, known = {}) => set({ way, ...known }),
  brought: () => set({ broughtBooks: true }),
  patch: p => set(state => ({ draft: { ...state.draft, ...p } })),
  setGoals: goals => set({ goals }),
  setPicks: picks => set({ picks }),
  answerInternet: () => set({ internetAnswered: true }),
  setHandleEdited: edited => set({ handleEdited: edited }),
  reset: () => set(NOTHING()),
}));

/** Adds or removes one item of a list field. */
export function toggled<T>(list: readonly T[], item: T): T[] {
  return list.includes(item) ? list.filter(x => x !== item) : [...list, item];
}
