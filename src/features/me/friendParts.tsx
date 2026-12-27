// SPDX-License-Identifier: AGPL-3.0-or-later
/** What Add a friend and a friend request share (1.2, user-approved pictures 2026-12-27). */
import React, { useEffect } from 'react';
import { Text, View } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { FORMAT_LABELS, PACE_LABELS } from '../../domain/profiles';
import type { ShareCard } from '../../domain/shareCard';
import { useIdentity } from '../../stores/identity';
import type { SheetAction, SheetTop } from '../../ui/ActionSheet';
import { Avatar } from '../../ui/Avatar';
import { ChatIcon, LendIcon } from '../../ui/icons';
import { makeStyles, radius, sizes, spacing } from '../../ui/theme';
import { PersonAvatar } from '../PersonAvatar';
import { goTo } from '../navigationRef';

/** A title with no picture beside it. */
export const wordsTop = (line?: string): SheetTop => ({
  picture: null,
  size: { width: 0, height: 0 },
  line,
});

/** Someone's card in a few lines: who they are, and what they chose to show. */
export function CardLines({ card, seed }: { card: ShareCard; seed: string }) {
  const styles = useStyles();
  const reads = [
    card.formats.map(f => FORMAT_LABELS[f]).join(', '),
    card.pace ? PACE_LABELS[card.pace] : '',
  ]
    .filter(Boolean)
    .join(', ');
  const lines = [
    card.about,
    card.genres.join(', '),
    reads,
    card.languages.join(', '),
    card.interests.join(', '),
    card.favourites.map(f => f.title).join(', '),
  ].filter((line): line is string => Boolean(line));
  return (
    <View style={styles.card} accessible>
      <Avatar
        name={card.name}
        seed={seed}
        size={sizes.minTap}
        look={{ symbol: card.symbol, colour: card.colour }}
      />
      <View style={styles.words}>
        <Text style={styles.name}>{card.name}</Text>
        {lines.map(line => (
          <Text key={line} style={styles.line}>
            {line}
          </Text>
        ))}
      </View>
    </View>
  );
}

const DOTS = 7;
const DOT_MS = 420;

function Dot({ at, still }: { at: number; still: boolean }) {
  const styles = useStyles();
  const lit = useSharedValue(still ? 1 : 0.25);
  useEffect(() => {
    if (still) return;
    lit.value = withRepeat(
      withDelay(
        at * (DOT_MS / 3),
        withSequence(
          withTiming(1, { duration: DOT_MS }),
          withTiming(0.25, { duration: DOT_MS }),
          withDelay((DOTS - at) * (DOT_MS / 3), withTiming(0.25)),
        ),
      ),
      -1,
    );
    return () => cancelAnimation(lit);
  }, [at, lit, still]);
  const style = useAnimatedStyle(() => ({ opacity: lit.value }));
  return <Animated.View style={[styles.dot, style]} />;
}

/** You and them: apart with dots running across while they decide, together once you're friends. */
export function TwoFaces({
  address,
  name,
  together,
}: {
  address: string;
  name: string;
  together: boolean;
}) {
  const styles = useStyles();
  const reduced = useReducedMotion();
  const me = useIdentity(state => state.address) ?? '';
  const myName = useIdentity(state => state.name) ?? '';
  return (
    <View
      style={styles.pair}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <PersonAvatar address={me} name={myName} size={sizes.friendFace} />
      {together ? null : (
        <View style={styles.dots}>
          {Array.from({ length: DOTS }, (_, i) => (
            <Dot key={i} at={i} still={reduced} />
          ))}
        </View>
      )}
      <View style={together ? styles.beside : styles.waiting}>
        <PersonAvatar address={address} name={name} size={sizes.friendFace} />
      </View>
    </View>
  );
}

export const friendsTitle = (name: string) => `You and ${name} are friends`;

export const untilLine = (at: number) =>
  `Until ${new Date(at).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })}`;

/** What to do next with a new friend. */
export const friendActions = (address: string, name: string): SheetAction[] => [
  {
    title: `Write to ${name}`,
    Icon: ChatIcon,
    onPress: () => goTo('Messages', 'Direct', { address }),
  },
  {
    title: `Lend ${name} a book`,
    Icon: LendIcon,
    onPress: () => goTo('Messages', 'Lend', { friend: address }),
  },
];

const useStyles = makeStyles((colors, type) => ({
  card: {
    flexDirection: 'row',
    gap: spacing.row,
    padding: spacing.row,
    borderRadius: radius.md,
    backgroundColor: colors.paper,
  },
  words: { flex: 1, gap: 2 },
  name: { ...type.headline, color: colors.ink },
  line: { ...type.subhead, color: colors.faded },
  pair: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.lg + spacing.sm,
  },
  dots: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginHorizontal: spacing.md,
  },
  dot: {
    width: spacing.xs,
    height: spacing.xs,
    borderRadius: spacing.xs / 2,
    backgroundColor: colors.buckram,
  },
  waiting: { opacity: 0.55 },
  // Ringed in the sheet's own colour, where it lies over yours.
  beside: {
    marginLeft: -spacing.row,
    borderRadius: radius.capsule,
    borderWidth: spacing.xs,
    borderColor: colors.leaf,
  },
}));
