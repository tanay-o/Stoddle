// SPDX-License-Identifier: AGPL-3.0-or-later
/** Review friends (0.10.0): every friendship comes up at least every six months. Keep or remove. */
import React from 'react';
import { View } from 'react-native';

import { dueForReview } from '../../domain/friends';
import { useFriends } from '../../stores/friends';
import { PageScroll } from '../../ui/PageScroll';
import { Button } from '../../ui/Button';
import { useDialInset } from '../../ui/dialInset';
import { Group, Row } from '../../ui/Group';
import { insets, makeStyles, spacing } from '../../ui/theme';
import { PersonAvatar } from '../PersonAvatar';
import { useFriendName } from './FriendsScreen';

const warn = (error: unknown) => console.warn('[friends]', error);

export function ReviewScreen() {
  const styles = useStyles();
  const dialPad = useDialInset();
  const friends = useFriends(state => state.friends);
  const nameOf = useFriendName();
  const now = Date.now();
  const due = friends.filter(f => dueForReview(f, now));

  return (
    <PageScroll
      style={styles.scroll}
      contentContainerStyle={[styles.content, { paddingBottom: dialPad }]}
    >
      <Group
        inset={insets.avatar}
        footer={
          due.length === 0
            ? "That's everyone for now."
            : "Keep a friend, or let the friendship end. They'll be told if you remove them."
        }
      >
        {due.map(f => (
          <View key={f.address}>
            <Row
              title={nameOf(f)}
              left={<PersonAvatar address={f.address} name={nameOf(f)} />}
            />
            <View style={styles.actions}>
              <Button
                title="Keep"
                compact
                onPress={() =>
                  useFriends.getState().keep(f.address).catch(warn)
                }
              />
              <Button
                title="Remove"
                compact
                variant="danger"
                onPress={() => useFriends.getState().end(f.address).catch(warn)}
              />
            </View>
          </View>
        ))}
      </Group>
    </PageScroll>
  );
}

const useStyles = makeStyles(colors => ({
  scroll: { flex: 1, backgroundColor: colors.paper },
  content: { paddingVertical: spacing.md },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
    padding: spacing.sm,
    backgroundColor: colors.leaf,
  },
}));
