// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Your copy, opened (1.2, F27; the user's design, 2026-12-24). The 3D book comes from its place to
 * the middle of the screen as its cover opens, and its pages turn: a drag, a tap on either side or
 * the buttons under it. What is on them is `domain/copyPages`. Back closes the book and puts it
 * back. Only the pages near the open one are painted, so a much borrowed book stays light. With
 * Reduce Motion nothing flies or bends: the open book and each page fade in.
 *
 * The reader's own pages (F24) are added, edited and deleted here. A page that was added or edited is
 * the one the book is open at.
 */
import React, {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AccessibilityInfo,
  BackHandler,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { Canvas, Picture, createPicture } from '@shopify/react-native-skia';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { BOOK, drawOrder, dragPages, leafTurn } from '../../domain/book3d';
import type { BookPose } from '../../domain/book3d';
import { pageFits } from '../../domain/bookPages';
import { bookTabs } from '../../domain/bookTabs';
import type { OwnPage } from '../../domain/bookPages';
import type { CopyPage } from '../../domain/copyPages';
import {
  BOOK_CLOSES,
  BOOK_OPENS,
  PAGE_TURN_MS,
} from '../../domain/motionValues';
import { useLibrary } from '../../stores/library';
import { useBookPages } from '../../stores/bookPages';
import { useBookPicks } from '../../stores/bookPicks';
import { useLoans } from '../../stores/loans';
import { usePageScan } from '../../stores/pageScan';
import { EdgeSwipeView, edgeRefs, useEdgeSwipe } from '../../ui/EdgeSwipe';
import { BackButton } from '../../ui/BackButton';
import {
  coverNow,
  drawBook,
  drawLeaves,
  leafMesh,
  tabMeshes,
} from '../../ui/bookMesh';
import type { BookParts, Mesh } from '../../ui/bookMesh';
import {
  BACK_SCALE,
  PAGE_SCALE,
  paintBack,
  paintPage,
  pastOf,
} from '../../ui/bookPages';
import { Button } from '../../ui/Button';
import { haptics } from '../../ui/haptics';
import {
  CheckIcon,
  ChevronRightIcon,
  PencilIcon,
  PhotoIcon,
  PlusIcon,
  TextIcon,
} from '../../ui/icons';
import { ease, motionTiming } from '../../ui/motion';
import {
  coverShadow,
  makeStyles,
  openBook,
  radius,
  sizes,
  spacing,
  useColors,
} from '../../ui/theme';
import { parseWholeNumber } from '../../ui/NumberPrompt';
import { TextPrompt } from '../../ui/TextPrompt';
import { useConfirm } from '../../ui/useConfirm';
import { photographPage } from '../scan/openBookPhoto';
import { OwnPageEditor } from './OwnPageEditor';
import { UNDO_MS } from './WordsSection';
import { bookTop } from '../menuTop';

/** How far a finger goes before a page follows it, and before letting go turns it. */
const DRAG_FROM = 6;
const DRAG_TURNS = 55;
/** A finger crosses this much of the screen to turn a whole page. */
const DRAG_WIDE = 0.7;
/** A tap left of this turns back. */
const TAP_BACK = 0.4;
/** The room the bar under the book takes, for what goes over it. */
const FOOT_TALL = 72;
/** How many pages either side of the open one are painted. */
const NEAR = 2;

const goneText = ({ leftBy }: OwnPage) =>
  leftBy ? 'Taken out of the book' : 'Page deleted';

const timed = (ms: number) => ({
  duration: ms,
  easing: ease.inOut,
  reduceMotion: ReduceMotion.Never,
});

/** The controls stand over the book: with larger text they would cover it. */
const MOST_TEXT = 1.4;

export function InsideCopy({
  seed,
  pages: latest,
  totalPages,
  readAt,
  parts,
  from,
  startAt = 'first',
  title = 'Inside your copy',
  staysNote = 'It stays on your phone unless you lend it.',
  fixed = false,
  onClosed,
}: {
  /** The book's id: its own pages are kept under it, and its paper is always the same. */
  seed: string;
  pages: readonly CopyPage[];
  /** 0 when it isn't known. */
  totalPages: number;
  /** The page the reader is on, where a new one starts. */
  readAt: number;
  parts: BookParts;
  /** Where the middle of the closed book is on the screen, and how it is turned. */
  from: { x: number; y: number; turn: number };
  /** `mine`: it opens at the first page the reader added. */
  startAt?: 'first' | 'mine';
  title?: string;
  /** Where a page they add goes, under Add a page. */
  staysNote?: string;
  /** No page can be added. */
  fixed?: boolean;
  /** It is closed and back in its place. */
  onClosed: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const [open, setOpen] = useState(() => {
    if (startAt === 'first') return 0;
    const mine = latest.findIndex(each => each.own && !each.locked);
    return Math.max(0, mine < 0 ? latest.findIndex(each => each.own) : mine);
  });
  const closing = useRef(false);
  const { ask, sheet } = useConfirm();
  const about = useLibrary(state => state.books.find(b => b.id === seed));
  const [numbering, setNumbering] = useState(false);
  /** The photo waiting for its page's number; null for a blank page. */
  const photoPage = useRef<string | null>(null);
  /** The page being edited. The book behind it waits, and is painted again once it is done. */
  const [editing, setEditing] = useState<string | null>(null);
  const held = useRef(latest);
  if (editing === null) held.current = latest;
  const pages = held.current;
  const [removed, setRemoved] = useState<OwnPage | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const count = pages.length;
  const page = pages[Math.min(open, count - 1)];
  const { own } = page;
  const edited = latest.find(each => each.own?.id === editing)?.own;

  // 0 is closed in its place, 1 is open in the middle.
  const start = reduceMotion ? 1 : 0;
  const move = useSharedValue(start);
  const cover = useSharedValue(start);
  const fold = useSharedValue(1);
  const at = useSharedValue(open);
  const words = useSharedValue(1);
  const shown = useSharedValue(reduceMotion ? 0 : 1);

  const { model } = parts;
  const back = useMemo(
    () => leafMesh(model, paintBack(seed), BACK_SCALE),
    [model, seed],
  );
  const painted = useRef(
    new Map<string, { of: string; front: Mesh; back: Mesh }>(),
  );
  const fronts = useMemo(() => {
    const first = Math.max(0, open - NEAR);
    const last = Math.min(count - 1, open + NEAR);
    const before = painted.current;
    painted.current = new Map();
    const near: { i: number; front: Mesh; back: Mesh }[] = [];
    for (let i = first; i <= last; i++) {
      const each = pages[i];
      const of = `${each.text} ${each.own?.updatedAt}`;
      let meshes = before.get(each.key);
      if (!meshes || meshes.of !== of) {
        const past = pastOf(each);
        meshes = {
          of,
          front: leafMesh(model, paintPage(each, seed), PAGE_SCALE, past),
          back:
            past > 0
              ? leafMesh(model, paintBack(seed, each), BACK_SCALE, past)
              : back,
        };
      }
      painted.current.set(each.key, meshes);
      near.push({ i, front: meshes.front, back: meshes.back });
    }
    return near;
  }, [open, count, pages, model, seed, back]);

  // The tabs of the pages that aren't painted: those still to come, and all of them once it closes.
  const tabs = useMemo(() => {
    const place = new Map(pages.map((each, i) => [each.own?.id, i]));
    return tabMeshes(
      bookTabs(
        pages.flatMap(each => each.own ?? []),
        totalPages,
      ),
    ).map(one => ({ ...one, at: place.get(one.tab.pageId) ?? 0 }));
  }, [pages, totalPages]);

  const small = Math.min(
    (width / 360) * openBook.scale,
    (height * 0.62) / BOOK.height,
  );
  const pose = useDerivedValue<BookPose>(() => {
    const go = (a: number, b: number) => a + (b - a) * move.value;
    return {
      turn: go(from.turn, 0),
      tilt: go(BOOK.tilt, openBook.tilt),
      scale: go(1, small),
      x: go(from.x, width / 2 + (openBook.x * width) / 360),
      y: go(from.y, height / 2 + openBook.y),
    };
  }, [from, small, width, height]);
  const size = { width, height };

  // Worked out once for both pictures it is in.
  const card = useDerivedValue(
    () => coverNow(model, pose.value, cover.value * BOOK.open),
    [model],
  );

  // The front cover is over the pages until it stands upright, then under them.
  const under = useDerivedValue(() => {
    const [at3d, angle] = [pose.value, cover.value * BOOK.open];
    const closes = fold.value < 1;
    const strip = card.value;
    return createPicture(canvas => {
      'worklet';
      drawBook(
        canvas,
        parts,
        at3d,
        angle,
        angle < 90 ? ['inside', 'pages'] : drawOrder(angle),
        tabs.filter(
          ({ at: i }) => i > open + NEAR || (closes && i < open - NEAR),
        ),
        strip,
      );
    }, size);
  }, [parts, tabs, open, width, height]);
  const over = useDerivedValue(() => {
    const [at3d, angle] = [pose.value, cover.value * BOOK.open];
    const strip = card.value;
    return createPicture(canvas => {
      'worklet';
      if (angle < 90)
        drawBook(canvas, parts, at3d, angle, ['outside'], [], strip);
    }, size);
  }, [parts, width, height]);
  const leaves = useDerivedValue(() => {
    const [at3d, angle] = [pose.value, cover.value * BOOK.open];
    const [place, folded] = [at.value, fold.value];
    return createPicture(canvas => {
      'worklet';
      const first = fronts[0].i;
      const lying = fronts.map(({ i, front, back: other }) => ({
        front,
        back: other,
        slot: i - first,
        turn: leafTurn(i, place, folded),
      }));
      drawLeaves(
        canvas,
        model,
        [
          // The paper under the pages that turn.
          { front: back, back, slot: fronts.length, turn: 0 },
          // Those on the right from the bottom up, then those turned over, the last on top.
          ...lying.filter(({ turn }) => turn < 90).reverse(),
          ...lying.filter(({ turn }) => turn >= 90),
        ],
        angle,
        at3d,
      );
    }, size);
  }, [fronts, back, model, width, height]);

  const say = (next: CopyPage) =>
    AccessibilityInfo.announceForAccessibility(
      `${next.who}, ${next.sub}. ${next.spoken}`,
    );

  // Pages come and go while the book is open. It stays at the page it was on, or goes to the new one.
  const here = useRef(page.key);
  const wanted = useRef<string | null>(null);
  /** Counts what was asked for: the page may be in the book before it is asked for, or after. */
  const [asked, setAsked] = useState(0);
  useLayoutEffect(() => {
    const to = [wanted.current, here.current]
      .map(key => pages.findIndex(each => each.key === key))
      .find(i => i >= 0);
    const next = Math.min(to ?? open, pages.length - 1);
    if (pages[next].key === wanted.current) wanted.current = null;
    here.current = pages[next].key;
    if (next === open) return;
    at.value = next;
    setOpen(next);
    // Only when the pages change or one is asked for: `turnTo` does the rest.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pages, asked]);

  useEffect(() => {
    if (!removed) return;
    const timer = setTimeout(() => setRemoved(null), UNDO_MS);
    return () => clearTimeout(timer);
  }, [removed]);

  const show = (added: OwnPage) => {
    wanted.current = `own ${added.id}`;
    setAsked(n => n + 1);
  };
  function addPage() {
    haptics.choose();
    setNote(null);
    ask({
      title: 'Add a page',
      message: staysNote,
      top: about ? bookTop(about) : undefined,
      action: {
        title: 'Scan the text',
        Icon: TextIcon,
        detail: "The page's words, to read and mark",
        onPress: () =>
          usePageScan.getState().show({
            bookId: seed,
            what: 'page',
            page: readAt,
            toCopy: show,
          }),
      },
      more: [
        {
          title: 'Photo of a page',
          Icon: PhotoIcon,
          detail: 'For a page with a doodle on it',
          onPress: () => {
            photographPage()
              .then(photo => {
                if (!photo) return;
                photoPage.current = photo;
                setNumbering(true);
              })
              .catch(error => {
                console.warn('[bookPages]', error);
                setNote("That photo didn't work. Try again.");
              });
          },
        },
        {
          title: 'Blank page',
          Icon: PencilIcon,
          detail: 'To write and draw on',
          onPress: () => {
            photoPage.current = null;
            setNumbering(true);
          },
        },
      ],
      afterClose: true,
    });
  }
  function finishPage(draft: OwnPage) {
    useBookPages
      .getState()
      .finish(draft)
      .then(() => {
        haptics.logged();
        AccessibilityInfo.announceForAccessibility('In the book');
      })
      .catch(error => {
        console.warn('[bookPages]', error);
        setNote("That didn't save. Try again.");
      });
  }
  function removePage(gone: OwnPage) {
    useBookPages
      .getState()
      .remove(gone)
      .then(() => {
        haptics.swipe();
        setRemoved(gone);
        AccessibilityInfo.announceForAccessibility(goneText(gone));
      })
      .catch(error => {
        console.warn('[bookPages]', error);
        setNote("That didn't delete. Try again.");
      });
  }

  /** The quote or word itself stays in its list. */
  function takeOut({ pick, left }: CopyPage) {
    haptics.swipe();
    const work = pick
      ? useBookPicks.getState().pick(seed, pick, false)
      : left
      ? useLoans.getState().keepLeft(left.loanId, left.key, false)
      : Promise.resolve();
    work
      .then(() =>
        AccessibilityInfo.announceForAccessibility('Taken out of the book'),
      )
      .catch(error => {
        console.warn('[copy]', error);
        setNote("That didn't save. Try again.");
      });
  }

  const first = useRef(page);
  useEffect(() => {
    if (reduceMotion)
      shown.value = withTiming(1, motionTiming('quick', 'out', true));
    else {
      move.value = withTiming(1, timed(BOOK_OPENS.move));
      cover.value = withDelay(
        BOOK_OPENS.coverAfter,
        withTiming(1, timed(BOOK_OPENS.cover)),
        ReduceMotion.Never,
      );
    }
    say(first.current);
  }, [reduceMotion, shown, move, cover]);

  function turnTo(to: number) {
    if (closing.current) return;
    const next = Math.max(0, Math.min(count - 1, to));
    if (reduceMotion) {
      at.value = next;
      words.value = 0;
      words.value = withTiming(1, motionTiming('quick', 'out', true));
    } else at.value = withTiming(next, timed(PAGE_TURN_MS));
    if (next === open) return;
    haptics.choose();
    here.current = pages[next].key;
    setOpen(next);
    say(pages[next]);
  }

  function close() {
    if (closing.current) return;
    closing.current = true;
    if (reduceMotion) {
      shown.value = withTiming(0, motionTiming('quick', 'in', true), () => {
        scheduleOnRN(onClosed);
      });
      return;
    }
    fold.value = withTiming(0, timed(BOOK_CLOSES.pages));
    cover.value = withTiming(0, timed(BOOK_CLOSES.cover));
    move.value = withDelay(
      BOOK_CLOSES.moveAfter,
      withTiming(0, timed(BOOK_CLOSES.move), () => {
        scheduleOnRN(onClosed);
      }),
      ReduceMotion.Never,
    );
  }
  const closeNow = useRef(close);
  closeNow.current = close;
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      closeNow.current();
      return true;
    });
    return () => sub.remove();
  }, []);

  const across = width * DRAG_WIDE;
  const edge = useEdgeSwipe({
    left: true,
    onSwipe: close,
    after: 'return',
    testID: 'inside-copy',
  });
  const pan = Gesture.Pan()
    .requireExternalGestureToFail(...edgeRefs(edge.gestures))
    .activeOffsetX([-DRAG_FROM, DRAG_FROM])
    .maxPointers(1)
    .onUpdate(event => {
      if (!reduceMotion)
        at.value = dragPages(open, count, event.translationX, across);
    })
    .onEnd(event => {
      const by =
        event.translationX < -DRAG_TURNS
          ? 1
          : event.translationX > DRAG_TURNS
          ? -1
          : 0;
      scheduleOnRN(turnTo, open + by);
    });
  const tap = Gesture.Tap().onEnd(event => {
    scheduleOnRN(turnTo, open + (event.x > width * TAP_BACK ? 1 : -1));
  });

  const allStyle = useAnimatedStyle(() => ({ opacity: shown.value }));
  const pageStyle = useAnimatedStyle(() => ({ opacity: move.value }));
  // What is round the book waits until it is nearly open, and is the first to go.
  const roundStyle = useAnimatedStyle(() => ({
    opacity: Math.max(0, cover.value * 4 - 3),
  }));
  const wordsStyle = useAnimatedStyle(() => ({ opacity: words.value }));

  return (
    <EdgeSwipeView
      style={[StyleSheet.absoluteFill, styles.over, allStyle]}
      edge={edge}
      accessibilityViewIsModal
      onAccessibilityEscape={close}
      testID="inside-copy"
    >
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, styles.page, pageStyle]}
      />
      <GestureDetector gesture={Gesture.Exclusive(pan, tap)}>
        <View
          style={StyleSheet.absoluteFill}
          collapsable={false}
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
        >
          <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
            <Picture picture={under} />
          </Canvas>
          <Animated.View
            style={[StyleSheet.absoluteFill, wordsStyle]}
            pointerEvents="none"
          >
            <Canvas style={StyleSheet.absoluteFill}>
              <Picture picture={leaves} />
            </Canvas>
          </Animated.View>
          <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
            <Picture picture={over} />
          </Canvas>
        </View>
      </GestureDetector>

      <Animated.View style={[styles.bar, { top: insets.top }, roundStyle]}>
        <Text
          style={styles.title}
          accessibilityRole="header"
          numberOfLines={1}
          maxFontSizeMultiplier={1.4}
        >
          {title}
        </Text>
        <BackButton onPress={close} />
        <View style={styles.space} />
        {fixed ? null : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add a page"
            onPress={addPage}
            style={styles.turn}
          >
            <PlusIcon color={colors.buckram} size={sizes.rowIcon} />
          </Pressable>
        )}
      </Animated.View>
      <Animated.View
        style={[
          styles.actions,
          { bottom: insets.bottom + spacing.md + FOOT_TALL },
          roundStyle,
        ]}
        pointerEvents="box-none"
      >
        {note ? (
          <Text
            maxFontSizeMultiplier={MOST_TEXT}
            style={styles.sub}
            accessibilityLiveRegion="polite"
          >
            {note}
          </Text>
        ) : removed ? (
          <>
            <Text maxFontSizeMultiplier={MOST_TEXT} style={styles.sub}>
              {goneText(removed)}
            </Text>
            <Button
              title="Undo"
              variant="plain"
              compact
              maxScale={MOST_TEXT}
              onPress={() => {
                show(removed);
                setRemoved(null);
                useBookPages
                  .getState()
                  .putBack(removed)
                  .catch(error => {
                    console.warn('[bookPages]', error);
                    setNote("That didn't come back. Try again.");
                    setRemoved(removed);
                  });
              }}
            />
          </>
        ) : own?.leftBy ? (
          <Button
            title="Take out of the book"
            compact
            maxScale={MOST_TEXT}
            variant="plain"
            onPress={() => removePage(own)}
          />
        ) : own && !page.locked ? (
          <>
            {own.draft ? (
              <Button
                title="Put in the book"
                compact
                maxScale={MOST_TEXT}
                icon={<CheckIcon color={colors.onAccent} size={16} />}
                onPress={() => finishPage(own)}
              />
            ) : null}
            <Button
              title="Edit page"
              compact
              variant={own.draft ? 'plain' : 'primary'}
              maxScale={MOST_TEXT}
              onPress={() => {
                haptics.choose();
                setEditing(own.id);
              }}
            />
            <Button
              title="Delete"
              variant="danger"
              compact
              maxScale={MOST_TEXT}
              onPress={() => removePage(own)}
            />
          </>
        ) : page.pick || page.left ? (
          <Button
            title="Take out of the book"
            compact
            maxScale={MOST_TEXT}
            variant="plain"
            onPress={() => takeOut(page)}
          />
        ) : page.kind === 'empty' ? (
          <Button
            title="Add a page"
            compact
            maxScale={MOST_TEXT}
            onPress={addPage}
          />
        ) : null}
      </Animated.View>
      <Animated.View
        style={[
          styles.foot,
          { bottom: insets.bottom + spacing.md },
          roundStyle,
        ]}
      >
        <Turn
          label="Page before"
          back
          disabled={open === 0}
          onPress={() => turnTo(open - 1)}
        />
        <View
          style={styles.which}
          accessible
          accessibilityLabel={`${own?.draft ? 'Draft. ' : ''}${page.who}, ${
            page.sub
          }. ${page.spoken}`}
        >
          <Text
            maxFontSizeMultiplier={MOST_TEXT}
            style={styles.who}
            numberOfLines={2}
          >
            {page.who}
            {own?.draft ? <Text style={styles.draft}>{'  Draft'}</Text> : null}
          </Text>
          <Text
            maxFontSizeMultiplier={MOST_TEXT}
            style={styles.sub}
            numberOfLines={2}
          >
            {page.sub}
          </Text>
        </View>
        <Turn
          label="Next page"
          disabled={open === count - 1}
          onPress={() => turnTo(open + 1)}
        />
      </Animated.View>
      <TextPrompt
        visible={numbering}
        heading="Which page is it?"
        message="Your page goes there, among the others."
        label="Page"
        action="Add"
        invalid={
          totalPages > 0
            ? `The page needs to be from 1 to ${totalPages}.`
            : 'The page needs to be 1 or more.'
        }
        initial={readAt > 0 ? String(readAt) : ''}
        parse={text => {
          const value = parseWholeNumber(text);
          return value !== null && pageFits(value, totalPages) ? value : null;
        }}
        keyboardType="number-pad"
        onCancel={() => setNumbering(false)}
        onSave={async value => {
          const added = await useBookPages
            .getState()
            .add(
              seed,
              photoPage.current
                ? { page: value, kind: 'photo', photo: photoPage.current }
                : { page: value, kind: 'written', draft: true },
            );
          show(added);
          setNumbering(false);
          // A blank page is for writing on; a photo already has what it was taken for.
          if (!photoPage.current) setEditing(added.id);
          photoPage.current = null;
        }}
      />
      {sheet}
      {edited && (
        <OwnPageEditor
          key={edited.id}
          page={edited}
          totalPages={totalPages}
          onDone={() => setEditing(null)}
        />
      )}
    </EdgeSwipeView>
  );
}

