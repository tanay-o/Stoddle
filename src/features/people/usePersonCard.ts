// SPDX-License-Identifier: AGPL-3.0-or-later
/** The ShareCard to display for a person (from a shared circle or friendship) and what is in common. */
import { useMemo } from 'react';

import { shortAddress } from '../../domain/docs';
import type { ProfileLook } from '../../domain/profile';
import { inCommon } from '../../domain/shareCard';
import type { ShareCard } from '../../domain/shareCard';
import { useCircle } from '../../stores/circle';
import { useEvents } from '../../stores/events';
import { useFriends } from '../../stores/friends';
import { useProfiles } from '../../stores/profiles';

export function fallbackCard(
  name: string,
  about: string,
  look: ProfileLook | undefined,
): ShareCard {
  return {
    name,
    handle: '',
    symbol: look?.symbol ?? null,
    colour: look?.colour ?? null,
    about: about || null,
    genres: [],
    formats: [],
    pace: null,
    languages: [],
    interests: [],
    favourites: [],
    pastNames: [],
  };
}

export function usePersonCard(
  address: string | null,
  circleId?: string | null,
): { card: ShareCard | null; common: string[] } {
  const activeCircleId = useCircle(state => state.circleId);
  const circleMember = useCircle(state =>
    address ? state.members.find(m => m.address === address) : undefined,
  );
  const byCircle = useEvents(state => state.byCircle);
  const friendCard = useFriends(state =>
    address ? (state.friends.find(f => f.address === address)?.card ?? null) : null,
  );
  const activeProfile = useProfiles(state => state.active());

  return useMemo(() => {
    if (!address) return { card: null, common: [] };
    let card: ShareCard | null = null;
    if (circleId && circleId === activeCircleId && circleMember) {
      card =
        circleMember.card ??
        fallbackCard(
          circleMember.name ?? shortAddress(address),
          circleMember.about,
          circleMember.look,
        );
    } else if (friendCard) {
      card = friendCard;
    } else if (circleMember) {
      card =
        circleMember.card ??
        fallbackCard(
          circleMember.name ?? shortAddress(address),
          circleMember.about,
          circleMember.look,
        );
    } else {
      for (const circle of Object.values(byCircle)) {
        const found = circle.members.find(m => m.address === address);
        if (found) {
          card =
            found.card ??
            fallbackCard(found.name, found.about, found.look);
          break;
        }
      }
    }
    const common =
      activeProfile && card ? inCommon(activeProfile, card) : [];
    return { card, common };
  }, [address, circleId, activeCircleId, circleMember, friendCard, byCircle, activeProfile]);
}
