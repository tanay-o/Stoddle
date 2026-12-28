// SPDX-License-Identifier: AGPL-3.0-or-later
/** Goes from one page of setup to the next one this reader sees (`domain/setupFlow`). */
import { useCallback } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { bookLookup } from '../../data/bookLookup';
import { pageAfter, setupPages } from '../../domain/setupFlow';
import type { SetupPage } from '../../domain/setupFlow';
import { useAppearance } from '../../stores/appearance';
import { useLibrary } from '../../stores/library';
import { useOnboardingDraft } from '../../stores/onboardingDraft';
import type { OnboardingParams } from './OnboardingNavigator';

const ROUTES = {
  name: 'Name',
  look: 'Look',
  theme: 'Theme',
  genres: 'Genres',
  style: 'ReadStyle',
  languages: 'Languages',
  interests: 'Interests',
  internet: 'Internet',
  nearby: 'Nearby',
  share: 'Share',
  book: 'FirstBook',
  picks: 'Picks',
  closing: 'Closing',
} as const satisfies Record<SetupPage, keyof OnboardingParams>;

/** `from` is the page being left; null starts at the first. */
export function useSetupNext(from: SetupPage | null): () => void {
  const navigation =
    useNavigation<NativeStackNavigationProp<OnboardingParams>>();
  return useCallback(() => {
    const go = (online: boolean) => {
      const { way, broughtBooks } = useOnboardingDraft.getState();
      const pages = setupPages({
        way,
        broughtBooks,
        internet: useAppearance.getState().internet,
        online,
        picksOffered: !useLibrary
          .getState()
          .books.some(book => book.pick || book.stoddle),
      });
      navigation.navigate(ROUTES[from ? pageAfter(from, pages) : pages[0]]);
    };
    // Only the picks turn on being online, right after the first book.
    if (from !== 'book') go(true);
    else
      bookLookup()
        .online()
        .catch(() => false)
        .then(go);
  }, [from, navigation]);
}
