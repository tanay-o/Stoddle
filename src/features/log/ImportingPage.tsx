// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Importing (1.1, user's design 2026-12-20): a page over the whole app while the covers Shelf shows
 * come in. The app's mist with its two waves fills it; once a few covers are in, the reader's own
 * books drift over it in two rows, the top one left to right and the bottom one right to left; a drag
 * takes a row back to the books that have passed. Under them are the time left and a thin bar. When
 * Shelf's covers have all been tried, **Open Stoddle** opens Shelf while the rest go on
 * (`stores/importing.ts`). Until then there is no way past it, unless nothing comes for a while or
 * the phone is offline: no one is kept waiting for a network.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  BackHandler,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  streamBooks,
  streamRows,
  streamStarts,
} from '../../domain/coverStream';
import { timeLeftText } from '../../domain/timeLeft';
import { importCounts, useImporting } from '../../stores/importing';
import type { Importing } from '../../stores/importing';
import { useShelfTabs } from '../../stores/bookTabs';
import { useLibrary } from '../../stores/library';
import { Button } from '../../ui/Button';
import { haptics } from '../../ui/haptics';
import { ease } from '../../ui/motion';
import { ProgressBar } from '../../ui/ProgressBar';
import { WaveMist } from '../../ui/WaveMist';
import { coverSizes, makeStyles, sizes, spacing } from '../../ui/theme';
import { openShelf } from '../navigationRef';
import { COVER_GAP, CoverRow } from './CoverRow';
import {
  moreCovers,
  useClock,
  useHeldUp,
  useResume,
  useTimeLeft,
} from './importTime';

/** How long the books take to run off the screen once Open Stoddle is tapped. */
export const LEAVE_MS = 620;

const READY = 'Your shelf is ready';
/** A cover in a row is at most this tall, and shrinks so both rows fit a small phone. */
const MAX_COVER = 176;

/** `onOpen`: in setup, what Open Stoddle does in place of going to Shelf. */
export function ImportingPage({ onOpen }: { onOpen?: () => void } = {}) {
  const now = useImporting(state => state.now);
  const open = useImporting(state => state.open);
  return now && open ? <Page now={now} onOpen={onOpen} /> : null;
}

function Page({ now, onOpen }: { now: Importing; onOpen?: () => void }) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const still = useReducedMotion();
  const { width } = useWindowDimensions();
  const [room, setRoom] = useState(0);
  const { shelfDone, shelfTotal, ready, restLeft } = importCounts(now);
  const time = useClock(!ready);
  const left = useTimeLeft(now, shelfTotal - shelfDone, time);
  const { offline, stuck } = useHeldUp(now, time);
  const stalled = !ready && stuck;

  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => back.remove();
  }, []);
  useResume();

  const wasReady = useRef(ready);
  useEffect(() => {
    if (!ready || wasReady.current) return;
    wasReady.current = true;
    haptics.saved();
    AccessibilityInfo.announceForAccessibility(READY);
  }, [ready]);

  /** The books run on off the screen and the words drop off it, then the app opens. */
  const away = useSharedValue(0);
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    if (!leaving) return undefined;
    const ms = still ? 0 : LEAVE_MS;
    if (ms > 0) away.value = withTiming(1, { duration: ms, easing: ease.in });
    const done = setTimeout(() => {
      if (onOpen) onOpen();
      else openShelf();
      useImporting.getState().close();
    }, ms);
    return () => clearTimeout(done);
  }, [leaving, still, away, onOpen]);
  const openApp = () => setLeaving(true);
  const [footHeight, setFootHeight] = useState(0);
  const drop = useAnimatedStyle(() => ({
    transform: [{ translateY: away.value * footHeight }],
  }));

  const title = ready
    ? READY
    : stalled
    ? 'Your books are in'
    : left === null
    ? 'Getting your shelf ready'
    : `${timeLeftText(left)} left`;
  const detail = ready
    ? restLeft > 0
      ? `${moreCovers(restLeft)} still on the way.`
      : 'Stoddle has looked for every cover.'
    : stalled
    ? offline
      ? "You're offline. The covers come when you're back online."
      : 'Open Library is slow just now. Covers keep coming while you use Stoddle.'
    : left === null
    ? 'Working out the time left…'
    : `Getting your shelf ready. ${shelfDone} of ${shelfTotal} covers.`;

  return (
    <View
      style={styles.page}
      testID="importing-page"
      accessibilityViewIsModal
      onAccessibilityEscape={() => {
        if (ready || stalled) openApp();
      }}
    >
      <WaveMist />
      <View
        style={[styles.rows, { marginTop: insets.top + spacing.md }]}
        onLayout={event => setRoom(event.nativeEvent.layout.height)}
        pointerEvents="box-none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {room > 0 && (
          <Rows room={room} width={width} still={still} away={away} />
        )}
      </View>
      <Animated.View
        onLayout={event => setFootHeight(event.nativeEvent.layout.height)}
        style={[
          styles.foot,
          { paddingBottom: insets.bottom + spacing.md },
          drop,
        ]}
      >
        <View style={styles.words}>
          <Text style={styles.title} accessibilityRole="header">
            {title}
          </Text>
          <Text style={styles.detail}>{detail}</Text>
        </View>
        <ProgressBar
          value={shelfTotal === 0 ? 1 : shelfDone / shelfTotal}
          label="Covers on your shelf"
        />
        {/* Its place is kept, so nothing moves when it comes. */}
        <View style={styles.button}>
          {(ready || stalled) && (
            <Button title="Open Stoddle" onPress={openApp} />
          )}
        </View>
      </Animated.View>
    </View>
  );
}

function Rows({
  room,
  width,
  still,
  away,
}: {
  room: number;
  width: number;
  still: boolean;
  away: SharedValue<number>;
}) {
  const styles = useStyles();
  const books = useLibrary(state => state.books);
  const images = useLibrary(state => state.covers);
  const tabs = useShelfTabs();
  const wanted = useMemo(() => streamBooks(books).map(b => b.id), [books]);
  /** The books whose covers are here, in the order they came: a book never changes row. */
  const arrived = useRef<string[]>([]);
  for (const id of wanted)
    if (images[id] && !arrived.current.includes(id)) arrived.current.push(id);
  const [top, bottom] = streamRows(arrived.current, images);
  const moving = useRef(false);
  moving.current ||= streamStarts(arrived.current.length, wanted.length);

  const coverHeight = Math.min(MAX_COVER, Math.floor(room / 2 - COVER_GAP));
  const row = {
    covers: images,
    tabs,
    moving: moving.current,
    still,
    away,
    width,
    coverHeight,
    coverWidth: Math.round(
      (coverHeight * coverSizes.large.width) / coverSizes.large.height,
    ),
  };
  return (
    <View style={styles.pair} pointerEvents="box-none">
      <CoverRow {...row} ids={top} direction="right" />
      <CoverRow {...row} ids={bottom} direction="left" />
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  page: { ...StyleSheet.absoluteFill, backgroundColor: colors.paper },
  rows: { flex: 1, justifyContent: 'center' },
  pair: { gap: COVER_GAP },
  foot: {
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
  },
  words: { gap: spacing.xs },
  title: { ...type.headline1, color: colors.ink },
  detail: { ...type.sheetMessage, color: colors.faded },
  button: { minHeight: sizes.button },
}));
