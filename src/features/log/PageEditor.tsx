// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * One page of your copy, out of the book to be edited (1.2, F27; the user's design, 2026-12-25). The
 * words are in the phone's own text field, laid where the page in the book has them. Everything is
 * told as it is changed, so Back never loses work.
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
import { KeyboardStickyView } from 'react-native-keyboard-controller';
import { useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LEAF } from '../../domain/book3d';
import { photoPlace } from '../../domain/bookPages';
import type { OwnPage, TextMark } from '../../domain/bookPages';
import { rubbedOut, withStroke } from '../../domain/drawing';
import type { Stroke } from '../../domain/drawing';
import type { Stuck } from '../../domain/stuck';
import { EdgeBack } from '../../ui/EdgeSwipe';
import { BackButton } from '../../ui/BackButton';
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
import { CheckIcon, NoteIcon, RedoIcon, UndoIcon } from '../../ui/icons';
import { PageField } from '../../ui/PageField';
import type { FieldState, PageFieldHandle } from '../../ui/PageField';
import { SegmentedControl } from '../../ui/SegmentedControl';
import {
  bookPaper,
  pageFonts,
  makeStyles,
  sizes,
  spacing,
  useColors,
} from '../../ui/theme';
import { DrawHere, Drawing } from './DrawOnPage';
import { DrawTools, FIRST_HELD, inkOf } from './DrawTools';
import { StuckOnPage } from './StuckOnPage';

/** How much of the screen's width the page takes: the rest is for what sticks out of it. */
const WIDE = 264 / 360;
/**
 * The smallest letters to edit, in the page's own points. A whole printed page is smaller in the
 * book; here it is large enough to read, and scrolls.
 */
const SMALLEST = 9;
/** The page number's size, as the book paints it. */
const NUMBER_SIZE = 13;

/** How many changes to a drawing can be undone. */
const UNDOS = 50;

const ACTIONS = [
  { id: 'quote', title: 'Keep quote' },
  { id: 'word', title: 'Keep word' },
] as const;

