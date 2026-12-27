// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Friends (0.10.0): who is waiting, your friends with when each friendship ends, and the ones that
 * ended. Renewing needs them nearby and a one-second hold.
 */
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { lapseLabel } from '../../domain/friends';
import type { Friend } from '../../domain/friends';
import { deviceTimeZone } from '../../stores/device';
import { useFriends } from '../../stores/friends';
import { useNearby } from '../../stores/nearby';
import { usePeople } from '../../stores/people';
import { useProfiles } from '../../stores/profiles';
import { PageScroll } from '../../ui/PageScroll';
import { Button } from '../../ui/Button';
import { useDialInset } from '../../ui/dialInset';
import { Group, Row } from '../../ui/Group';
import { HoldToConfirm } from '../../ui/HoldToConfirm';
import { insets, makeStyles, spacing } from '../../ui/theme';
import { PersonAvatar } from '../PersonAvatar';
import { AddFriendSheet } from './AddFriendSheet';
import { FriendRequestSheet } from './FriendRequestSheet';
import type { MeParams } from './MeNavigator';
import { PersonAddIcon } from '../../ui/icons';
import { useDialPageGems, useDialScroll } from '../dialPageGems';
import { ensureNearby } from '../nearbyGate';

type Props = NativeStackScreenProps<MeParams, 'Friends'>;

const warn = (error: unknown) => console.warn('[friends]', error);

export function useFriendName(): (f: Friend) => string {
  const people = usePeople(state => state.people);
  return f =>
    people.find(p => p.address === f.address)?.name ??
    f.card?.name ??
    'Someone';
}

export function FriendsScreen({ navigation }: Props) {
  const styles = useStyles();
  const dialPad = useDialInset();
  const friends = useFriends(state => state.friends);
  const reviewDue = useFriends(state => state.reviewDue);
  const present = useNearby(state => state.present);
  const profiles = useProfiles(state => state.profiles);
  const nameOf = useFriendName();
  const [adding, setAdding] = useState(false);
  const [answering, setAnswering] = useState<Friend | null>(null);
  const [renewing, setRenewing] = useState<string | null>(null);
  const now = Date.now();
  const zone = deviceTimeZone();
  // Add a friend is the screen's gem (0.12.0).
  const dialScroll = useDialScroll();
  useDialPageGems(navigation, [
    {
      key: 'add',
      label: 'Add a friend',
      Icon: PersonAddIcon,
      onPress: () => setAdding(true),
    },
  ]);

  const waiting = friends.filter(
    f => f.state === 'pending_in' || f.state === 'pending_out',
  );
  const active = friends.filter(f => f.state === 'active');
  const ended = friends.filter(f => f.state === 'lapsed');
  const labelOf = (f: Friend) =>
    profiles.length > 1
      ? ` · sees ${profiles.find(p => p.id === f.profileId)?.label ?? ''}`
      : '';

  return (
    <PageScroll
      onScroll={dialScroll}
      style={styles.scroll}
      contentContainerStyle={[styles.content, { paddingBottom: dialPad }]}
    >
      {reviewDue > 0 && (
        <Group inset={insets.plain}>
          <Row
            title="Review friends"
            badge={reviewDue}
            chevron
            onPress={() => navigation.navigate('Review')}
          />
        </Group>
      )}

      {waiting.length > 0 && (
        <Group header="Waiting" inset={insets.avatar}>
          {waiting.map(f => (
            <View key={f.address}>
              <Row
                title={nameOf(f)}
                subtitle={
                  f.state === 'pending_out'
                    ? 'Waiting for them to say yes'
                    : 'Would like to be friends'
                }
                left={<PersonAvatar address={f.address} name={nameOf(f)} />}
                chevron={f.state === 'pending_in'}
                onPress={
                  f.state === 'pending_in' ? () => setAnswering(f) : undefined
                }
              />
              {f.state === 'pending_in' && (
                <View style={styles.actions}>
                  <Button
                    title="Accept"
                    compact
                    onPress={() => {
                      ensureNearby({ queued: true }).catch(() => {});
                      useFriends
                        .getState()
                        .accept(f.address, f.profileId)
                        .catch(warn);
                    }}
                  />
                  <Button
                    title="Decline"
                    compact
                    variant="plain"
                    onPress={() =>
                      useFriends.getState().decline(f.address).catch(warn)
                    }
                  />
                </View>
              )}
            </View>
          ))}
        </Group>
      )}

      <Group
        header="Friends"
        inset={insets.avatar}
        footer={
          active.length === 0
            ? 'Add friends when you meet, for as long as you like.'
            : null
        }
      >
        {active.map(f => (
          <Row
            key={f.address}
            title={nameOf(f)}
            subtitle={`${lapseLabel(f.lapsesAt, now, zone)}${labelOf(f)}`}
            left={<PersonAvatar address={f.address} name={nameOf(f)} />}
          />
        ))}
      </Group>

      {ended.length > 0 && (
        <Group header="Ended" inset={insets.avatar}>
          {ended.map(f => {
            const near = present.includes(f.address);
            return (
              <View key={f.address}>
                <Row
                  title={nameOf(f)}
                  subtitle={lapseLabel(f.lapsesAt, now, zone)}
                  left={<PersonAvatar address={f.address} name={nameOf(f)} />}
                />
                <View style={styles.renew}>
                  <HoldToConfirm
                    label="Hold to renew"
                    disabled={!near}
                    onConfirm={() => setRenewing(f.address)}
                  />
                  {!near && (
                    <Text style={styles.note}>
                      You can renew when you're near each other.
                    </Text>
                  )}
                </View>
              </View>
            );
          })}
        </Group>
      )}

      <FriendRequestSheet
        address={answering?.address ?? null}
        name={answering ? nameOf(answering) : ''}
        onClose={() => setAnswering(null)}
      />
      <AddFriendSheet
        visible={adding}
        address={null}
        onClose={() => setAdding(false)}
      />
      <AddFriendSheet
        visible={renewing !== null}
        address={renewing}
        renewing
        onClose={() => setRenewing(null)}
      />
    </PageScroll>
  );
}

const useStyles = makeStyles((colors, type) => ({
  scroll: { flex: 1, backgroundColor: colors.paper },
  content: { paddingVertical: spacing.md },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
    padding: spacing.sm,
    backgroundColor: colors.leaf,
  },
  renew: { padding: spacing.sm, gap: spacing.xs, backgroundColor: colors.leaf },
  note: { ...type.footnote, color: colors.faded, textAlign: 'center' },
}));
