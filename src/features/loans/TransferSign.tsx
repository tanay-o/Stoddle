// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A small sign over any page that two phones are exchanging something (1.2, user-approved pictures
 * 2026-12-27): the friend's picture in a ring that fills as a lent book goes across, or that only
 * turns while a circle catches up, as nobody can say how much of that is left. A tap on a book's
 * opens the waiting screen. After a few seconds only the ring stays, so it covers no title for long.
 */
import React, { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, {
  Easing,
  FadeInUp,
  FadeOutUp,
  LinearTransition,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';

import { timeLabel, transferOf } from '../../domain/loanTransfer';
import type { Loan } from '../../domain/loans';
import { useCatchingUp } from '../../stores/catchingUp';
import { useCircles } from '../../stores/circles';
import { useEvents } from '../../stores/events';
import { useLoanFiles, useTransfer } from '../../stores/loanFiles';
import { useLoans } from '../../stores/loans';
import { useNearby } from '../../stores/nearby';
import { showTransfer, useTransferPage } from '../../stores/transferPage';
import { duration } from '../../ui/motion';
import { makeStyles, radius, sizes, spacing, useColors } from '../../ui/theme';
import { PersonAvatar } from '../PersonAvatar';

const SAID_MS = 5000;

export function TransferSign() {
  const loans = useLoans(state => state.loans);
  const files = useLoanFiles(state => state.files);
  const going = useLoanFiles(state => state.going);
  const heard = useLoanFiles(state => state.heard);
  const present = useNearby(state => state.present);
  const page = useTransferPage(state => state.loanId);
  const circleId = useCatchingUp(state => state.circleId);
  const moving = loans.find(loan => {
    const { address } = loan.peer;
    if (loan.id === page || !address || !present.includes(address))
      return false;
    if (loan.state === 'offered') return false;
    const now = transferOf(
      loan,
      files[loan.id] ?? [],
      going[loan.id],
      heard[loan.id] ?? 0,
    );
    return now !== null && !now.there;
  });
  if (page) return null;
  if (moving) return <BookSign key={moving.id} loan={moving} />;
  return circleId ? <CircleSign key={circleId} circleId={circleId} /> : null;
}

function BookSign({ loan }: { loan: Loan }) {
  const transfer = useTransfer(loan);
  if (!transfer) return null;
  const name = loan.peer.name || 'your friend';
  const { title } = loan.edition;
  const out = transfer.way === 'out';
  const left = timeLabel(transfer.bytes - transfer.moved, transfer.speed);
  return (
    <Sign
      address={loan.peer.address ?? ''}
      name={name}
      share={transfer.bytes > 0 ? transfer.moved / transfer.bytes : 0}
      title={
        transfer.back
          ? `Pages ${out ? 'to' : 'from'} ${name}`
          : `${title} ${out ? 'to' : 'from'} ${name}`
      }
      line={`${left[0]!.toUpperCase()}${left.slice(1)} left. Stay near.`}
      onPress={() => showTransfer(loan.id)}
    />
  );
}

function CircleSign({ circleId }: { circleId: string }) {
  const circle = useCircles(state =>
    state.circles.find(c => c.id === circleId),
  );
  const members = useEvents(state => state.byCircle[circleId]?.members);
  const present = useNearby(state => state.present);
  // Said by name only when there is one phone it can be.
  const near = (members ?? []).filter(m => present.includes(m.address));
  const one = near.length === 1 ? near[0]! : null;
  if (!circle || near.length === 0) return null;
  return (
    <Sign
      address={near[0]!.address}
      name={near[0]!.name ?? '?'}
      share={null}
      title={circle.name}
      line={
        one?.name
          ? `Catching up with ${one.name}'s phone`
          : 'Catching up with phones nearby'
      }
    />
  );
}

const RING = 44;
const LINE = 3;
const ROUND = 2 * Math.PI * (RING / 2 - LINE / 2);

function Sign({
  address,
  name,
  share,
  title,
  line,
  onPress,
}: {
  address: string;
  name: string;
  /** How much is there, 0 to 1; null when nobody can say, and the ring turns. */
  share: number | null;
  title: string;
  line: string;
  onPress?: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const [said, setSaid] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSaid(true), SAID_MS);
    return () => clearTimeout(timer);
  }, []);
  const turn = useSharedValue(0);
  const turns = share === null && !reduced;
  useEffect(() => {
    if (!turns) return;
    turn.value = withRepeat(
      withTiming(1, { duration: 1600, easing: Easing.linear }),
      -1,
    );
    return () => cancelAnimation(turn);
  }, [turn, turns]);
  const turning = useAnimatedStyle(() => ({
    transform: [{ rotateZ: `${turn.value * 360 - 90}deg` }],
  }));
  const small = said && onPress !== undefined;
  return (
    <View
      style={[styles.place, { top: insets.top + spacing.xs }]}
      pointerEvents="box-none"
    >
      <Animated.View
        entering={reduced ? undefined : FadeInUp.duration(duration.standard)}
        exiting={reduced ? undefined : FadeOutUp.duration(duration.standard)}
        layout={
          reduced ? undefined : LinearTransition.duration(duration.standard)
        }
      >
        <Pressable
          testID="transfer-sign"
          disabled={!onPress}
          accessibilityRole={onPress ? 'button' : 'text'}
          accessibilityLabel={`${title}. ${line}`}
          accessibilityHint={onPress ? 'Shows how far it is' : undefined}
          onPress={onPress}
          style={[styles.sign, small && styles.small]}
        >
          <View style={styles.ring}>
            <Animated.View style={[styles.round, turning]}>
              <Svg width={RING} height={RING}>
                <Circle
                  cx={RING / 2}
                  cy={RING / 2}
                  r={RING / 2 - LINE / 2}
                  stroke={colors.rule}
                  strokeWidth={LINE}
                  fill="none"
                />
                <Circle
                  cx={RING / 2}
                  cy={RING / 2}
                  r={RING / 2 - LINE / 2}
                  stroke={colors.buckram}
                  strokeWidth={LINE}
                  strokeLinecap="round"
                  strokeDasharray={[(share ?? 0.25) * ROUND, ROUND]}
                  fill="none"
                />
              </Svg>
            </Animated.View>
            <PersonAvatar address={address} name={name} size={RING - 10} />
          </View>
          {small ? null : (
            <View style={styles.words}>
              <Text
                style={styles.title}
                numberOfLines={1}
                maxFontSizeMultiplier={1.4}
              >
                {title}
              </Text>
              <Text
                style={styles.line}
                numberOfLines={1}
                maxFontSizeMultiplier={1.4}
              >
                {line}
              </Text>
            </View>
          )}
        </Pressable>
      </Animated.View>
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  place: {
    position: 'absolute',
    left: sizes.minTap + spacing.lg,
    right: sizes.minTap + spacing.lg,
    alignItems: 'center',
  },
  sign: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.xs,
    paddingRight: spacing.md,
    borderRadius: radius.capsule,
    backgroundColor: colors.leaf,
    boxShadow: colors.bookShade,
    maxWidth: '100%',
  },
  small: { paddingRight: spacing.xs },
  ring: {
    width: RING,
    height: RING,
    alignItems: 'center',
    justifyContent: 'center',
  },
  round: { position: 'absolute' },
  words: { flexShrink: 1 },
  title: { ...type.headline, color: colors.ink },
  line: { ...type.footnote, color: colors.faded },
}));
