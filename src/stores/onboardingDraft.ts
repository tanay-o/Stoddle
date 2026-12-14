// SPDX-License-Identifier: AGPL-3.0-or-later
/** What onboarding has gathered so far, step by step. Nothing is saved until the last step. */
import { create } from 'zustand';

import { emptyDraft } from '../domain/profiles';
import type { OnboardingDraft } from '../domain/profiles';

interface DraftState {
  draft: OnboardingDraft;
  /** The handle follows the name until it is edited by hand. */
  handleEdited: boolean;
  patch(p: Partial<OnboardingDraft>): void;
  setHandleEdited(edited: boolean): void;
  reset(): void;
}

export const useOnboardingDraft = create<DraftState>()(set => ({
  draft: emptyDraft(''),
  handleEdited: false,
  patch: p => set(state => ({ draft: { ...state.draft, ...p } })),
  setHandleEdited: edited => set({ handleEdited: edited }),
  reset: () => set({ draft: emptyDraft(''), handleEdited: false }),
}));

/** Adds or removes one item of a list field. */
export function toggled<T>(list: readonly T[], item: T): T[] {
  return list.includes(item) ? list.filter(x => x !== item) : [...list, item];
}
