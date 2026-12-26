// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * One page of your copy, out of the book to be made or edited (1.2, F24; the user's designs, 2026-12-25
 * to 27), one step at a time (`domain/pageSteps`): write, draw, stickers, the page whole, and where it
 * goes. The words are in the phone's own text field, laid where the page in the book has them. While
 * stickers are picked the page waits small in the corner, and it lands in its open book at the end.
 * Everything is told as it is changed, so Back never loses work.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BackHandler,
  Image as Photo,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { Canvas, Image } from '@shopify/react-native-skia';
import {
  KeyboardAvoidingView,
  KeyboardStickyView,
} from 'react-native-keyboard-controller';
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { LEAF } from '../../domain/book3d';
import { photoPlace } from '../../domain/bookPages';
import type { OwnPage, TextMark } from '../../domain/bookPages';
import type { Stroke } from '../../domain/drawing';
import { PAGE_LANDS_MS, PAGE_TUCKS_MS } from '../../domain/motionValues';
import { firstPlace, placeName, printedOn } from '../../domain/pagePlace';
import {
  PAGE_STEPS,
  STEP_TITLES,
  backFrom,
  firstStep,
  nextStep,
} from '../../domain/pageSteps';
import type { PageStep } from '../../domain/pageSteps';
import type { Stationery } from '../../domain/stationery';
import type { Stuck, StuckNote } from '../../domain/stuck';
import { EdgeBack } from '../../ui/EdgeSwipe';
import type { BookParts } from '../../ui/bookMesh';
import { Button } from '../../ui/Button';
import {
  FOOT,
  OWN,
  OWN_LINE,
  PAGE_SCALE,
  ownWordSize,
  paintPaper,
} from '../../ui/bookPages';
import { sizeOf } from '../../ui/bookPhoto';
import { haptics } from '../../ui/haptics';
import { CheckIcon, PlusIcon } from '../../ui/icons';
import { ease } from '../../ui/motion';
import { PageField } from '../../ui/PageField';
import type { FieldState, PageFieldHandle } from '../../ui/PageField';
import {
  bookPaper,
  coverShadow,
  pageFonts,
  makeStyles,
  radius,
  sizes,
  spacing,
  useColors,
} from '../../ui/theme';
import { BookWithPage, openPose, pageInBook } from './BookWithPage';
import { DrawHere, Drawing } from './DrawOnPage';
import { DrawTools } from './DrawTools';
import { MakingBar } from './MakingBar';
import { NoteEditor, noteWide } from './NoteEditor';
import { PlaceStep } from './PlaceStep';
import { RoundButton } from './RoundButton';
import { StationeryStore } from './StationeryStore';
import type { StoreHandle } from './StationeryStore';
import { StuckOnPage } from './StuckOnPage';
import { useStrokes } from './useStrokes';

/** How much of the screen's width the page takes: the rest is for what sticks out of it. */
const WIDE = 264 / 360;
/**
 * The smallest letters to edit, in the page's own points. A whole printed page is smaller in the
 * book; here it is large enough to read, and scrolls.
 */
const SMALLEST = 9;
/** The page number's size, as the book paints it. */
const NUMBER_SIZE = 13;

/** The height kept for the bar over the page, and the tools and buttons under it. */
const ROUND_IT = 290;
/** The dots under the bar, one for each step. */
const DOTS = { room: 20, size: 6 };
/** The page while stickers are picked: how wide it is in the corner, and how it leans. */
const CORNER = { width: 72, lean: -6 };

const timed = (ms: number, still: boolean) => ({
  duration: still ? 0 : ms,
  easing: ease.inOut,
  reduceMotion: ReduceMotion.Never,
});

const ACTIONS = [
  { id: 'quote', title: 'Keep quote' },
  { id: 'word', title: 'Keep word' },
] as const;

