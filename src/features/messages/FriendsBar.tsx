// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The friends bar on Messages (F28): one row, dragged left and right, of the people waiting for an
 * answer, then those nearby, then the other friends, ending in Add friend. The ring round a picture
 * has a colour for each kind of thing waiting. A tap opens the person's page when there is
 * something to answer, and the chat otherwise; holding a face offers more.
 */
import React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { barOrder, tapOpens, waitingWords } from '../../domain/friendsBar';
import type { Waiting } from '../../domain/friendsBar';
import { PersonAddIcon } from '../../ui/icons';
import { makeStyles, sizes, spacing, useColors } from '../../ui/theme';
import { WaitingRing, ringSize } from '../../ui/WaitingRing';
import { PersonAvatar } from '../PersonAvatar';
import { useNearbyProblemText } from '../SyncLine';

export function FriendsBar({
  waiting,
  nearby,
  friends,
  nameOf,
  onChat,
  onPage,
  onHold,
  onAddFriend,
  onSeeAll,
}: {
  waiting: ReadonlyMap<string, Waiting>;
  nearby: readonly string[];
  /** Active friends, nearby or not. */
  friends: readonly string[];
  nameOf: (address: string) => string;
  onChat: (address: string) => void;
  onPage: (address: string) => void;
  onHold: (address: string) => void;
  onAddFriend: () => void;
  onSeeAll: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const problem = useNearbyProblemText();
  const people = barOrder(waiting.keys(), nearby, friends);
  const others = people.some(address => !nearby.includes(address));
  const title =
    people.length === 0
      ? problem ?? 'Nobody nearby just now'
      : nearby.length === 0
      ? 'Friends'
      : others
      ? 'Nearby now and friends'
      : 'Nearby now';
  return (
    <View style={styles.bar}>
      <View style={styles.head}>
        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="See all"
          hitSlop={10}
          onPress={onSeeAll}
        >
          <Text style={styles.seeAll}>See all</Text>
        </Pressable>
      </View>
      <ScrollView
        horizontal
        testID="friends-bar"
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
      >
        {people.map(address => {
          const near = nearby.includes(address);
          const theirs = waiting.get(address);
          const words = waitingWords(theirs);
          const page = tapOpens(theirs) === 'page';
          return (
            <Pressable
              key={address}
              accessibilityRole="button"
              accessibilityLabel={`${page ? '' : 'Message '}${nameOf(address)}${
                near ? ', nearby' : friends.includes(address) ? ', friend' : ''
              }${words ? `. Waiting: ${words}` : ''}`}
              accessibilityHint="Hold for more"
              onPress={() => (page ? onPage : onChat)(address)}
              onLongPress={() => onHold(address)}
              style={styles.person}
            >
              <WaitingRing
                picture={sizes.avatarInbox}
                kinds={theirs?.kinds ?? []}
                nearby={near}
              >
                <PersonAvatar
                  name={nameOf(address)}
                  address={address}
                  size={sizes.avatarInbox}
                />
              </WaitingRing>
              <Text
                style={[styles.name, !near && !theirs && styles.away]}
                numberOfLines={1}
              >
                {nameOf(address)}
              </Text>
            </Pressable>
          );
        })}
        <Pressable
          testID="strip-add-friend"
          accessibilityRole="button"
          accessibilityLabel="Add friend"
          onPress={onAddFriend}
          style={styles.person}
        >
          <View style={styles.add}>
            <PersonAddIcon color={colors.buckram} size={sizes.rowIcon} />
          </View>
          <Text style={styles.name} numberOfLines={1}>
            Add friend
          </Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const RING = ringSize(sizes.avatarInbox);

const useStyles = makeStyles((colors, type) => ({
  bar: { gap: spacing.xs },
  head: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
  },
  title: { ...type.footnote, color: colors.faded, flexShrink: 1 },
  seeAll: { ...type.subhead, color: colors.buckram },
  // The row cuts off what stands outside it, so the rings keep clear of its top.
  row: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.xs,
    gap: spacing.row,
  },
  person: { alignItems: 'center', width: RING + spacing.sm, gap: 4 },
  name: { ...type.caption, color: colors.ink, textAlign: 'center' },
  away: { color: colors.faded },
  add: {
    width: RING,
    height: RING,
    borderRadius: RING / 2,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.rule,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
