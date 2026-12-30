// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A pile of books on a gently curved shelf: Reading now, Reading next, Want to read, Finished and Didn't finish
 * all use it. Turn it with your thumb and it settles a cover into the middle with a firm tap. Tap a
 * side cover and it glides to the middle, every other cover shifting in step; tap the middle one to
 * open it. The whole shelf runs off one animated value, so a new touch takes over from wherever it
 * is. The shelf is always
 * centred: a pile of its own starts on its middle book, so one book sits alone in the middle and
 * three sit as a centred group. Hold a book for its Edit menu. The last place holds "Add a book" or "See all". Log shows the
 * covers in place at launch, with no intro (0.11.1): the launch layer waits for them to load. On
 * Reading now the middle cover is a fifth bigger and its neighbours stand back; the size follows the
 * scroll, so a cover grows as it slides in and shrinks as it leaves. With Reduce Motion on, the
 * shelf is a straight row and nothing pops.
 *
 * Books have their own sizes and shapes (2026-12-31): they stand on one line, with the same gap
 * between every two. The scroll therefore counts books, not points.
 */
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ComponentRef } from 'react';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import {
  GestureDetector,
  useCompetingGestures,
  usePanGesture,
} from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';
import type { ShelfFocus } from '../../domain/shelf';
import { scheduleOnRN } from 'react-native-worklets';

import { bindingForTitle } from '../../domain/bindings';
import type { Rect } from '../../domain/coverFlight';
import type { BindingName } from '../../domain/bindings';
import type { BookTab } from '../../domain/bookTabs';
import type { Box } from '../../domain/bookBox';
import type { PrintedSize } from '../../domain/editionFacts';
import type { LibraryBook } from '../../domain/library';
import {
  SHELF_REACH,
  centredIndex,
  coverPose,
  flyingOffset,
  placeOf,
  settlePlace,
  shelfFocus,
  shelfMiddles,
  startIndex,
  valueAt,
} from '../../domain/shelf';
import { swipeIntent } from '../../domain/coverSwipe';
import { useLibrary } from '../../stores/library';
import { coverBox } from '../../ui/coverBox';
import { useWaitForEdges } from '../../ui/EdgeSwipe';
import { duration, ease, motionTiming, spring } from '../../ui/motion';
import { BookCover } from '../../ui/BookCover';
import { haptics } from '../../ui/haptics';
import { measureInWindow } from '../../ui/measure';
import { ChevronRightIcon, PlusIcon } from '../../ui/icons';
import { Marquee } from '../../ui/Marquee';
import { CoverGlow } from '../../ui/CoverGlow';
import { CoverTabs } from '../../ui/CoverTabs';
import {
  coverSizes,
  makeStyles,
  radius,
  shelfCurve,
  shelfFocus as focusLook,
  shelfFoot,
  shelfMark,
  sizes,
  spacing,
  tabular,
  useColors,
} from '../../ui/theme';
import { setShelfSlot } from './shelfSlots';
import { useFlyIn } from './useFlyIn';
import { HOLD_MS } from '../../ui/hold';

const GAP = 18;
/** The bar under the middle book. */
const MARK = 2;
/** The light a book you own gives off goes well past it, so it has no edge. */
const LIGHT_REACH = 1.5;
/** How far a swiped cover follows the thumb, as a share of the drag. */
const SWIPE_FOLLOW = 0.3;
/** A vertical swipe on the middle cover only starts after this much movement. */
const SWIPE_START = 12;
/** How much a cover tapped to the middle grows as it lands, and when. */
const POP_SCALE = 1.08;
const POP_AFTER_MS = duration.standard - 30;
const POP_GROW_MS = 110;
/** A pan only takes the shelf once the thumb has gone this far sideways, so taps stay taps. */
const PAN_START = 8;
const PAN_FAIL_Y = 16;

/** What a shelf needs of a book: a library book, or a circle's. */
export type ShelfBook = Pick<LibraryBook, 'id' | 'title'> & {
  binding: BindingName | null;
};

export interface ShelfEnd {
  kind: 'add' | 'more';
  /** "Add a book", or "See all 12": what a screen reader says. */
  label: string;
  /** For 'more': the pile's size, shown under the arrow. */
  count?: number;
  onPress: () => void;
}

