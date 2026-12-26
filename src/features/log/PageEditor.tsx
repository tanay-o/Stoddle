// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * One page of your copy, out of the book to be made or edited (1.2, F24; the user's designs, 2026-12-25
 * and 26). It is written on, drawn on, then has things added, one step at a time (`domain/pageSteps`),
 * and is shown whole last. The words are in the phone's own text field, laid where the page in the book
 * has them. Everything is told as it is changed, so Back never loses work.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BackHandler,
  Image as Photo,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { Canvas, Image } from '@shopify/react-native-skia';
import { KeyboardStickyView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LEAF } from '../../domain/book3d';
import { photoPlace } from '../../domain/bookPages';
import type { OwnPage, TextMark } from '../../domain/bookPages';
import type { Stroke } from '../../domain/drawing';
import { backFrom, firstStep, nextStep } from '../../domain/pageSteps';
import type { PageStep } from '../../domain/pageSteps';
import type { Stuck, StuckNote } from '../../domain/stuck';
import { EdgeBack } from '../../ui/EdgeSwipe';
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
import { CheckIcon } from '../../ui/icons';
import { PageField } from '../../ui/PageField';
import type { FieldState, PageFieldHandle } from '../../ui/PageField';
import {
  bookPaper,
  pageFonts,
  makeStyles,
  radius,
  sizes,
  spacing,
  useColors,
} from '../../ui/theme';
import { DrawHere, Drawing } from './DrawOnPage';
import { DrawTools } from './DrawTools';
import { MakingBar } from './MakingBar';
import { NoteEditor, noteWide } from './NoteEditor';
import { PackageShelf } from './PackageShelf';
import { RoundButton } from './RoundButton';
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

/** The height kept for the bar over the page, and the packages and buttons under it. */
const ROUND_IT = 318;

const ACTIONS = [
  { id: 'quote', title: 'Keep quote' },
  { id: 'word', title: 'Keep word' },
] as const;

export function PageEditor({
  page,
  note,
  arriving = null,
  hint = false,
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
  /** The thing just added to it, which flies in. */
  arriving?: string | null;
  /** Says once that what was added can be moved. */
  hint?: boolean;
  /**
   * The notes, tabs and strips on it, when one is moved, written on or taken off. `typing` while a
   * note is still open, so its letters can be saved together.
   */
  onStuck: (stuck: Stuck[], typing?: boolean) => void;
  /** Opens the things to stick on it, at a package. */
  onAdd: (first: number) => void;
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
  const [step, setStep] = useState<PageStep>(firstStep(photo));
  function go(to: PageStep) {
    field.current?.blur();
    setStep(to);
  }
  function back() {
    const to = backFrom(step, photo);
    if (to) go(to);
    else onDone();
  }
  // A page with nothing on it opens ready to write on.
  const [empty] = useState(!photo && page.text === '');
  useEffect(() => {
    if (empty) field.current?.focus();
  }, [empty]);

  const drawing = useStrokes(page.drawing, onDraw);

  /** The sticky note that fills the screen, and where the page is, for it to grow from. */
  const [writing, setWriting] = useState<string | null>(null);
  const [pageTop, setPageTop] = useState(0);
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

  const pencil = (
    <RoundButton sign="pencil" label="Draw" onPress={() => go('draw')} />
  );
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
        after={backFrom(step, photo) ? 'return' : undefined}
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
        <MakingBar
          title={step === 'whole' ? '' : `Page ${page.page}`}
          onBack={back}
          undoes={undoes}
        />
        <View
          style={[styles.page, { width: wide, height: tall }]}
          onLayout={({ nativeEvent: { layout } }) => setPageTop(layout.y)}
        >
          <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
            <Image image={paper} x={0} y={0} width={wide} height={tall} />
          </Canvas>
          {photo ? (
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
            </View>
          )}
          {photo ? null : (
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
          <Drawing
            strokes={page.drawing}
            tool={drawing.ink}
            live={drawing.live}
            scale={scale}
          />
          <StuckOnPage
            stuck={page.stuck}
            scale={scale}
            fixed={step !== 'add'}
            arriving={arriving}
            onChange={onStuck}
            onWrite={one => {
              last.current = null;
              setWriting(one.id);
            }}
          />
          {step === 'draw' ? (
            <DrawHere
              label={`Page ${page.page}`}
              live={drawing.live}
              scale={scale}
              erasing={drawing.ink === null}
              onDrawn={drawing.drawn}
            />
          ) : null}
          {hint && step === 'add' ? (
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
        </View>

        <View style={styles.middle}>
          {step === 'draw' ? (
            <DrawTools held={drawing.held} onHold={drawing.setHeld} />
          ) : null}
          {said ? (
            <Text style={styles.note} accessibilityLiveRegion="polite">
              {said}
            </Text>
          ) : null}
          {step === 'add' ? <PackageShelf onOpen={onAdd} /> : null}
        </View>

        {step === 'write' ? (
          // Up with the keyboard, which has no way of its own to be put away on an iPhone.
          <KeyboardStickyView
            offset={{ closed: 0, opened: insets.bottom + spacing.sm }}
            style={[styles.foot, styles.apart]}
          >
            {pencil}
            <RoundButton
              sign="tick"
              label="Done writing"
              onPress={() => go(nextStep(step))}
            />
          </KeyboardStickyView>
        ) : step === 'draw' ? (
          <View style={[styles.foot, styles.centred]}>
            <RoundButton
              sign="tick"
              label="Done drawing"
              onPress={() => go(nextStep(step))}
            />
          </View>
        ) : step === 'add' ? (
          <View style={styles.foot}>
            {pencil}
            <View style={styles.wide}>
              <Button
                title={page.stuck.length > 0 ? 'Done' : 'Skip'}
                variant={page.stuck.length > 0 ? 'primary' : 'plain'}
                onPress={() => go(nextStep(step))}
              />
            </View>
          </View>
        ) : (
          <View style={styles.putIn}>
            <Button
              title={onPutIn ? 'Put in the book' : 'Done'}
              icon={
                onPutIn ? (
                  <CheckIcon color={colors.onAccent} size={20} />
                ) : undefined
              }
              onPress={onPutIn ?? onDone}
            />
            {onPutIn ? (
              <Text style={styles.draft}>
                Until then it stays a draft, only on this phone.
              </Text>
            ) : null}
          </View>
        )}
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
  // Over what follows, so a thing at the page's foot isn't under the packages.
  page: { alignSelf: 'center', marginTop: spacing.lg, zIndex: 1 },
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
  apart: { justifyContent: 'space-between' },
  centred: { justifyContent: 'center' },
  wide: { flex: 1 },
  putIn: { gap: spacing.sm, paddingHorizontal: spacing.md },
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
