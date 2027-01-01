// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Opening a cover (1.2; the user's design, 2026-12-27), from the plus on a book's page. There is
 * nothing to choose: the book's cover flies to the middle while one new cover is found, on the phone
 * already or downloaded (`useEditionCovers.findMore`). Then the old cover is peeled off it
 * (`PeelingCover`). The Bloom is spent at the first pull, from the picture on the phone
 * (`useUnlocks.unlock`), so what is seen is always paid for, and kept. Then it goes on the book, or
 * joins its other covers. A cover that isn't found says why and spends nothing.
 *
 * It is the flat cover that peels, for a book with a copy in 3D too: only the reader's own copy is
 * ever a 3D book. Everything flies in and out; only the paper behind it fades.
 */
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { bindingForTitle } from '../../domain/bindings';
import { openLibraryLanguage } from '../../domain/bookLookup';
import type { EditionCover } from '../../domain/bookLookup';
import { DURATION } from '../../domain/motionValues';
import {
  coverToOpen,
  lockedEditions,
  readNumberOf,
} from '../../domain/unlocks';
import { useBloom } from '../../stores/bloom';
import { wearCover } from '../../stores/bookCopies';
import { deviceLocale } from '../../stores/device';
import { useEditionCovers } from '../../stores/editionCovers';
import type { FindResult } from '../../stores/editionCovers';
import { useLibrary } from '../../stores/library';
import { usePrintedSize } from '../../stores/printedSizes';
import { useUnlocks } from '../../stores/unlocks';
import { EdgeBack } from '../../ui/EdgeSwipe';
import { BackBar } from '../../ui/BackButton';
import { BookCover } from '../../ui/BookCover';
import { Button } from '../../ui/Button';
import { coverBox } from '../../ui/coverBox';
import { haptics } from '../../ui/haptics';
import { BloomIcon, CheckIcon } from '../../ui/icons';
import { motionTiming } from '../../ui/motion';
import { makeStyles, sizes, spacing, useColors } from '../../ui/theme';
import { meshErrorText } from '../meshErrorText';
import { LOOKUPS_OFF_FIND, UNLOCK_FAILED } from '../lookupConsent';
import { stackSpot } from './EditionCarousel';
import type { LogParams } from './LogNavigator';
import { PeelingCover } from './PeelingCover';

type Props = NativeStackScreenProps<LogParams, 'CoverPull'>;

/** Why no cover was found. */
const NOT_FOUND: Record<Exclude<FindResult, 'done'>, string> = {
  none: 'Open Library has no more covers for this book.',
  off: LOOKUPS_OFF_FIND,
  offline: "You're offline. Try again when you're back online.",
  busy: 'Open Library is busy. Try again in a few minutes.',
  failed: "Open Library didn't answer.",
};
const NOTHING_SPENT = 'No Bloom was spent.';
/** The words and buttons come up from below the screen, this far. */
const FOOT_BELOW = 320;
/** The most the cover grows from its size in the book view. */
const LARGER = 1.25;

type Stage =
  | { kind: 'finding' }
  /** `drawn` once the peel shows and the cover that flew in can go. */
  | { kind: 'peel'; next: Next; drawn: boolean }
  | { kind: 'open'; next: Next }
  | { kind: 'failed'; title: string; why: string; again: boolean };

interface Next {
  edition: EditionCover;
  image: string;
}

/** The next cover to open, if its picture is on the phone. */
async function onPhone(id: string): Promise<Next | null> {
  const { editions, unlocks, ahead, pictureOf } = useUnlocks.getState();
  const edition = coverToOpen(
    lockedEditions(
      editions[id] ?? [],
      new Set(unlocks.filter(u => u.bookId === id).map(u => u.coverId)),
      openLibraryLanguage(deviceLocale()),
    ),
    new Set(ahead.ready[id] ?? []),
  );
  const image = edition && (await pictureOf(edition.coverId));
  return edition && image ? { edition, image } : null;
}

const failed = (why: string, again = true, title = 'The cover didn’t load') =>
  ({ kind: 'failed', title, why, again } as const);

/** Finds the one cover to open, downloading it if none is on the phone. */
async function findCover(id: string): Promise<Next | Stage> {
  const here = await onPhone(id);
  if (here) return here;
  const result = await useEditionCovers.getState().findMore(id);
  if (result === 'none') return failed(NOT_FOUND.none, false, 'No more covers');
  if (result !== 'done') return failed(NOT_FOUND[result], result !== 'off');
  return (await onPhone(id)) ?? failed(NOT_FOUND.none, false, 'No more covers');
}

