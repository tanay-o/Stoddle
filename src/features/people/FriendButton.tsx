// SPDX-License-Identifier: AGPL-3.0-or-later
/** Friend action button shared by ProfileSheet and PersonScreen (0.10.0). */
import React from 'react';
import { Text, View } from 'react-native';

import { friendState, lapseLabel } from '../../domain/friends';
import { deviceTimeZone } from '../../stores/device';
import { useFriends } from '../../stores/friends';
import { useIdentity } from '../../stores/identity';
import { useNearby } from '../../stores/nearby';
import { useProfiles } from '../../stores/profiles';
import { Button } from '../../ui/Button';
import { HoldToConfirm } from '../../ui/HoldToConfirm';
import { makeStyles, spacing } from '../../ui/theme';
import { useConfirm } from '../../ui/useConfirm';
import { ensureNearby } from '../nearbyGate';

interface Props {
  address: string;
  name: string;
  onOpenAddFriend(renewing: boolean): void;
}

const warn = (error: unknown) => console.warn('[friends]', error);

export function FriendButton({ address, name, onOpenAddFriend }: Props) {
  const styles = useStyles();
  const { ask, sheet } = useConfirm();
  const me = useIdentity(state => state.address);
  const friend = useFriends(state =>
    state.friends.find(f => f.address === address),
  );
  const activeProfileId = useProfiles(state => state.activeId);
  const present = useNearby(state => state.present);

  if (address === me) return null;

  const now = Date.now();
  const state = friend ? friendState(friend, now) : null;

  if (state === null) {
    return (
      <Button
        title="Add friend"
        variant="plain"
        onPress={() => onOpenAddFriend(false)}
      />
    );
  }
  if (state === 'pending_out') {
    return (
      <Button title="Waiting…" variant="plain" disabled onPress={() => {}} />
    );
  }
  if (state === 'pending_in') {
    return (
      <Button
        title="Accept friend"
        onPress={() => {
          ensureNearby({ queued: true }).catch(() => {});
          useFriends
            .getState()
            .accept(address, friend?.profileId || activeProfileId || '')
            .catch(warn);
        }}
      />
    );
  }
  if (state === 'active' && friend) {
    const label = `Friends · ${lapseLabel(
      friend.lapsesAt,
      now,
      deviceTimeZone(),
    )}`;
    return (
      <>
        <Button
          title={label}
          variant="plain"
          onPress={() =>
            ask({
              message: `${name} stays in your people. You can add each other again when you meet.`,
              action: {
                title: 'End friendship',
                destructive: true,
                onPress: () => {
                  useFriends.getState().end(address).catch(warn);
                },
              },
            })
          }
        />
        {sheet}
      </>
    );
  }

  const near = present.includes(address);
  return (
    <View style={styles.renew}>
      <HoldToConfirm
        label="Renew"
        disabled={!near}
        onConfirm={() => onOpenAddFriend(true)}
      />
      {!near && (
        <Text style={styles.note}>
          You can renew when you're near each other.
        </Text>
      )}
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  renew: { gap: spacing.xs },
  note: { ...type.footnote, color: colors.faded, textAlign: 'center' },
}));