export function PageEditor({
  page,
  totalPages,
  readAt,
  parts,
  startAt,
  note,
  arriving = null,
  hint = false,
  onStuck,
  onAdd,
  onDraw,
  onChange,
  onAction,
  onPlace,
  onPutIn,
  onDone,
}: {
  page: OwnPage;
  /** 0 when it isn't known. */
  totalPages: number;
  /** The page the reader is on, for a page that has no number yet. */
  readAt: number;
  /** The book it goes in. */
  parts: BookParts;
  /** The step it opens at; the first when left out. */
  startAt?: PageStep;
  /** Said under the page: what was kept, or what went wrong. */
  note: string | null;
  /** The thing just added to it, which flies in. */
  arriving?: string | null;
  /** Says once that what was added can be moved. */
  hint?: boolean;
  /**
   * The notes, tabs and strips on it, when one is moved, written on or taken off. `typing` while a
   * note is still open, so its letters can be saved together.
   */
  onStuck: (stuck: Stuck[], typing?: boolean) => void;
  /** Something was picked to stick on it. */
  onAdd: (item: Stationery) => void;
  /** What is drawn on it, after each stroke. */
  onDraw: (drawing: Stroke[]) => void;
  onChange: (text: string, marks: TextMark[]) => void;
  onAction: (id: (typeof ACTIONS)[number]['id'], words: string) => void;
  /** Where it goes, each time that changes (`domain/pagePlace`). */
  onPlace: (page: number) => void;
  /** Puts a draft in the book; left out for a page that is in it. */
  onPutIn?: () => void;
  onDone: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const field = useRef<PageFieldHandle>(null);
  const [state, setState] = useState<FieldState | null>(null);
  // As wide as the design has it, or as a short phone leaves room for: it is as large in every step.
  const scale = Math.min(
    (width * WIDE) / LEAF.width,
    (height - insets.top - insets.bottom - ROUND_IT) / LEAF.height,
  );
  const wide = LEAF.width * scale;
  const tall = LEAF.height * scale;
  const paper = useMemo(
    () => paintPaper(`own ${page.id}`, page.bookId, PAGE_SCALE),
    [page.id, page.bookId],
  );
  // The letters keep the size they had when the page was opened, so nothing jumps while typing.
  const [letters] = useState(() =>
    page.kind === 'photo' ? 0 : Math.max(SMALLEST, ownWordSize(page)),
  );
  const place = useMemo(() => {
    const size = sizeOf(page.photo);
    return size && photoPlace(size.width, size.height);
  }, [page.photo]);

  const photo = page.kind === 'photo';
  const [step, setStep] = useState<PageStep>(startAt ?? firstStep(photo));
  const still = useReducedMotion();
  const things = page.stuck.length > 0;

  /** In Stickers the page is in the corner, or up again for what was just added to be placed. */
  const [up, setUp] = useState(false);
  const tucked = step === 'add' && !up;
  /** The packages, until they have left the screen. */
  const [storing, setStoring] = useState(false);
  const store = useRef<StoreHandle>(null);
  const [packageNow, setPackageNow] = useState(0);
  /** The open book, until it has left, and the room it was given at first and has now. */
  const [placing, setPlacing] = useState(step === 'place');
  const [room, setRoom] = useState<{ width: number; height: number }>();
  const [roomNow, setRoomNow] = useState(0);
  const [landed, setLanded] = useState(false);
  const [typing, setTyping] = useState(false);

  function go(to: PageStep) {
    field.current?.blur();
    // Coming back to it, what is on the page can be moved at once.
    const stays = step === 'whole' && things;
    setUp(stays);
    if (to === 'add' && !stays) setStoring(true);
    if (to === 'place') setPlacing(true);
    setStep(to);
  }
  function tuckAway() {
    setStoring(true);
    setUp(false);
  }
  function back() {
    if (typing) return setTyping(false);
    if (tucked && store.current?.back()) return;
    if (step === 'add' && up) return tuckAway();
    const to = backFrom(step, photo);
    if (to) go(to);
    else onDone();
  }

  // Where the page is: 0 in its place, 1 in the corner or in the book.
  const pageTop = insets.top + sizes.minTap + DOTS.room + spacing.lg;
  const belowBar = pageTop - spacing.lg;
  const tuck = useSharedValue(0);
  const into = useSharedValue(0);
  const gone = useSharedValue(0);
  useEffect(() => {
    tuck.value = withTiming(
      tucked ? 1 : 0,
      timed(PAGE_TUCKS_MS, still),
      done => {
        if (done && !tucked) scheduleOnRN(setStoring, false);
      },
    );
  }, [tucked, still, tuck]);
  const lands = step === 'place' && room !== undefined;
  useEffect(() => {
    if (!lands) {
      setLanded(false);
      gone.value = 0;
    }
    into.value = withTiming(
      lands ? 1 : 0,
      timed(PAGE_LANDS_MS, still),
      done => {
        if (!done) return;
        if (!lands) return scheduleOnRN(setPlacing, step === 'place');
        scheduleOnRN(setLanded, true);
        // The book's own page is under it by then.
        gone.value = withDelay(
          120,
          withTiming(1, { duration: 0, reduceMotion: ReduceMotion.Never }),
          ReduceMotion.Never,
        );
      },
    );
  }, [lands, step, still, into, gone]);

  const corner = {
    x: spacing.md + CORNER.width / 2 - width / 2,
    y:
      height -
      insets.bottom -
      spacing.md -
      sizes.button +
      (CORNER.width / wide) * (tall / 2) -
      (pageTop + tall / 2),
    scale: CORNER.width / wide,
  };
  const inBook = useMemo(() => {
    if (!room) return { x: 0, y: 0, scale: 1 };
    const at = pageInBook(parts.model, openPose(room.width, room.height));
    return {
      x: at.x - width / 2,
      y: belowBar + at.y - (pageTop + tall / 2),
      scale: at.scale / scale,
    };
  }, [room, parts, width, belowBar, pageTop, tall, scale]);
  const pageStyle = useAnimatedStyle(() => {
    const [t, b] = [tuck.value, into.value];
    return {
      opacity: gone.value > 0 ? 0 : 1,
      transform: [
        { translateX: t * corner.x + b * inBook.x },
        { translateY: t * corner.y + b * inBook.y },
        { rotate: `${t * CORNER.lean}deg` },
        { scale: 1 + t * (corner.scale - 1) + b * (inBook.scale - 1) },
      ],
    };
  });
  // The packages come from the right, the book from the left and what is under it from below.
  const storeStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: (1 - tuck.value) * width }],
  }));
  const bookStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: (into.value - 1) * width }],
  }));
  const listStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - into.value) * height * 0.6 }],
  }));
  const footStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: tuck.value * 160 }],
  }));

  // A page with nothing on it opens ready to write on.
  const [empty] = useState(
    step === 'write' && page.text === '' && page.drawing.length === 0,
  );
  useEffect(() => {
    if (empty) field.current?.focus();
  }, [empty]);

  const drawing = useStrokes(page.drawing, onDraw);

  /** The sticky note that fills the screen, and where the page is, for it to grow from. */
  const [writing, setWriting] = useState<string | null>(null);
  const open = page.stuck.find(
    (s): s is StuckNote => s.id === writing && 'x' in s,
  );
  const withNote = (next: StuckNote) =>
    page.stuck.map(s => (s.id === next.id ? next : s));
  const last = useRef<StuckNote | null>(null);

  const backNow = useRef(back);
  backNow.current = back;
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      backNow.current();
      return true;
    });
    return () => sub.remove();
  }, []);

  const name = page.draft ? 'Your page' : placeName(page.page);
  const number = printedOn(page);
  const said = drawing.full
    ? 'This page is full. Rub something out first.'
    : note;
  const undoes =
    step === 'draw'
      ? drawing
      : step === 'write'
      ? {
          undo: () => field.current?.undo(),
          redo: () => field.current?.redo(),
          canUndo: state?.canUndo ?? false,
          canRedo: state?.canRedo ?? false,
        }
      : null;

  return (
    <View style={[StyleSheet.absoluteFill, styles.over]}>
      <EdgeBack
        onBack={back}
        after={step === firstStep(photo) ? undefined : 'return'}
        style={[
          StyleSheet.absoluteFill,
          styles.all,
          { paddingTop: insets.top, paddingBottom: insets.bottom + spacing.md },
        ]}
        accessibilityViewIsModal
        accessibilityElementsHidden={open !== undefined}
        importantForAccessibility={open ? 'no-hide-descendants' : 'auto'}
        onAccessibilityEscape={back}
        testID="page-editor"
      >
        {storing || tucked ? (
          <Animated.View
            style={[StyleSheet.absoluteFill, storeStyle]}
            pointerEvents={tucked ? 'auto' : 'none'}
            accessibilityElementsHidden={!tucked}
            importantForAccessibility={tucked ? 'auto' : 'no-hide-descendants'}
          >
            <StationeryStore
              ref={store}
              first={packageNow}
              top={belowBar}
              beside={CORNER.width + spacing.md}
              onPick={item => {
                setPackageNow(item.kind === 'strip' ? 1 : 0);
                setUp(true);
                onAdd(item);
              }}
            />
          </Animated.View>
        ) : null}
        <MakingBar
          title={STEP_TITLES[step]}
          onBack={back}
          undoes={undoes}
          word={
            tucked
              ? {
                  title: things ? 'Done' : 'Skip',
                  onPress: () => go(nextStep(step)),
                }
              : null
          }
        />
        <View
          style={styles.dots}
          accessible
          accessibilityLabel={`Step ${PAGE_STEPS.indexOf(step) + 1} of ${
            PAGE_STEPS.length
          }`}
        >
          {PAGE_STEPS.map(one => (
            <View
              key={one}
              style={[styles.dot, one === step && styles.dotOn]}
            />
          ))}
        </View>
        {/* The page's room: it leaves it for the corner and for the book. */}
        <View style={{ height: tall + spacing.lg }} pointerEvents="none" />
        <Animated.View
          style={[
            styles.page,
            {
              top: pageTop,
              left: (width - wide) / 2,
              width: wide,
              height: tall,
            },
            tucked && styles.lifted,
            pageStyle,
          ]}
          pointerEvents={step === 'place' ? 'none' : 'auto'}
          accessibilityElementsHidden={step === 'place'}
          importantForAccessibility={
            step === 'place' ? 'no-hide-descendants' : 'auto'
          }
          testID="page-being-made"
        >
          <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
            <Image image={paper} x={0} y={0} width={wide} height={tall} />
          </Canvas>
          {photo ? (
            page.photo && place ? (
              <Photo
                accessible
                accessibilityLabel="Your photo of a page"
                source={{ uri: page.photo }}
                fadeDuration={0}
                style={[
                  styles.field,
                  {
                    left: place.x * scale,
                    top: place.y * scale,
                    width: place.width * scale,
                    height: place.height * scale,
                  },
                ]}
              />
            ) : null
          ) : (
            <View
              style={[
                styles.field,
                {
                  left: OWN.margin * scale,
                  top: OWN.top * scale,
                  width: wide - OWN.margin * scale * 2,
                  height: tall - (OWN.top + FOOT) * scale,
                },
              ]}
              pointerEvents={step === 'write' ? 'auto' : 'none'}
            >
              <PageField
                key={page.id}
                ref={field}
                style={StyleSheet.absoluteFill}
                text={page.text}
                marks={page.marks}
                label={name}
                hand={page.kind === 'written' ? 'written' : 'printed'}
                size={letters * scale}
                lineHeight={letters * OWN_LINE * scale}
                actions={ACTIONS}
                onChange={onChange}
                onState={setState}
                onAction={(id, words) =>
                  onAction(id as (typeof ACTIONS)[number]['id'], words)
                }
              />
            </View>
          )}
          {photo || number === null ? null : (
            <Text
              style={[
                styles.number,
                { bottom: 12 * scale, fontSize: NUMBER_SIZE * scale },
              ]}
              allowFontScaling={false}
            >
              {number}
            </Text>
          )}
          <Drawing
            strokes={page.drawing}
            tool={drawing.ink}
            live={drawing.live}
            scale={scale}
          />
          <StuckOnPage
            stuck={page.stuck}
            scale={scale}
            fixed={step !== 'add' || tucked}
            arriving={arriving}
            onChange={onStuck}
            onWrite={one => {
              last.current = null;
              setWriting(one.id);
            }}
          />
          {step === 'draw' ? (
            <DrawHere
              label={name}
              live={drawing.live}
              scale={scale}
              erasing={drawing.ink === null}
              onDrawn={drawing.drawn}
            />
          ) : null}
          {hint && step === 'add' && !tucked ? (
            <View style={styles.hint} pointerEvents="none">
              <Text
                style={styles.hintText}
                maxFontSizeMultiplier={1.3}
                numberOfLines={1}
                accessibilityLiveRegion="polite"
              >
                Drag it where you like
              </Text>
            </View>
          ) : null}
          {tucked ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Your page"
              accessibilityHint="Brings it back, to move what is on it"
              style={StyleSheet.absoluteFill}
              onPress={() => {
                haptics.open();
                setUp(true);
              }}
            />
          ) : null}
        </Animated.View>

        <View style={styles.middle} pointerEvents="box-none">
          {step === 'draw' ? (
            <DrawTools held={drawing.held} onHold={drawing.setHeld} />
          ) : null}
          {said && !tucked ? (
            <Text style={styles.note} accessibilityLiveRegion="polite">
              {said}
            </Text>
          ) : null}
        </View>

        {step === 'write' ? (
          // Up with the keyboard, which has no way of its own to be put away on an iPhone, and well
          // clear of it.
          <KeyboardStickyView
            offset={{ closed: 0, opened: insets.bottom - spacing.sm }}
            style={[styles.foot, styles.atEnd]}
          >
            <RoundButton
              sign="tick"
              label="Done writing"
              onPress={() => go(nextStep(step))}
            />
          </KeyboardStickyView>
        ) : step === 'draw' ? (
          <View style={[styles.foot, styles.centred]}>
            {page.drawing.length > 0 ? (
              <RoundButton
                sign="tick"
                label="Done drawing"
                onPress={() => go(nextStep(step))}
              />
            ) : (
              <View style={styles.wide}>
                <Button
                  title="Skip"
                  variant="plain"
                  onPress={() => go(nextStep(step))}
                />
              </View>
            )}
          </View>
        ) : step === 'add' && up ? (
          <Animated.View style={[styles.foot, footStyle]}>
            <View style={styles.wide}>
              <Button
                title="Add more"
                variant="plain"
                icon={<PlusIcon color={colors.buckram} size={20} />}
                onPress={tuckAway}
              />
            </View>
            <View style={styles.wide}>
              <Button title="Done" onPress={() => go(nextStep(step))} />
            </View>
          </Animated.View>
        ) : step === 'whole' ? (
          <Animated.View style={[styles.foot, footStyle]}>
            <View style={styles.wide}>
              <Button title="Next" onPress={() => go(nextStep(step))} />
            </View>
          </Animated.View>
        ) : null}

        {placing ? (
          <KeyboardAvoidingView
            behavior="padding"
            style={[styles.placing, { top: belowBar }]}
            pointerEvents={step === 'place' ? 'auto' : 'none'}
          >
            <View
              style={styles.book}
              onLayout={({ nativeEvent: { layout } }) => {
                setRoom(was => was ?? layout);
                setRoomNow(layout.height);
              }}
            >
              {room ? (
                <Animated.View style={[styles.bookIn, bookStyle]}>
                  {/* It is drawn once, and only made smaller to make room for the keyboard. */}
                  <View
                    style={{
                      transform: [
                        { translateY: (roomNow - room.height) / 2 },
                        { scale: roomNow / room.height },
                      ],
                    }}
                  >
                    <BookWithPage
                      page={landed ? page : null}
                      seed={page.bookId}
                      parts={parts}
                      width={room.width}
                      height={room.height}
                    />
                  </View>
                </Animated.View>
              ) : null}
            </View>
            <Animated.View
              style={[
                styles.list,
                !typing && { paddingBottom: insets.bottom },
                listStyle,
              ]}
            >
              <PlaceStep
                page={page.page}
                startAt={firstPlace(readAt, totalPages) || 1}
                totalPages={totalPages}
                typing={typing}
                onTyping={setTyping}
                onPlace={onPlace}
              />
              {note ? (
                <Text style={styles.note} accessibilityLiveRegion="polite">
                  {note}
                </Text>
              ) : null}
              {typing ? null : (
                <Button
                  title={onPutIn ? 'Put in the book' : 'Done'}
                  icon={
                    onPutIn ? (
                      <CheckIcon color={colors.onAccent} size={20} />
                    ) : undefined
                  }
                  onPress={onPutIn ?? onDone}
                />
              )}
            </Animated.View>
          </KeyboardAvoidingView>
        ) : null}
      </EdgeBack>
      {open ? (
        <NoteEditor
          key={open.id}
          note={open}
          from={{
            x: (width - wide) / 2 + open.x * scale,
            y: pageTop + open.y * scale,
            width: noteWide(scale),
          }}
          onChange={next => {
            last.current = next;
            onStuck(withNote(next), true);
          }}
          onDone={() => {
            // Its last letters may still be waiting to be saved.
            if (last.current) onStuck(withNote(last.current));
            setWriting(null);
          }}
        />
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  over: { zIndex: 2 },
  all: { backgroundColor: colors.paper },
  dots: {
    height: DOTS.room,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: spacing.sm,
  },
  dot: {
    width: DOTS.size,
    height: DOTS.size,
    borderRadius: DOTS.size / 2,
    backgroundColor: colors.rule,
  },
  dotOn: { backgroundColor: colors.buckram },
  // Over what follows, so a thing at the page's foot isn't under the buttons.
  page: { position: 'absolute', zIndex: 1 },
  lifted: { ...coverShadow, backgroundColor: bookPaper.page },
  field: { position: 'absolute' },
  hint: {
    position: 'absolute',
    top: -spacing.md,
    alignSelf: 'center',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.capsule,
    backgroundColor: colors.ink,
  },
  hintText: { ...type.subhead, color: colors.paper },
  middle: { flex: 1, paddingTop: spacing.md, paddingBottom: spacing.sm },
  note: {
    ...type.subhead,
    color: colors.faded,
    textAlign: 'center',
    marginTop: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  foot: {
    minHeight: sizes.iconButton,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.row,
    paddingHorizontal: spacing.md,
  },
  // Over the page, which goes on behind the keyboard.
  atEnd: { justifyContent: 'flex-end', zIndex: 2 },
  centred: { justifyContent: 'center' },
  wide: { flex: 1 },
  placing: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  book: { flex: 1 },
  // Laid out by its own size, so the room can shrink under it.
  bookIn: { position: 'absolute', left: 0, top: 0 },
  list: {
    paddingHorizontal: spacing.md,
    gap: spacing.lg,
    marginBottom: spacing.md,
  },
  number: {
    position: 'absolute',
    left: 0,
    right: 0,
    textAlign: 'center',
    fontFamily: pageFonts.printed.family,
    color: bookPaper.smallInk,
  },
}));