export function CoverPullScreen({ route, navigation }: Props) {
  const { id, from, copyBeside = false } = route.params;
  const styles = useStyles();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const book = useLibrary(state => state.books.find(b => b.id === id));
  const balance = useBloom(state => state.balance);
  /** What the book wore as this opened: a book on its cloth wears the new cover once it is paid. */
  const [old] = useState(() => useLibrary.getState().covers[id]);
  const printed = usePrintedSize(id);
  /** The old cover's size; the new one has its own (2026-12-31). */
  const oldBox = useMemo(() => coverBox('large', old, printed), [old, printed]);
  const [stage, setStage] = useState<Stage>({ kind: 'finding' });
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  /** The room for a cover, over the words. */
  const roomTall =
    height - insets.top - insets.bottom - sizes.minTap - FOOT_BELOW;
  const scale = Math.min(LARGER, roomTall / oldBox.height);
  // The middle of the screen, a little up: the words stand under it.
  const middle = {
    x: width / 2,
    y: insets.top + sizes.minTap + roomTall / 2 + spacing.lg,
  };
  const place = from
    ? {
        x: from.x + from.width / 2,
        y: from.y + from.height / 2,
        scale: from.width / oldBox.width,
      }
    : { ...middle, scale };

  const page = useSharedValue(0);
  const foot = useSharedValue(1);
  /** The cover's own place: its middle, and its size against its size in the book view. */
  const cx = useSharedValue(reduceMotion ? middle.x : place.x);
  const cy = useSharedValue(reduceMotion ? middle.y : place.y);
  const cs = useSharedValue(reduceMotion ? scale : place.scale);
  /** How much smaller the new cover is while the old one lies over it, so that it is hidden. */
  const under = useSharedValue(1);
  const flyTo = (to: { x: number; y: number; scale: number }) => {
    const timing = motionTiming('emphasized', 'inOut', reduceMotion);
    cx.value = withTiming(to.x, timing);
    cy.value = withTiming(to.y, timing);
    cs.value = withTiming(to.scale, timing);
  };

  const live = useRef(true);
  const find = useCallback(async () => {
    setStage({ kind: 'finding' });
    // The cover is always seen to arrive before its corner lifts.
    const [found] = await Promise.all([
      findCover(id).catch(error => {
        console.warn('[editions]', error);
        return failed(NOT_FOUND.failed);
      }),
      new Promise<void>(done => setTimeout(done, DURATION.emphasized)),
    ]);
    if (!live.current) return;
    setStage(
      'kind' in found ? found : { kind: 'peel', next: found, drawn: false },
    );
  }, [id]);
  useEffect(() => {
    live.current = true;
    page.value = withTiming(1, motionTiming('standard', 'out', reduceMotion));
    flyTo({ ...middle, scale });
    find();
    return () => {
      live.current = false;
    };
    // Once, as it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The words under it come up each time what they say is ready.
  const footed = stage.kind === 'open' || stage.kind === 'failed';
  useEffect(() => {
    foot.value = withTiming(
      footed ? 0 : 1,
      motionTiming('emphasized', footed ? 'out' : 'in', reduceMotion),
    );
  }, [footed, foot, reduceMotion]);

  // On the way out the cover flies back: to the book, or to its other covers when it only joins them.
  const wearing = useRef(true);
  const nowBox = useRef(oldBox);
  const left = useRef(false);
  useEffect(
    () =>
      navigation.addListener('beforeRemove', event => {
        if (left.current) return;
        event.preventDefault();
        left.current = true;
        const go = () => navigation.dispatch(event.data.action);
        foot.value = withTiming(
          1,
          motionTiming('standard', 'in', reduceMotion),
        );
        under.value = withTiming(
          1,
          motionTiming('emphasized', 'inOut', reduceMotion),
        );
        if (from && !reduceMotion) {
          const now = nowBox.current;
          const stack = stackSpot(width, copyBeside, 0, now, oldBox);
          flyTo(
            wearing.current
              ? {
                  // Its top is where every cover's is on the book's page.
                  x: place.x,
                  y: from.y + (now.height * place.scale) / 2,
                  scale: place.scale,
                }
              : {
                  x: place.x + stack.x,
                  y: place.y + stack.y,
                  scale: stack.scale,
                },
          );
        }
        page.value = withTiming(
          0,
          motionTiming('emphasized', 'inOut', reduceMotion),
          () => scheduleOnRN(go),
        );
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [navigation, reduceMotion, width],
  );

  /** The Bloom, asked for once however often the corner is pulled. */
  const paid = useRef<Promise<boolean> | null>(null);
  function pay(next: Next): Promise<boolean> {
    paid.current ??= (async () => {
      let why: string;
      try {
        const result = await useUnlocks
          .getState()
          .unlock(
            id,
            next.edition.coverId,
            readNumberOf(id, useLibrary.getState().reads),
          );
        if (result.ok) {
          // A book on its binding now wears this cover (2026-12-15): Shelf shows it at once.
          useLibrary
            .getState()
            .refresh()
            .catch(error => console.warn('[covers]', error));
          return true;
        }
        why = UNLOCK_FAILED[result.reason];
      } catch (error) {
        console.warn('[editions]', error);
        why = 'Something went wrong on this phone.';
      }
      haptics.notEnough();
      paid.current = null;
      if (live.current) setStage(failed(why, true, 'The cover didn’t open'));
      return false;
    })();
    return paid.current;
  }

  async function use(next: Next) {
    if (busy) return;
    setBusy(true);
    try {
      await wearCover(id, next.image);
      wearing.current = true;
      navigation.goBack();
    } catch (error) {
      setNote(meshErrorText(error));
      setBusy(false);
    }
  }

  const pageStyle = useAnimatedStyle(() => ({ opacity: page.value }));
  const footStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: foot.value * (FOOT_BELOW + insets.bottom) }],
  }));
  const next =
    stage.kind === 'peel' || stage.kind === 'open' ? stage.next : null;
  /** The new cover lies under the old one from the moment the peel is drawn over it. */
  const newShows =
    stage.kind === 'open' || (stage.kind === 'peel' && stage.drawn);
  const newBox = useMemo(
    () => (next ? coverBox('large', next.image, printed) : oldBox),
    [next, printed, oldBox],
  );
  const box = newShows ? newBox : oldBox;
  nowBox.current = box;
  const coverStyle = useAnimatedStyle(
    () => ({
      transform: [
        { translateX: cx.value - box.width / 2 },
        { translateY: cy.value - box.height / 2 },
        { scale: cs.value * under.value },
      ],
    }),
    [box],
  );
  /** How large the new cover may be under the old one, and in the middle of the screen. */
  const hidden = Math.min(
    1,
    oldBox.width / newBox.width,
    oldBox.height / newBox.height,
  );
  const alone = Math.min(1, roomTall / (newBox.height * scale));

  if (!book) return null;
  const binding = book.binding ?? bindingForTitle(book.title);
  const facts = next
    ? [
        next.edition.year,
        next.edition.publisher,
        next.edition.pages && `${next.edition.pages} pages`,
      ]
        .filter(Boolean)
        .join(' · ')
    : '';

  return (
    <EdgeBack
      style={styles.root}
      testID="cover-pull"
      onBack={() => navigation.goBack()}
      onAccessibilityEscape={() => navigation.goBack()}
    >
      <Animated.View
        style={[StyleSheet.absoluteFill, styles.page, pageStyle]}
        pointerEvents="none"
      />
      <Animated.View
        style={[styles.cover, coverStyle]}
        pointerEvents="none"
        testID={newShows ? 'new-cover' : 'old-cover'}
      >
        <BookCover
          binding={binding}
          size="large"
          title={book.title}
          image={newShows ? next!.image : old}
          box={box}
        />
      </Animated.View>
      {stage.kind === 'peel' ? (
        <PeelingCover
          image={old}
          binding={binding}
          title={book.title}
          box={oldBox}
          area={{
            width,
            height,
            x: middle.x - (oldBox.width * scale) / 2,
            y: middle.y - (oldBox.height * scale) / 2,
          }}
          scale={scale}
          onPulled={() => pay(stage.next)}
          onDrawn={() => {
            // The peel is drawn over it now, so nothing is seen to shrink.
            under.value = hidden;
            setStage(s => (s.kind === 'peel' ? { ...s, drawn: true } : s));
          }}
          onOff={() => {
            haptics.unlocked();
            wearing.current = false;
            under.value = withTiming(
              alone,
              motionTiming('standard', 'out', reduceMotion),
            );
            setStage({ kind: 'open', next: stage.next });
          }}
        />
      ) : null}

      {stage.kind === 'finding' || stage.kind === 'peel' ? (
        <View
          pointerEvents="none"
          style={[styles.say, { bottom: insets.bottom + spacing.xl * 2 }]}
        >
          <Text style={styles.title} accessibilityLiveRegion="polite">
            {stage.kind === 'finding' ? 'Finding a cover' : 'Peel the corner'}
          </Text>
          {stage.kind === 'finding' ? <Looking /> : null}
        </View>
      ) : null}

      <Animated.View
        style={[
          styles.foot,
          { paddingBottom: insets.bottom + spacing.md },
          footStyle,
        ]}
        pointerEvents={footed ? 'auto' : 'none'}
      >
        {stage.kind === 'open' ? (
          <>
            <View style={styles.words}>
              <Text style={styles.title} accessibilityRole="header">
                Your new cover
              </Text>
              {facts ? <Text style={styles.quiet}>{facts}</Text> : null}
              {note ? (
                <Text
                  style={[styles.quiet, styles.danger]}
                  accessibilityLiveRegion="polite"
                >
                  {note}
                </Text>
              ) : null}
            </View>
            <Button
              title="Use this cover"
              icon={<CheckIcon color={colors.onAccent} size={20} />}
              onPress={() => {
                use(stage.next).catch(() => {});
              }}
            />
            <Button
              title="Keep the old one"
              variant="plain"
              onPress={() => navigation.goBack()}
            />
          </>
        ) : stage.kind === 'failed' ? (
          <>
            <View style={styles.words} accessibilityLiveRegion="polite">
              <Text style={styles.title} accessibilityRole="header">
                {stage.title}
              </Text>
              <Text
                style={styles.quiet}
              >{`${stage.why} ${NOTHING_SPENT}`}</Text>
            </View>
            {stage.again ? (
              <Button
                title="Try again"
                onPress={() => {
                  find().catch(() => {});
                }}
              />
            ) : (
              <Button title="Done" onPress={() => navigation.goBack()} />
            )}
          </>
        ) : null}
      </Animated.View>

      <Animated.View style={[styles.bar, pageStyle]} pointerEvents="box-none">
        <BackBar top={insets.top} onPress={() => navigation.goBack()} />
        <View
          style={[styles.bloom, { top: insets.top }]}
          accessible
          accessibilityLabel={`You have ${balance} Bloom`}
        >
          <BloomIcon color={colors.bloom} size={18} />
          <Text style={styles.balance} maxFontSizeMultiplier={1.6}>
            {balance}
          </Text>
        </View>
      </Animated.View>
    </EdgeBack>
  );
}

