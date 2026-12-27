// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The Log reading disc (1.0.0): a wide disc at the bottom of the page with only its top slice
 * showing, grown out of the nav dial. Its outer ring is the page you reached, its inner ring the
 * minutes; the timer turns the minutes while it runs. A small drag turns a ring a stop at a time;
 * held further out, it keeps turning on its own, faster the further out, until the thumb comes
 * back (`domain/disc`). Higher numbers sit to the left and holding to the right goes forward, so
 * the numbers move the way the thumb does.
 * The rings are two tints of the accent. Under them, following their curve: Look up and Quote on
 * the left, the timer's round hub in the middle, Note and Done on the right. Screen readers get
 * each ring as an adjustable control.
 */
import React, { useContext } from 'react';
import type { ComponentType } from 'react';
import {
  ActivityIndicator,
  Pressable,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import type { SharedValue } from 'react-native-reanimated';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';

import {
  DISC,
  arcDrop,
  discBand,
  discRadius,
  discSideSlots,
} from '../../domain/disc';
import { MAX_SESSION_MINUTES } from '../../domain/minuteOptions';
import { formatDuration } from '../../ui/format';
import { haptics } from '../../ui/haptics';
import {
  CheckIcon,
  PauseIcon,
  PencilIcon,
  PlayIcon,
  QuoteIcon,
  SearchIcon,
} from '../../ui/icons';
import type { IconProps } from '../../ui/icons';
import { useWalkthroughTarget } from '../walkthrough/targets';
import {
  discRings,
  makeStyles,
  sizes,
  spacing,
  tabular,
  useColors,
} from '../../ui/theme';
import { Band, Ring } from './DiscRing';

export interface LogDiscProps {
  page: number;
  startPage: number;
  totalPages: number;
  /** Shown while the timer has measured nothing. */
  minutes: number;
  /** The timer on this book. */
  clock: { elapsedMs: number; running: boolean } | null;
  /** The timer's button; none when editing an old session. */
  hub: 'start' | 'pause' | 'resume' | null;
  canDone: boolean;
  busy: boolean;
  onPage(page: number): void;
  /** A hand turn of the minutes; the page asks first when the timer has time. */
  onMinutes(minutes: number): void;
  onHub(): void;
  /** "of 310" tapped: change the book's page count. */
  onTotal(): void;
  /** The page number tapped: type it. */
  onTypePage(): void;
  /** The minutes tapped: type them. */
  onTypeMinutes(): void;
  onLookUp(): void;
  onQuote(): void;
  onNote(): void;
  onDone(): void;
  /** Turns both rings while the disc rolls away for the page scanner, and back. */
  spin?: SharedValue<number>;
}

/** The rims' radii in from the disc's edge, to the middle of each row. */
const PAGES_IN = DISC.rows.pages / 2;
const MINUTES_TOP = DISC.rows.pages + DISC.rows.gap;
const MINUTES_IN = MINUTES_TOP + DISC.rows.minutes / 2;
const RINGS_HEIGHT = MINUTES_TOP + DISC.rows.minutes;

/** The slice's height on this phone, with the safe area under it. */
export function useDiscBand(): number {
  const { height } = useWindowDimensions();
  return discBand(height, useContext(SafeAreaInsetsContext)?.bottom ?? 0);
}

export function LogDisc(props: LogDiscProps) {
  const styles = useStyles();
  const colors = useColors();
  const { width } = useWindowDimensions();
  const band = useDiscBand();
  const bottomInset = useContext(SafeAreaInsetsContext)?.bottom ?? 0;
  const radius = discRadius(width);
  const { slot, inner, outer } = discSideSlots(width);
  /** A side button sits as far down as the rings have curved where it is. */
  const dropped = (dx: number) => ({
    width: slot,
    marginTop:
      (discRings.hub - sizes.minTap) / 2 + arcDrop(dx, radius - RINGS_HEIGHT),
  });
  const { page, startPage, totalPages, minutes, clock, hub, canDone, busy } =
    props;
  const shownMinutes = clock ? Math.floor(clock.elapsedMs / 60_000) : minutes;
  const ringsTarget = useWalkthroughTarget('disc.rings');

  return (
    <View
      ref={ringsTarget.ref}
      onLayout={ringsTarget.onLayout}
      style={[styles.disc, { height: band }]}
      testID="log-disc"
    >
      <Svg width={width} height={band} style={styles.fill} pointerEvents="none">
        <Circle
          cx={width / 2}
          cy={radius}
          r={radius}
          fill={colors.leaf}
          stroke={colors.rule}
          strokeWidth={1}
        />
        <Band
          cx={width / 2}
          cy={radius}
          outer={radius}
          height={DISC.rows.pages}
          opacity={discRings.pagesTint}
        />
        <Band
          cx={width / 2}
          cy={radius}
          outer={radius - MINUTES_TOP}
          height={DISC.rows.minutes}
          opacity={discRings.minutesTint}
        />
      </Svg>

      <Ring
        testID="page-reached"
        label={`Page you reached, ${page} of ${totalPages}`}
        value={page}
        min={startPage}
        max={totalPages}
        top={0}
        height={DISC.rows.pages}
        radius={radius - PAGES_IN}
        width={width}
        onChange={props.onPage}
        spin={props.spin}
      >
        {/* The numbers in reach of the thumb: tap to type, or drag from them to turn the ring. */}
        <View
          style={[styles.readout, { height: DISC.rows.pages }]}
          pointerEvents="box-none"
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Type the page, ${page}`}
            hitSlop={8}
            onPress={props.onTypePage}
            style={styles.readoutTap}
          >
            <Text style={styles.page} maxFontSizeMultiplier={1.4}>
              {page}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Total pages, ${totalPages}`}
            accessibilityHint="Double-tap to change the book's page count"
            hitSlop={8}
            onPress={props.onTotal}
            style={styles.readoutTap}
          >
            <Text style={styles.of} maxFontSizeMultiplier={1.4}>
              of {totalPages}
            </Text>
          </Pressable>
        </View>
      </Ring>
      <Ring
        testID="minutes"
        label={`Minutes, ${shownMinutes}`}
        value={shownMinutes}
        min={1}
        max={MAX_SESSION_MINUTES}
        top={MINUTES_TOP}
        height={DISC.rows.minutes}
        radius={radius - MINUTES_IN}
        width={width}
        onChange={props.onMinutes}
        spin={props.spin}
      >
        <View
          style={[styles.readout, { height: DISC.rows.minutes }]}
          pointerEvents="box-none"
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              clock
                ? `Timer ${formatDuration(clock.elapsedMs)}${
                    clock.running ? '' : ', paused'
                  }`
                : `Type the minutes, ${minutes}`
            }
            hitSlop={8}
            onPress={props.onTypeMinutes}
            style={styles.readoutTap}
          >
            <Text style={styles.minutes} maxFontSizeMultiplier={1.4}>
              {clock ? formatDuration(clock.elapsedMs) : `${minutes} min`}
            </Text>
          </Pressable>
        </View>
      </Ring>

      {/* Held from the bottom, so a band capped on a short screen eats the lift, not the buttons. */}
      <View style={[styles.gems, { bottom: Math.max(bottomInset, 8) }]}>
        <View style={[styles.slot, dropped(outer)]}>
          <Gem
            label="Look up a word"
            Icon={SearchIcon}
            onPress={props.onLookUp}
          />
        </View>
        <View style={[styles.slot, dropped(inner)]}>
          <Gem label="Add a quote" Icon={QuoteIcon} onPress={props.onQuote} />
        </View>
        <Hub state={hub} onPress={props.onHub} />
        <View style={[styles.slot, dropped(inner)]}>
          <Gem label="Add a note" Icon={PencilIcon} onPress={props.onNote} />
        </View>
        <View style={[styles.slot, dropped(outer)]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Done"
            accessibilityState={{ disabled: !canDone, busy }}
            disabled={!canDone || busy}
            onPress={props.onDone}
            style={[styles.gem, styles.done, !canDone && styles.dim]}
          >
            {busy ? (
              <ActivityIndicator color={colors.onAccent} />
            ) : (
              <CheckIcon color={colors.onAccent} size={sizes.dialIcon - 4} />
            )}
          </Pressable>
        </View>
      </View>
    </View>
  );
}

