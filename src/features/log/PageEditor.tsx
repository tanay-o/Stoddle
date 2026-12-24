// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * One page of your copy, out of the book to be edited (1.2, F27; the user's design, 2026-12-25). The
 * words are in the phone's own text field, laid where the page in the book has them. Everything is
 * told as it is changed, so Back never loses work.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BackHandler,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { Canvas, Image } from '@shopify/react-native-skia';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LEAF } from '../../domain/book3d';
import type { TextMark } from '../../domain/bookPages';
import type { Stuck } from '../../domain/stuck';
import { BackButton } from '../../ui/BackButton';
import { FOOT, MARGIN, PAGE_SCALE, TOP, paintPaper } from '../../ui/bookPages';
import { PlusIcon, RedoIcon, UndoIcon } from '../../ui/icons';
import { PageField } from '../../ui/PageField';
import type { FieldState, PageFieldHandle } from '../../ui/PageField';
import {
  bookPaper,
  makeStyles,
  pageFonts,
  sizes,
  spacing,
  useColors,
} from '../../ui/theme';
import { StuckOnPage } from './StuckOnPage';

/** How much of the screen's width the page takes: the rest is for what sticks out of it. */
const WIDE = 264 / 360;
/** The words' size and the height of their lines, in the page's own points. */
const WORDS = 17;
const LINE = 1.36;

const ACTIONS = [
  { id: 'quote', title: 'Keep quote' },
  { id: 'word', title: 'Keep word' },
] as const;

export interface EditedPage {
  key: string;
  page: number;
  heading: string;
  hand: keyof typeof pageFonts;
  text: string;
  marks: readonly TextMark[];
}

export function PageEditor({
  page,
  seed,
  stuck,
  onStuck,
  onAdd,
  onChange,
  onAction,
  onDone,
}: {
  page: EditedPage;
  /** The book's id, so the paper is the page's own. */
  seed: string;
  /** The notes, tabs and strips on it, told again when one is moved or taken off. */
  stuck: readonly Stuck[];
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
    () => paintPaper(page.key, seed, PAGE_SCALE),
    [page.key, seed],
  );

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
          disabled={!state?.canUndo}
          onPress={() => field.current?.undo()}
        />
        <Step
          label="Redo"
          disabled={!state?.canRedo}
          onPress={() => field.current?.redo()}
        />
      </View>
      <View style={[styles.page, { width: wide, height: tall }]}>
        <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
          <Image image={paper} x={0} y={0} width={wide} height={tall} />
        </Canvas>
        <Text
          style={[styles.heading, { left: MARGIN * scale, top: 18 * scale }]}
          allowFontScaling={false}
        >
          {page.heading}
        </Text>
        <PageField
          key={page.key}
          ref={field}
          style={[
            styles.field,
            {
              left: MARGIN * scale,
              top: TOP * scale,
              width: wide - MARGIN * scale * 2,
              height: tall - (TOP + FOOT) * scale,
            },
          ]}
          text={page.text}
          marks={page.marks}
          label={`Page ${page.page}`}
          hand={page.hand}
          size={WORDS * scale}
          lineHeight={WORDS * LINE * scale}
          actions={ACTIONS}
          onChange={onChange}
          onState={setState}
          onAction={(id, words) =>
            onAction(id as (typeof ACTIONS)[number]['id'], words)
          }
        />
        <Text
          style={[styles.number, { bottom: 12 * scale }]}
          allowFontScaling={false}
        >
          {page.page}
        </Text>
        <StuckOnPage stuck={stuck} scale={scale} onChange={onStuck} />
      </View>
    </View>
  );
}

const STEPS = { 'Add to page': PlusIcon, Undo: UndoIcon, Redo: RedoIcon };

function Step({
  label,
  disabled = false,
  onPress,
}: {
  label: keyof typeof STEPS;
  disabled?: boolean;
  onPress: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const Sign = STEPS[label];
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
  heading: {
    ...type.footnote,
    position: 'absolute',
    color: bookPaper.smallInk,
  },
  field: { position: 'absolute' },
  number: {
    ...type.footnote,
    position: 'absolute',
    left: 0,
    right: 0,
    textAlign: 'center',
    color: bookPaper.smallInk,
  },
}));