/** A short line going to and fro while a cover is looked for: how long it takes isn't known. */
function Looking() {
  const styles = useStyles();
  const reduceMotion = useReducedMotion();
  const at = useSharedValue(0);
  useEffect(() => {
    if (reduceMotion) return;
    at.value = withRepeat(withTiming(1, { duration: 900 }), -1, true);
    return () => cancelAnimation(at);
  }, [at, reduceMotion]);
  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: at.value * (TRACK - TRACK / 3) }],
  }));
  return (
    <View style={styles.track}>
      <Animated.View style={[styles.seeker, style]} />
    </View>
  );
}
const TRACK = 150;

const useStyles = makeStyles((colors, type) => ({
  root: { flex: 1 },
  page: { backgroundColor: colors.paper },
  cover: { position: 'absolute', top: 0, left: 0 },
  say: {
    position: 'absolute',
    left: spacing.xl,
    right: spacing.xl,
    alignItems: 'center',
    gap: spacing.md,
  },
  foot: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: spacing.md,
    gap: spacing.sm,
  },
  words: { alignItems: 'center', gap: 2, paddingBottom: spacing.sm },
  title: { ...type.title3, color: colors.ink, textAlign: 'center' },
  quiet: { ...type.subhead, color: colors.faded, textAlign: 'center' },
  danger: { color: colors.danger },
  bar: { position: 'absolute', top: 0, left: 0, right: 0 },
  bloom: {
    position: 'absolute',
    right: spacing.md,
    minHeight: sizes.minTap,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  balance: { ...type.headline, color: colors.bloom },
  track: {
    width: TRACK,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.rule,
    overflow: 'hidden',
  },
  seeker: {
    width: TRACK / 3,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.buckram,
  },
}));
