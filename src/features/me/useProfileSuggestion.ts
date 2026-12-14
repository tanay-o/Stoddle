// SPDX-License-Identifier: AGPL-3.0-or-later
/** The quiet card on Me: an extra profile from your interests, until added or dismissed. */
import { canAddProfile, profileSuggestions } from '../../domain/profiles';
import { useProfiles } from '../../stores/profiles';

export function useProfileSuggestion(): {
  suggestion: string | null;
  dismissSuggestion(label: string): void;
} {
  const profiles = useProfiles(state => state.profiles);
  const dismissed = useProfiles(state => state.dismissed);
  const first = profiles[0];
  const suggestion =
    first && canAddProfile(profiles.length)
      ? (profileSuggestions(
          first.interests.filter(i => !dismissed.includes(i)),
          profiles.map(p => p.label),
        )[0] ?? null)
      : null;
  return {
    suggestion,
    dismissSuggestion: label => {
      useProfiles.getState().dismissSuggestion(label).catch(() => {});
    },
  };
}
