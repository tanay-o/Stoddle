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
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LEAF } from '../../domain/book3d';
import { photoPlace } from '../../domain/bookPages';
import type { OwnPage, TextMark } from '../../domain/bookPages';
import type { Stuck } from '../../domain/stuck';
import { BackButton } from '../../ui/BackButton';
import {
  FOOT,
  OWN,
  OWN_LINE,
  PAGE_SCALE,
  ownWordSize,
  paintPaper,
} from '../../ui/bookPages';
import { sizeOf } from '../../ui/bookPhoto';
import { PlusIcon, RedoIcon, UndoIcon } from '../../ui/icons';
import { PageField } from '../../ui/PageField';
import type { FieldState, PageFieldHandle } from '../../ui/PageField';
import {
  bookPaper,
  pageFonts,
  makeStyles,
  sizes,
  spacing,
  useColors,
} from '../../ui/theme';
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

const ACTIONS = [
  { id: 'quote', title: 'Keep quote' },
  { id: 'word', title: 'Keep word' },
] as const;

export function PageEditor({
  page,
  note,
  onStuck,
  onAdd,
  onChange,
  onAction,
  onDone,
}: {
  page: OwnPage;
  /** Said under the page: what was kept, or what went wrong. */
  note: string | null;
  /** The notes, tabs and strips on it, when one is moved or taken off. */
  onStuck: (stuck: Stuck[]) => void;
  /** Opens the things to stick on it. */
  onAdd: () => void;
  onChange: (text: string, marks: TextMark[]) => void;
  onAction: (id: (typeof ACTIONS)[number]['id'], words: string) => void;
  onDone: () => void;
}) {
  const styles = useStyles();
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

  const doneNow = useRef(onDone);
  doneNow.current = onDone;
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      doneNow.current();
      return true;
    });
    return () => sub.remove();
  }, []);

  return (
    <View
      style={[StyleSheet.absoluteFill, styles.all, { paddingTop: insets.top }]}
      accessibilityViewIsModal
      onAccessibilityEscape={onDone}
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
          onPress={() => {
            field.current?.blur();
            onAdd();
          }}
        />
        <Step
          label="Undo"
          hidden={page.kind === 'photo'}
          disabled={!state?.canUndo}
          onPress={() => field.current?.undo()}
        />
        <Step
          label="Redo"
          hidden={page.kind === 'photo'}
          disabled={!state?.canRedo}
          onPress={() => field.current?.redo()}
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
        <StuckOnPage stuck={page.stuck} scale={scale} onChange={onStuck} />
      </View>
      {note ? (
        <Text style={styles.note} accessibilityLiveRegion="polite">
          {note}
        </Text>
      ) : null}
    </View>
  );
}

const STEPS = { 'Add to page': PlusIcon, Undo: UndoIcon, Redo: RedoIcon };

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
  number: {
    position: 'absolute',
    left: 0,
    right: 0,
    textAlign: 'center',
    fontFamily: pageFonts.printed.family,
    color: bookPaper.smallInk,
  },
}));