export function BookShelf<B extends ShelfBook>({
  books,
  covers,
  selectedId,
  onSelect,
  onOpen,
  onHold,
  canHold = () => true,
  end,
  caption,
  smallCaption = false,
  label,
  onCoversReady,
  size = 'pile',
  onSwipe,
  moreOpen = false,
  hint,
  coverLabel,
  focus,
  glow,
  light,
  tabs,
  sizes: printed,
}: {
  books: B[];
  covers: Record<string, string>;
  /** The books' printed sizes by id, where the books aren't the library's. */
  sizes?: Record<string, PrintedSize | undefined>;
  /** What sticks out of each book, by its id. */
  tabs?: Record<string, readonly BookTab[]>;
  /** A colour the middle book gives off, in place of its circle's `glow`. */
  light?: string | null;
  /** The book in the middle, when the screen chooses it (Reading now); otherwise the pile's middle. */
  selectedId?: string | null;
  /** A book has come to rest in the middle. */
  onSelect?: (id: string) => void;
  /** The middle book was tapped, with where its cover is in the window, for the book view to grow from. */
  onOpen?: (id: string, from: Rect | null) => void;
  /** A book was held: its Edit menu opens. */
  onHold?: (id: string) => void;
  /** Whether a book has a menu; one that isn't on your shelf has none. */
  canHold?: (id: string) => boolean;
  end?: ShelfEnd;
  /** Lines under the shelf about the book in the middle: its title first. */
  caption?: (book: B) => (string | null)[];
  /** A smaller title in the caption: Log's shelves under Reading now. */
  smallCaption?: boolean;
  /** What a screen reader calls a cover; its title unless given. */
  coverLabel?: (book: B) => string;
  /** What a screen reader calls the shelf. */
  label: string;
  /** 'reading': Reading now's wider covers and firmer tick; 'pile': the other shelves. */
  size?: 'reading' | 'pile';
  /**
   * Down on the middle cover logs reading, up opens View more. Also screen-reader actions. A log
   * comes with the middle cover's place in the window, for the Log reading page's cover to zoom
   * out of.
   */
  onSwipe?: (intent: 'log' | 'more', from: Rect | null) => void;
  /** Whether View more is open, so the swipe-up action reads View less. */
  moreOpen?: boolean;
  /** A line under the bar, as arrows for Log reading and View more until the first swipe. */
  hint?: React.ReactNode;
  /** Once, when the covers in view at the start have drawn: the launch waits for it. */
  onCoversReady?: () => void;
  /**
   * Written with how present the middle book's title is: 1 at rest, fading to 0 as the shelf
   * leaves the middle book, and back to 1 once the next has landed and been chosen. A screen
   * fades its own lines about the book with it, and the caption here follows it too.
   */
  focus?: SharedValue<number>;
  /** A circle's cloth that glows softly behind the middle cover, fading with `focus`. */
  glow?: BindingName | null;
}) {
  const styles = useStyles();
  const colors = useColors();
  const { width } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const coverSize = size === 'reading' ? 'shelf' : 'title';
  /** An ordinary book's, and the end slot's. */
  const box = coverSizes[coverSize];
  const STEP = box.width + GAP;
  const details = useLibrary(state => state.details);
  const hasEnd = end !== undefined;
  const measured = books.map(book =>
    coverBox(
      coverSize,
      covers[book.id],
      printed ? printed[book.id] : details[book.id]?.edition?.size,
    ),
  );
  // Kept while the sizes stay the same, so a redraw doesn't set every cover's pose up again.
  const sizesNow = measured.map(b => `${b.width}x${b.height}`).join(' ');
  const { boxes, widths, middles, tallest } = useMemo(() => {
    const all: Box[] = measured;
    const wide = [...all, ...(hasEnd ? [box] : [])].map(b => b.width);
    return {
      boxes: all,
      widths: wide,
      middles: shelfMiddles(wide, GAP),
      tallest: Math.max(box.height, ...all.map(b => b.height)),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sizesNow, hasEnd, box]);
  const strong = size === 'reading';
  // Reading now's middle cover is bigger; its neighbours stand back by half the extra width.
  const grow = strong ? focusLook.grow : 0;
  /** The extra height the bigger middle cover needs above: every book stands on its foot. */
  const above = spacing.xs + Math.ceil(tallest * grow);
  const count = books.length + (end ? 1 : 0);
  /** At the end of setup the books come in from both sides (1.2). */
  const out = useFlyIn();
  const fly: Fly = {
    out,
    far: (width / 2 + box.width) / STEP + 0.5,
    // The middle book of one shelf from the right, of the next from the left.
    from: books.length % 2 === 0 ? -1 : 1,
  };
  const chosenIndex = books.findIndex(b => b.id === selectedId);
  const firstIndex = chosenIndex >= 0 ? chosenIndex : startIndex(books.length);
  /** Which book is in the middle, part of the way between two as it turns. */
  const pos = useSharedValue(firstIndex);
  const centred = useSharedValue(firstIndex);
  const [middle, setMiddle] = useState(firstIndex);
  const pop = useSharedValue(1);
  const coverRefs = useRef<Record<string, ComponentRef<typeof View> | null>>(
    {},
  );
  const popIndex = useSharedValue(-1);
  /** 0 from the moment the middle changes until the new book has landed and been chosen. */
  const landed = useSharedValue(1);
  /** How many books come before the end slot, which has no title of its own. */
  const titled = useSharedValue(end ? books.length : Number.POSITIVE_INFINITY);
  useEffect(() => {
    titled.value = end ? books.length : Number.POSITIVE_INFINITY;
  }, [end, books.length, titled]);
  const present = useDerivedValue(() =>
    Math.min(landed.value, shelfFocus(pos.value, 1, titled.value)),
  );
  useAnimatedReaction(
    () => present.value,
    value => {
      if (focus) focus.value = value;
    },
  );
  const side = (width - (widths[0] ?? box.width)) / 2;

  // The covers in view at the start; once each has drawn, the shelf says so, once. The set is
  // taken when the shelf first has books, so a shelf drawn before the library loads never says
  // it is ready with nothing drawn.
  const firstInView = useRef<Set<string> | null>(null);
  if (firstInView.current === null && books.length > 0) {
    firstInView.current = new Set(
      books
        .filter((_, i) => Math.abs(i - firstIndex) <= SHELF_REACH)
        .map(b => b.id),
    );
  }
  const coversToldRef = useRef(false);
  const onCoversReadyRef = useRef(onCoversReady);
  onCoversReadyRef.current = onCoversReady;
  const coverDrawn = useCallback((id: string) => {
    const waiting = firstInView.current;
    if (!waiting || coversToldRef.current) return;
    waiting.delete(id);
    if (waiting.size === 0) {
      coversToldRef.current = true;
      onCoversReadyRef.current?.();
    }
  }, []);

  const booksRef = useRef<B[]>(books);
  booksRef.current = books;
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  const onCentre = useCallback(
    (index: number) => {
      if (strong) haptics.shelfStrong();
      else haptics.shelf();
      setMiddle(index);
    },
    [strong],
  );
  /** The new book's lines fade in, after it has been chosen and drawn. */
  const fadeIn = useCallback(() => {
    landed.value = withTiming(1, motionTiming('standard', 'out', reduceMotion));
  }, [landed, reduceMotion]);
  const settle = useCallback(
    (at: number) => {
      const index = centredIndex(at, 1, booksRef.current.length + 1);
      const book = booksRef.current[index];
      if (book) onSelectRef.current?.(book.id);
      fadeIn();
    },
    [fadeIn],
  );

  // A tick each time a cover passes the middle, however the shelf is moving.
  useAnimatedReaction(
    () => centredIndex(pos.value, 1, count),
    (index, previous) => {
      if (previous === null || index === previous) return;
      cancelAnimation(landed);
      landed.value = 0;
      centred.value = index;
      scheduleOnRN(onCentre, index);
    },
    [count],
  );

  /** Moves the shelf so cover `index` sits in the middle, from wherever it is now. */
  const glideTo = useCallback(
    (index: number) => {
      pos.value = withTiming(
        index,
        motionTiming('standard', 'inOut', reduceMotion),
        done => {
          if (done) scheduleOnRN(settle, index);
        },
      );
    },
    [pos, reduceMotion, settle],
  );

  const panStart = useSharedValue(0);
  const edges = useWaitForEdges();
  const pan = usePanGesture({
    requireToFail: edges,
    activeOffsetX: [-PAN_START, PAN_START],
    failOffsetY: [-PAN_FAIL_Y, PAN_FAIL_Y],
    onActivate: event => {
      'worklet';
      // Takes over from wherever the shelf is, mid-glide or not.
      cancelAnimation(pos);
      panStart.value = valueAt(middles, pos.value) + event.translationX;
    },
    onUpdate: event => {
      'worklet';
      pos.value = placeOf(middles, panStart.value - event.translationX);
    },
    onDeactivate: event => {
      'worklet';
      const to = settlePlace(middles, pos.value, -event.velocityX);
      pos.value = withSpring(
        to,
        { ...spring.glide, velocity: -event.velocityX / STEP },
        done => {
          if (done) scheduleOnRN(settle, to);
        },
      );
    },
  });

  // Down or up on the middle cover: log reading, or View more. The cover follows the thumb a
  // little and springs back. Sideways drags stay the shelf's.
  const lift = useSharedValue(0);
  const onSwipeRef = useRef(onSwipe);
  onSwipeRef.current = onSwipe;
  const swiped = useCallback(
    (intent: 'log' | 'more') => {
      const shown = books[centred.value];
      // The end slot is no book: nothing to log.
      if (intent === 'log' && !shown) return;
      haptics.swipe();
      if (intent === 'more') {
        onSwipeRef.current?.(intent, null);
        return;
      }
      measureInWindow(shown ? coverRefs.current[shown.id] : null).then(from =>
        onSwipeRef.current?.(intent, from),
      );
    },
    [books, centred],
  );
  const swipeEnabled = Boolean(onSwipe);
  const vertical = usePanGesture({
    enabled: swipeEnabled,
    activeOffsetY: [-SWIPE_START, SWIPE_START],
    failOffsetX: [-PAN_START, PAN_START],
    onUpdate: event => {
      'worklet';
      lift.value = event.translationY * SWIPE_FOLLOW;
    },
    onDeactivate: event => {
      'worklet';
      lift.value = withSpring(0, spring.glide);
      const intent = swipeIntent(
        event.translationX,
        event.translationY,
        event.velocityY,
      );
      if (intent) scheduleOnRN(swiped, intent);
    },
  });
  const gesture = useCompetingGestures(pan, vertical);
  const liftStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: lift.value }],
  }));

  // A book chosen elsewhere that is on this shelf comes to the middle.
  useEffect(() => {
    const index = books.findIndex(b => b.id === selectedId);
    if (index < 0 || index === centred.value) return;
    centred.value = index;
    setMiddle(index);
    pos.value = withTiming(
      index,
      motionTiming('standard', 'inOut', reduceMotion),
      done => {
        if (done) scheduleOnRN(fadeIn);
      },
    );
  }, [books, selectedId, centred, pos, reduceMotion, fadeIn]);

  // A pile that shrinks past its middle book keeps a book in the middle.
  useEffect(() => {
    if (middle < count) return;
    const index = Math.max(0, count - 1);
    centred.value = index;
    setMiddle(index);
  }, [count, middle, centred]);

  function bringToMiddle(index: number) {
    glideTo(index);
    if (!reduceMotion) {
      popIndex.value = index;
      pop.value = withSequence(
        withDelay(
          POP_AFTER_MS,
          withTiming(POP_SCALE, { duration: POP_GROW_MS, easing: ease.out }),
        ),
        withSpring(1, spring.glide),
      );
    }
    const book = books[index];
    if (book) onSelect?.(book.id);
  }

  function tap(index: number) {
    const book = books[index];
    if (!book) return;
    if (index === centred.value) {
      if (!onOpen) return;
      measureInWindow(coverRefs.current[book.id]).then(from =>
        onOpen(book.id, from),
      );
    } else bringToMiddle(index);
  }

  const rowStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: -valueAt(middles, pos.value) }],
  }));

  const captionStyle = useAnimatedStyle(() => ({
    opacity: present.value * (1 - out.value),
    transform: [{ translateY: (1 - present.value) * 4 }],
  }));

  const shown = books[Math.min(middle, books.length - 1)];
  const lines = caption && shown ? caption(shown) : [];
  const middleBox = boxes[middle] ?? box;
  const glowing = {
    width: middleBox.width * (1 + grow),
    height: middleBox.height * (1 + grow),
  };

  return (
    <View style={styles.band}>
      {/* The middle cover always sits in the shelf's middle, so its glow can stay put. */}
      <View
        pointerEvents="none"
        style={[
          styles.glowBox,
          { top: above + tallest - glowing.height, height: glowing.height },
        ]}
      >
        <CoverGlow
          binding={glow ?? null}
          color={light ?? undefined}
          reach={light ? LIGHT_REACH : undefined}
          {...glowing}
          strength={focus}
        />
      </View>
      <GestureDetector gesture={gesture}>
        <Animated.View
          style={[
            styles.shelf,
            { paddingHorizontal: side },
            {
              paddingTop: above,
              paddingBottom: shelfFoot[size],
              // The covers, and the bar under the middle one.
              minHeight:
                above + tallest + shelfMark[size] + MARK + shelfFoot[size],
            },
            rowStyle,
          ]}
          accessibilityRole="tablist"
          accessibilityLabel={label}
        >
          {books.map((book, index) => {
            const isMiddle = index === middle;
            const own = boxes[index] ?? box;
            return (
              <Slot
                key={book.id}
                index={index}
                step={STEP}
                width={own.width}
                widths={widths}
                pos={pos}
                pop={pop}
                popIndex={popIndex}
                flat={reduceMotion}
                focus={grow}
                fly={fly}
              >
                <Pressable
                  accessibilityRole="tab"
                  accessibilityLabel={
                    coverLabel ? coverLabel(book) : book.title
                  }
                  accessibilityState={{ selected: isMiddle }}
                  accessibilityHint={
                    isMiddle && onOpen ? 'Opens the book' : undefined
                  }
                  onPress={() => tap(index)}
                  onLongPress={
                    onHold && canHold(book.id)
                      ? () => {
                          haptics.open();
                          onHold(book.id);
                        }
                      : undefined
                  }
                  delayLongPress={HOLD_MS}
                  accessibilityActions={[
                    ...(onHold && canHold(book.id)
                      ? [{ name: 'longpress', label: 'Actions' }]
                      : []),
                    ...(isMiddle && onSwipe
                      ? [
                          { name: 'log', label: 'Log reading' },
                          {
                            name: 'more',
                            label: moreOpen ? 'Show less' : 'Show more',
                          },
                        ]
                      : []),
                  ]}
                  onAccessibilityAction={event => {
                    const action = event.nativeEvent.actionName;
                    if (action === 'longpress') onHold?.(book.id);
                    else if (action === 'log' || action === 'more')
                      swiped(action);
                  }}
                  style={[styles.book, { gap: shelfMark[size] }]}
                >
                  <View
                    ref={view => {
                      coverRefs.current[book.id] = view;
                      setShelfSlot(label, book.id, view);
                    }}
                    collapsable={false}
                  >
                    <Animated.View
                      style={isMiddle && swipeEnabled && liftStyle}
                    >
                      {tabs?.[book.id]?.length ? (
                        <CoverTabs tabs={tabs[book.id]} {...own} />
                      ) : null}
                      <BookCover
                        binding={book.binding ?? bindingForTitle(book.title)}
                        size={coverSize}
                        box={own}
                        title={book.title}
                        image={covers[book.id]}
                        onLoad={() => coverDrawn(book.id)}
                      />
                    </Animated.View>
                  </View>
                  <View style={[styles.mark, isMiddle && styles.markOn]} />
                </Pressable>
              </Slot>
            );
          })}
          {end && (
            <Slot
              index={books.length}
              step={STEP}
              width={box.width}
              widths={widths}
              pos={pos}
              pop={pop}
              popIndex={popIndex}
              flat={reduceMotion}
              focus={grow}
              fly={fly}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={end.label}
                onPress={end.onPress}
                style={[styles.book, { gap: shelfMark[size] }]}
              >
                <View style={[styles.endCover, box]}>
                  {end.kind === 'add' ? (
                    <PlusIcon color={colors.buckram} size={sizes.rowIcon} />
                  ) : (
                    <>
                      <ChevronRightIcon
                        color={colors.buckram}
                        size={sizes.rowIcon}
                      />
                      {end.count !== undefined ? (
                        <Text style={styles.endText}>{end.count}</Text>
                      ) : null}
                    </>
                  )}
                </View>
                <View style={styles.mark} />
              </Pressable>
            </Slot>
          )}
        </Animated.View>
      </GestureDetector>
      {typeof hint === 'string' ? (
        <Text style={styles.hint}>{hint}</Text>
      ) : (
        hint ?? null
      )}
      {lines.length > 0 && (
        <Animated.View style={[styles.caption, captionStyle]}>
          <Marquee
            style={
              smallCaption ? styles.captionTitleSmall : styles.captionTitle
            }
          >
            {lines[0] ?? ''}
          </Marquee>
          {lines.slice(1).some(Boolean) && (
            <Text style={styles.captionLine} numberOfLines={1}>
              {lines
                .slice(1)
                .filter((line): line is string => !!line)
                .join(' · ')}
            </Text>
          )}
        </Animated.View>
      )}
    </View>
  );
}