function Turn({
  label,
  back = false,
  disabled,
  onPress,
}: {
  label: string;
  back?: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.turn, back && styles.flip, disabled && styles.off]}
    >
      <ChevronRightIcon color={colors.buckram} size={sizes.rowIcon} />
    </Pressable>
  );
}

const useStyles = makeStyles((colors, type) => ({
  over: { zIndex: 1 },
  page: { backgroundColor: colors.paper },
  bar: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    minHeight: sizes.minTap,
    flexDirection: 'row',
    alignItems: 'center',
  },
  title: {
    ...type.navTitle,
    color: colors.ink,
    position: 'absolute',
    left: sizes.minTap + spacing.sm,
    right: sizes.minTap + spacing.sm,
    textAlign: 'center',
  },
  space: { flex: 1 },
  foot: {
    ...coverShadow,
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.xs,
    borderRadius: radius.capsule,
    backgroundColor: colors.leaf,
  },
  which: { flex: 1, alignItems: 'center' },
  who: { ...type.headline, color: colors.ink, textAlign: 'center' },
  actions: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    // Three buttons for a draft, which a small phone hasn't the width for.
    flexWrap: 'wrap-reverse',
    gap: spacing.sm,
  },
  draft: { ...type.footnote, color: colors.gilt },
  sub: { ...type.footnote, color: colors.faded, textAlign: 'center' },
  turn: {
    width: sizes.minTap,
    height: sizes.minTap,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flip: { transform: [{ rotate: '180deg' }] },
  off: { opacity: 0.3 },
}));
