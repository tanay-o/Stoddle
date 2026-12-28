// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A friend request, opened from where it waits (1.2, user-approved pictures 2026-12-27): their
 * picture and card, for how long, and Accept. Once accepted it says you're friends. Closing it any
 * other way answers nothing.
 */
import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { daysLabel } from '../../domain/friends';
import { useFriends } from '../../stores/friends';
import { useProfiles } from '../../stores/profiles';
import { ActionSheet } from '../../ui/ActionSheet';
import { Button } from '../../ui/Button';
import { haptics } from '../../ui/haptics';
import { makeStyles, spacing } from '../../ui/theme';
import { personTop } from '../menuTop';
import {
  CardLines,
  TwoFaces,
  friendActions,
  friendsTitle,
  untilLine,
  wordsTop,
} from './friendParts';
import { ensureNearby } from '../nearbyGate';
import { FindMeAsk } from '../SyncAskHost';

const warn = (error: unknown) => console.warn('[friends]', error);

export function FriendRequestSheet({
  address,
  name,
  onClose,
}: {
  /** Who asks; null while there is nothing to show. */
  address: string | null;
  name: string;
  onClose: () => void;
}) {
  const styles = useStyles();
  const friend = useFriends(state =>
    state.friends.find(f => f.address === address),
  );
  const activeId = useProfiles(state => state.activeId);
  const [accepted, setAccepted] = useState(false);
  useEffect(() => setAccepted(false), [address]);
  if (address === null || !friend) return null;

  if (accepted)
    return (
      <ActionSheet
        visible
        title={friendsTitle(name)}
        top={wordsTop(untilLine(friend.lapsesAt))}
        actions={friendActions(address, name)}
        cancelTitle="Done"
        onClose={onClose}
      >
        <TwoFaces address={address} name={name} together />
      </ActionSheet>
    );
  return (
    <ActionSheet
      visible
      title={name}
      top={personTop(
        address,
        name,
        `Would like to be friends for ${daysLabel(friend.days)}`,
      )}
      actions={[]}
      cancelTitle="Not now"
      onCancel={() => {
        useFriends.getState().decline(address).catch(warn);
      }}
      onClose={onClose}
    >
      <View style={styles.body}>
        <FindMeAsk />
        {friend.card ? <CardLines card={friend.card} seed={address} /> : null}
        <Text style={styles.note}>
          They see your card too. Friends can write, and lend each other books.
        </Text>
        <Button
          title="Accept"
          onPress={() => {
            haptics.choose();
            ensureNearby({ queued: true }).catch(() => {});
            useFriends
              .getState()
              .accept(address, friend.profileId || activeId || '')
              .then(() => setAccepted(true))
              .catch(warn);
          }}
        />
      </View>
    </ActionSheet>
  );
}

const useStyles = makeStyles((colors, type) => ({
  body: { padding: spacing.md, gap: spacing.md },
  note: { ...type.footnote, color: colors.faded },
}));
