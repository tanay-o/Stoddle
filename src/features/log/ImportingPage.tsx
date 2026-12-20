// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Importing (1.1, user's design 2026-12-20): a page over the whole app while the covers Shelf shows
 * come in. The app's mist with its two waves fills it; once a few covers are in, the reader's own
 * books drift over it in two rows, the top one left to right and the bottom one right to left. Under
 * them are the time left and a thin bar. When Shelf's covers have all been tried, **Open Stoddle**
 * opens Shelf while the rest go on (`stores/importing.ts`). Until then there is no way past it,
 * unless nothing comes for a while or the phone is offline: no one is kept waiting for a network.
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
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  streamBooks,
  streamRows,
  streamStarts,
} from '../../domain/coverStream';
import { timeLeftText } from '../../domain/timeLeft';
import { importCounts, useImporting } from '../../stores/importing';
import type { Importing } from '../../stores/importing';
import { useLibrary } from '../../stores/library';
import { Button } from '../../ui/Button';
import { haptics } from '../../ui/haptics';
import { ProgressBar } from '../../ui/ProgressBar';
import { WaveMist } from '../../ui/WaveMist';
import { coverSizes, makeStyles, sizes, spacing } from '../../ui/theme';
import { openShelf } from '../navigationRef';
import { CoverRow } from './CoverRow';
import {
  moreCovers,
  useClock,
  useHeldUp,
  useResume,
  useTimeLeft,
} from './importTime';

const READY = 'Your shelf is ready';
/** A cover in a row is at most this tall, and shrinks so both rows fit a small phone. */
const MAX_COVER = 252;

export function ImportingPage() {
  const now = useImporting(state => state.now);
  const open = useImporting(state => state.open);
  return now && open ? <Page now={now} /> : null;
}

function Page({ now }: { now: Importing }) {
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

  function openApp() {
    openShelf();
    useImporting.getState().close();
  }

  const title = ready
    ? READY
    : stalled
    ? 'Your books are in'
    : left === null
    ? 'Getting your shelf ready'
    : `${timeLeftText(left)} left`;
  const detail = ready
    ? restLeft > 0
      ? `${moreCovers(restLeft)} ${
          restLeft === 1 ? 'is' : 'are'
        } still downloading.`
      : 'Every cover has been looked for.'
    : stalled
    ? offline
      ? "You're offline. Covers download once you're back online."
      : 'Open Library is slow right now. Covers keep downloading while you use the app.'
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
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {room > 0 && <Rows room={room} width={width} still={still} />}
      </View>
      <View
        style={[styles.foot, { paddingBottom: insets.bottom + spacing.md }]}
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
      </View>
    </View>
  );
}

function Rows({
  room,
  width,
  still,
}: {
  room: number;
  width: number;
  still: boolean;
}) {
  const styles = useStyles();
  const books = useLibrary(state => state.books);
  const images = useLibrary(state => state.covers);
  const wanted = useMemo(() => streamBooks(books).map(b => b.id), [books]);
  /** The books whose covers are here, in the order they came: a book never changes row. */
  const arrived = useRef<string[]>([]);
  for (const id of wanted)
    if (images[id] && !arrived.current.includes(id)) arrived.current.push(id);
  const [top, bottom] = streamRows(arrived.current, images);
  const moving = useRef(false);
  moving.current ||= streamStarts(arrived.current.length, wanted.length);

  const coverHeight = Math.min(MAX_COVER, Math.floor((room - spacing.md) / 2));
  const row = {
    covers: images,
    moving: moving.current,
    still,
    width,
    coverHeight,
    coverWidth: Math.round(
      (coverHeight * coverSizes.large.width) / coverSizes.large.height,
    ),
  };
  return (
    <View style={styles.pair}>
      <CoverRow {...row} ids={top} direction="right" />
      <CoverRow {...row} ids={bottom} direction="left" />
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  page: { ...StyleSheet.absoluteFill, backgroundColor: colors.paper },
  rows: { flex: 1, justifyContent: 'center' },
  pair: { gap: spacing.md },
  foot: {
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
  },
  words: { gap: spacing.xs },
  title: { ...type.title1, color: colors.ink },
  detail: { ...type.sheetMessage, color: colors.faded },
  button: { minHeight: sizes.button },
}));
