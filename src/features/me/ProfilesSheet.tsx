// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The edit button on your picture on Me (1.1): which profile is your default, then What others see
 * and Friends. Choosing one makes it the main profile and the one you're on; circles and friends
 * keep the one they see now (`setMain`).
 */
import React, { useRef } from 'react';
import { View } from 'react-native';

import type { Rect } from '../../domain/coverFlight';
import { canAddProfile } from '../../domain/profiles';
import { useFriends } from '../../stores/friends';
import { useProfiles } from '../../stores/profiles';
import { Avatar } from '../../ui/Avatar';
import { Group, Row } from '../../ui/Group';
import { GrowSheet } from '../../ui/GrowSheet';
import { haptics } from '../../ui/haptics';
import { insets, sizes } from '../../ui/theme';

export type ProfilesSheetPlace = 'Profiles' | 'Share' | 'Friends';

export function ProfilesSheet({
  visible,
  from,
  onClose,
  onOpen,
}: {
  visible: boolean;
  from: Rect | null;
  onClose: () => void;
  /** Runs once the sheet has closed: iOS drops a screen change made while it closes. */
  onOpen: (place: ProfilesSheetPlace) => void;
}) {
  const profiles = useProfiles(state => state.profiles);
  const activeId = useProfiles(state => state.activeId);
  const friendCount = useFriends(
    state => state.friends.filter(f => f.state === 'active').length,
  );
  const reviewDue = useFriends(state => state.reviewDue);
  const next = useRef<ProfilesSheetPlace | null>(null);

  const open = (place: ProfilesSheetPlace) => {
    next.current = place;
    onClose();
  };

  async function choose(id: string) {
    const store = useProfiles.getState();
    // Already the default, but another was being shown: only switch to it.
    if (store.profiles[0]?.id === id) await store.setActive(id);
    else await store.setMain(id);
  }

  return (
    <GrowSheet
      visible={visible}
      from={from}
      title="Your profiles"
      done
      onClose={onClose}
      onClosed={() => {
        const place = next.current;
        next.current = null;
        if (place) onOpen(place);
      }}
    >
      <Group
        header="Default profile"
        inset={insets.avatar}
        footer="New circles see your default profile. Circles you're in keep the one they see now."
      >
        {profiles.map((p, i) => (
          <Row
            key={p.id}
            title={p.label}
            selected={i === 0}
            left={
              <View>
                <Avatar
                  name={p.name}
                  seed={p.handle}
                  size={sizes.avatar}
                  look={{ symbol: p.symbol, colour: p.colour }}
                />
              </View>
            }
            onPress={() => {
              haptics.choose();
              choose(p.id).catch(error => console.warn('[me]', error));
            }}
          />
        ))}
        {canAddProfile(profiles.length) && (
          <Row
            title="New profile"
            tone="accent"
            onPress={() => open('Profiles')}
          />
        )}
      </Group>
      <Group inset={insets.plain}>
        <Row
          title="What others see"
          value={profiles.find(p => p.id === activeId)?.label ?? null}
          chevron
          onPress={() => open('Share')}
        />
        <Row
          title="Friends"
          value={String(friendCount)}
          badge={reviewDue}
          chevron
          onPress={() => open('Friends')}
        />
      </Group>
    </GrowSheet>
  );
}