interface Fly {
  out: SharedValue<number>;
  far: number;
  from: 1 | -1;
}

/** One place on the shelf, posed on the curve by how far it is from the middle. */
function Slot({
  index,
  pos,
  pop,
  popIndex,
  flat,
  focus,
  fly,
  step,
  width,
  widths,
  children,
}: {
  index: number;
  /** From one ordinary book to the next, in points. */
  step: number;
  width: number;
  /** How wide every place on the shelf is. */
  widths: readonly number[];
  pos: SharedValue<number>;
  pop: SharedValue<number>;
  popIndex: SharedValue<number>;
  flat: boolean;
  /** Reading now: how much the middle cover grows, and its neighbours stand back for it. */
  focus: number;
  fly: Fly;
  children: React.ReactNode;
}) {
  const styles = useStyles();
  const { out, far, from } = fly;
  const pose = useAnimatedStyle(() => {
    const offset = index - pos.value;
    const makesRoom: ShelfFocus | undefined =
      focus > 0
        ? {
            grow: focus,
            spread: (valueAt(widths, pos.value) * focus) / 2 + focusLook.air,
          }
        : undefined;
    const at = flyingOffset(offset, out.value, far, from);
    const p = coverPose(at, shelfCurve, flat, makesRoom);
    const grow = popIndex.value === index ? pop.value : 1;
    return {
      transform: [
        { translateX: p.translateX + (at - offset) * step },
        // Turned toward the middle on the way in, facing the reader as they land.
        ...(out.value > 0
          ? [
              { perspective: 900 },
              { rotateY: `${Math.sign(at) * out.value * 70}deg` },
            ]
          : []),
        { translateY: p.translateY },
        { rotate: `${p.rotateDeg}deg` },
        { scale: p.scale * grow },
      ],
    };
  });
  return (
    <Animated.View style={[styles.slot, { width }, pose]}>
      {children}
    </Animated.View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  // Nothing clips here, so the covers' shadows and the glow spread freely.
  band: { gap: spacing.xs },
  glowBox: { position: 'absolute', left: 0, right: 0 },
  shelf: {
    flexDirection: 'row',
    alignSelf: 'flex-start',
    alignItems: 'flex-end',
    gap: GAP,
  },
  // It leans and grows from its foot, so every book stands on the same line.
  slot: { transformOrigin: '50% 100%' },
  book: { alignItems: 'center' },
  mark: { width: 40, height: MARK, borderRadius: 1 },
  markOn: { backgroundColor: colors.gilt },
  endCover: {
    borderRadius: radius.sm,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.rule,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xs,
    gap: 2,
  },
  endText: { ...type.footnote, ...tabular, color: colors.buckram },
  hint: { ...type.caption, color: colors.faded, textAlign: 'center' },
  caption: {
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: spacing.lg,
  },
  /** Big enough to read, on one line: a long title scrolls. */
  captionTitle: { ...type.title3, color: colors.ink },
  captionTitleSmall: { ...type.bookTitleSmall, color: colors.ink },
  captionLine: { ...type.footnote, color: colors.faded },
}));
