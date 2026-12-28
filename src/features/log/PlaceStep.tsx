// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The last step of making a page (1.2; the user's design, 2026-12-27): where it goes. At the front, on
 * a page, or at the back. The page's number is picked on a small wheel, with one number over it and
 * one under it, or typed after a tap on it. What goes there is `domain/pagePlace`.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { pageFits } from '../../domain/bookPages';
import {
  BACK_PAGE,
  FRONT_PAGE,
  numberOn,
  pageNumbers,
  placeOf,
} from '../../domain/pagePlace';
import type { PagePlace } from '../../domain/pagePlace';
import { haptics } from '../../ui/haptics';
import { parseWholeNumber } from '../../ui/NumberPrompt';
import { NumberWheel } from '../../ui/NumberWheel';
import { makeStyles, radius, sizes, spacing } from '../../ui/theme';
import { RoundButton } from './RoundButton';

/** The wheel's room: the chosen number, one over it and one under it. */
const WHEEL = { width: 86, height: 108 };

export function PlaceStep({
  page,
  startAt,
  totalPages,
  typing,
  onTyping,
  onPlace,
}: {
  /** Where the page is now. */
  page: number;
  /** The number the wheel waits on while the page is at the front or the back. */
  startAt: number;
  /** 0 when it isn't known. */
  totalPages: number;
  typing: boolean;
  onTyping: (typing: boolean) => void;
  onPlace: (page: number) => void;
}) {
  const styles = useStyles();
  const [place, setPlace] = useState<PagePlace>(placeOf(page));
  const [number, setNumber] = useState(numberOn(page) ?? startAt);
  const [text, setText] = useState('');
  const [wrong, setWrong] = useState(false);

  function choose(to: PagePlace) {
    if (to !== place) haptics.choose();
    setPlace(to);
    onTyping(false);
    onPlace(to === 'front' ? FRONT_PAGE : to === 'back' ? BACK_PAGE : number);
  }
  function pick(value: number) {
    setNumber(value);
    onPlace(value);
  }
  function type() {
    setText(String(number));
    setWrong(false);
    onTyping(true);
  }
  function typed() {
    const value = parseWholeNumber(text);
    if (
      value === null ||
      !pageFits(value, totalPages) ||
      placeOf(value) !== 'page'
    ) {
      haptics.notEnough();
      setWrong(true);
      return;
    }
    pick(value);
    onTyping(false);
  }
  const field = useRef<React.ComponentRef<typeof TextInput>>(null);
  useEffect(() => {
    if (typing) field.current?.focus();
  }, [typing]);

  const row = (
    id: PagePlace,
    title: string,
    detail: string,
    beside?: React.ReactNode,
  ) => (
    <View style={[styles.row, id !== 'front' && styles.line]}>
      <Pressable
        accessibilityRole="radio"
        accessibilityLabel={title}
        accessibilityHint={detail}
        accessibilityState={{ checked: place === id }}
        onPress={() => choose(id)}
        style={styles.choice}
      >
        <View style={[styles.ring, place === id && styles.ringOn]} />
        <View style={styles.words}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.detail}>{detail}</Text>
        </View>
      </Pressable>
      {beside}
    </View>
  );

  return (
    <View style={styles.group} accessibilityRole="radiogroup">
      {row('front', 'At the front', 'Before the first page')}
      {row(
        'page',
        'On a page',
        place !== 'page'
          ? 'Pick its number'
          : !typing
          ? 'Scroll, or tap to type'
          : !wrong
          ? 'Type its number'
          : totalPages > 0
          ? `From 1 to ${totalPages}`
          : '1 or more',
        place !== 'page' ? null : typing ? (
          <View style={styles.typing}>
            <TextInput
              ref={field}
              accessibilityLabel="Page number"
              style={[styles.field, wrong && styles.wrong]}
              value={text}
              onChangeText={next => {
                setText(next);
                setWrong(false);
              }}
              onSubmitEditing={typed}
              keyboardType="number-pad"
              selectTextOnFocus
              maxLength={6}
              maxFontSizeMultiplier={1.3}
            />
            <RoundButton
              sign="tick"
              label="Use this number"
              small
              onPress={typed}
            />
          </View>
        ) : (
          <View style={styles.wheel}>
            <NumberWheel
              // It starts again at a number that was typed.
              key={String(typing)}
              small
              label="Page number"
              values={pageNumbers(totalPages, number)}
              initial={number}
              every={10}
              format={value => `Page ${value}`}
              onChange={pick}
              onTap={type}
              testID="page-wheel"
            />
            <View style={styles.band} pointerEvents="none" />
          </View>
        ),
      )}
      {row('back', 'At the back', 'After the last page')}
    </View>
  );
}

const RING = 22;

const useStyles = makeStyles((colors, type) => ({
  group: { borderRadius: radius.lg, backgroundColor: colors.leaf },
  row: {
    minHeight: sizes.row + spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: spacing.md,
  },
  line: { borderTopWidth: 1, borderTopColor: colors.rule },
  choice: {
    flex: 1,
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingLeft: spacing.md,
    paddingVertical: spacing.sm,
  },
  ring: {
    width: RING,
    height: RING,
    borderRadius: RING / 2,
    borderWidth: 2,
    borderColor: colors.faded,
  },
  ringOn: { borderColor: colors.buckram, borderWidth: 7 },
  words: { flex: 1 },
  title: { ...type.body, color: colors.ink },
  detail: { ...type.footnote, color: colors.faded },
  wheel: {
    ...WHEEL,
    marginVertical: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.paper,
    overflow: 'hidden',
  },
  /** The lines over and under the chosen number. */
  band: {
    position: 'absolute',
    left: spacing.sm + spacing.xs,
    right: spacing.sm + spacing.xs,
    top: WHEEL.height / 3,
    height: WHEEL.height / 3,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.rule,
  },
  typing: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  field: {
    ...type.title2,
    lineHeight: undefined,
    width: WHEEL.width,
    height: sizes.minTap,
    paddingVertical: 0,
    textAlign: 'center',
    color: colors.ink,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.buckram,
  },
  wrong: { borderColor: colors.danger },
}));