function Gem({
  label,
  Icon,
  onPress,
}: {
  label: string;
  Icon: ComponentType<IconProps>;
  onPress: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.gem, pressed && styles.pressed]}
    >
      <Icon color={colors.buckram} size={sizes.dialIcon - 4} />
    </Pressable>
  );
}

function Hub({
  state,
  onPress,
}: {
  state: LogDiscProps['hub'];
  onPress: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const startTarget = useWalkthroughTarget('disc.start');
  if (state === null) return <View style={styles.hubSlot} />;
  const label =
    state === 'start'
      ? 'Start reading'
      : state === 'pause'
      ? 'Pause timer'
      : 'Resume timer';
  const Icon = state === 'pause' ? PauseIcon : PlayIcon;
  return (
    <Pressable
      ref={startTarget.ref}
      onLayout={startTarget.onLayout}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        haptics.tick();
        onPress();
      }}
      style={styles.hubSlot}
    >
      {({ pressed }) => (
        <>
          <View style={[styles.hub, pressed && styles.hubPressed]}>
            <Icon color={colors.onAccent} size={sizes.dialIcon - 4} />
          </View>
          {state === 'start' ? (
            <Text
              style={styles.hubText}
              numberOfLines={1}
              maxFontSizeMultiplier={1.1}
            >
              Start reading
            </Text>
          ) : null}
        </>
      )}
    </Pressable>
  );
}

const useStyles = makeStyles((colors, type) => ({
  disc: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    overflow: 'hidden',
  },
  fill: { position: 'absolute', left: 0, top: 0 },
  readout: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  readoutTap: { justifyContent: 'center', minHeight: 28 },
  page: { ...type.title3, ...tabular, color: colors.ink },
  of: { ...type.footnote, ...tabular, color: colors.ink },
  minutes: { ...type.subhead, ...tabular, color: colors.ink },
  gems: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: DISC.rows.gems,
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: DISC.gemsPad,
  },
  slot: { alignItems: 'center' },
  gem: {
    width: sizes.minTap,
    height: sizes.minTap,
    borderRadius: sizes.minTap / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { backgroundColor: colors.pressed },
  done: { backgroundColor: colors.buckram },
  dim: { opacity: 0.4 },
  hubSlot: { width: DISC.hubSlot, alignItems: 'center' },
  hub: {
    width: discRings.hub,
    height: discRings.hub,
    borderRadius: discRings.hub / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.buckram,
  },
  hubPressed: { backgroundColor: colors.buckramPressed },
  hubText: { ...type.caption, color: colors.ink },
}));