export function PageEditor({
  page,
  note,
  onStuck,
  onAdd,
  onDraw,
  onChange,
  onAction,
  onPutIn,
  onDone,
}: {
  page: OwnPage;
  /** Said under the page: what was kept, or what went wrong. */
  note: string | null;
  /** The notes, tabs and strips on it, when one is moved or taken off. */
  onStuck: (stuck: Stuck[]) => void;
  /** Opens the things to stick on it. */
  onAdd: () => void;
  /** What is drawn on it, after each stroke. */
  onDraw: (drawing: Stroke[]) => void;
  onChange: (text: string, marks: TextMark[]) => void;
  onAction: (id: (typeof ACTIONS)[number]['id'], words: string) => void;
  /** Puts a draft in the book; left out for a page that is in it. */
  onPutIn?: () => void;
  onDone: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const field = useRef<PageFieldHandle>(null);
  const [state, setState] = useState<FieldState | null>(null);
  const scale = (width * WIDE) / LEAF.width;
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

  // A page with nothing on it opens ready to write on.
  const [empty] = useState(page.kind !== 'photo' && page.text === '');
  useEffect(() => {
    if (empty) field.current?.focus();
  }, [empty]);

  const [drawing, setDrawing] = useState(false);
  const [held, setHeld] = useState(FIRST_HELD);
  const [full, setFull] = useState(false);
  const ink = useMemo(() => inkOf(held), [held]);
  const live = useSharedValue<number[]>([]);
  /** The drawing as it was before each change, and those undone. */
  const [before, setBefore] = useState<Stroke[][]>([]);
  const [undone, setUndone] = useState<Stroke[][]>([]);
  // The eraser can answer several times before the page is drawn again.
  const strokes = useRef(page.drawing);
  strokes.current = page.drawing;
  function draw(next: Stroke[]) {
    strokes.current = next;
    onDraw(next);
  }
  function drawn(points: number[]) {
    const now = strokes.current;
    const next = ink ? withStroke(now, ink, points) : rubbedOut(now, points);
    setFull(next === null);
    if (!next) {
      live.value = [];
      return;
    }
    if (next.length === now.length) return;
    setBefore(all => [...all, now].slice(-UNDOS));
    setUndone([]);
    draw(next);
  }
  function step(back: boolean) {
    const [from, to] = back ? [setBefore, setUndone] : [setUndone, setBefore];
    const next = (back ? before : undone).at(-1);
    if (!next) return;
    const now = strokes.current;
    from(all => all.slice(0, -1));
    to(all => [...all, now]);
    setFull(false);
    draw(next);
  }
  const words = page.kind !== 'photo';

  const doneNow = useRef(onDone);
  doneNow.current = onDone;
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      doneNow.current();
      return true;
    });
    return () => sub.remove();
  }, []);

  /** Where Write and Draw end, and the room under them: the keyboard covers that much first. */
  const [high, setHigh] = useState(0);
  const [foot, setFoot] = useState(0);
  const below = Math.max(0, high - foot);

  return (
    <EdgeBack
      onBack={onDone}
      style={[StyleSheet.absoluteFill, styles.all, { paddingTop: insets.top }]}
      accessibilityViewIsModal
      onAccessibilityEscape={onDone}
      onLayout={event => setHigh(event.nativeEvent.layout.height)}
      testID="page-editor"
    >
      <View style={styles.bar}>
        <BackButton onPress={onDone} />
        <Text
          style={styles.title}
          accessibilityRole="header"
          numberOfLines={1}
          maxFontSizeMultiplier={1.4}
        >
          {`Page ${page.page}`}
        </Text>
        <Step
          label="Add to page"
          // Drawing and adding are two steps: what is added now couldn't be moved (2026-12-26).
          hidden={drawing}
          onPress={() => {
            field.current?.blur();
            onAdd();
          }}
        />
        <Step
          label="Undo"
          hidden={!words && !drawing}
          disabled={drawing ? before.length === 0 : !state?.canUndo}
          onPress={() => (drawing ? step(true) : field.current?.undo())}
        />
        <Step
          label="Redo"
          hidden={!words && !drawing}
          disabled={drawing ? undone.length === 0 : !state?.canRedo}
          onPress={() => (drawing ? step(false) : field.current?.redo())}
        />
      </View>
      <View style={[styles.page, { width: wide, height: tall }]}>
        <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
          <Image image={paper} x={0} y={0} width={wide} height={tall} />
        </Canvas>
        {page.kind === 'photo' ? (
          page.photo && place ? (
            <Photo
              accessible
              accessibilityLabel={`Your photo of page ${page.page}`}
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
          <PageField
            key={page.id}
            ref={field}
            style={[
              styles.field,
              {
                left: OWN.margin * scale,
                top: OWN.top * scale,
                width: wide - OWN.margin * scale * 2,
                height: tall - (OWN.top + FOOT) * scale,
              },
            ]}
            text={page.text}
            marks={page.marks}
            label={`Page ${page.page}`}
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
        )}
        {page.kind === 'photo' ? null : (
          <Text
            style={[
              styles.number,
              { bottom: 12 * scale, fontSize: NUMBER_SIZE * scale },
            ]}
            allowFontScaling={false}
          >
            {page.page}
          </Text>
        )}
        <Drawing strokes={page.drawing} tool={ink} live={live} scale={scale} />
        <StuckOnPage stuck={page.stuck} scale={scale} onChange={onStuck} />
        {drawing ? (
          <DrawHere
            page={page.page}
            live={live}
            scale={scale}
            erasing={ink === null}
            onDrawn={drawn}
          />
        ) : null}
      </View>
      {/* Up with the keyboard, which has no way of its own to be put away on an iPhone. */}
      <KeyboardStickyView
        style={styles.modes}
        offset={{ closed: 0, opened: below - spacing.sm }}
        onLayout={({ nativeEvent: { layout } }) =>
          setFoot(layout.y + layout.height)
        }
      >
        <SegmentedControl
          options={[
            { value: 'words', label: words ? 'Write' : 'Move' },
            { value: 'draw', label: 'Draw' },
          ]}
          value={drawing ? 'draw' : 'words'}
          onChange={mode => {
            if (mode === 'draw') field.current?.blur();
            setDrawing(mode === 'draw');
          }}
        />
      </KeyboardStickyView>
      {drawing ? <DrawTools held={held} onHold={setHeld} /> : null}
      {onPutIn && !drawing ? (
        <View style={styles.putIn}>
          <Button
            title="Put in the book"
            icon={<CheckIcon color={colors.onAccent} size={20} />}
            onPress={onPutIn}
          />
          <Text style={styles.draft}>
            Until then it stays a draft, only on this phone.
          </Text>
        </View>
      ) : null}
      {note || full ? (
        <Text style={styles.note} accessibilityLiveRegion="polite">
          {full ? 'This page is full. Rub something out first.' : note}
        </Text>
      ) : null}
    </EdgeBack>
  );
}

const STEPS = { 'Add to page': NoteIcon, Undo: UndoIcon, Redo: RedoIcon };

function Step({
  label,
  hidden = false,
  disabled = false,
  onPress,
}: {
  label: keyof typeof STEPS;
  /** Its place is kept, so the title stays in the middle. */
  hidden?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const Sign = STEPS[label];
  if (hidden) return <View style={styles.step} />;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.step, disabled && styles.off]}
    >
      <Sign color={colors.buckram} size={sizes.rowIcon} />
    </Pressable>
  );
}

const useStyles = makeStyles((colors, type) => ({
  all: { backgroundColor: colors.paper, zIndex: 2 },
  bar: {
    minHeight: sizes.minTap,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
  },
  title: {
    ...type.navTitle,
    color: colors.ink,
    flex: 1,
    textAlign: 'center',
    // Level with the three buttons on the right, so it stays in the middle.
    paddingLeft: sizes.minTap * 2,
  },
  step: {
    width: sizes.minTap,
    height: sizes.minTap,
    alignItems: 'center',
    justifyContent: 'center',
  },
  off: { opacity: 0.3 },
  page: { alignSelf: 'center', marginTop: spacing.xl },
  field: { position: 'absolute' },
  note: {
    ...type.subhead,
    color: colors.faded,
    textAlign: 'center',
    marginTop: spacing.lg,
    paddingHorizontal: spacing.lg,
  },
  modes: {
    alignSelf: 'center',
    width: 180,
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
  },
  putIn: {
    gap: spacing.sm,
    marginTop: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  draft: { ...type.footnote, color: colors.faded, textAlign: 'center' },
  number: {
    position: 'absolute',
    left: 0,
    right: 0,
    textAlign: 'center',
    fontFamily: pageFonts.printed.family,
    color: bookPaper.smallInk,
  },
}));
