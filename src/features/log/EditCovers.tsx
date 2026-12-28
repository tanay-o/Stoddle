// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Edit book's covers (1.2, user-approved picture 2026-12-27): the one on the book, large, then the
 * others it has, and the plus for one more. A tap on another puts it on; a tap on the large one, or
 * the row under them, offers a photo and the rest.
 */
import React from 'react';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import type { BindingName } from '../../domain/bindings';
import { UNLOCK_COST } from '../../domain/bloom';
import type { CarouselItem } from '../../domain/unlocks';
import { BookCover } from '../../ui/BookCover';
import { haptics } from '../../ui/haptics';
import { CameraIcon, PlusIcon } from '../../ui/icons';
import { Group, Row } from '../../ui/Group';
import {
  coverSizes,
  makeStyles,
  radius,
  sizes,
  spacing,
  useColors,
} from '../../ui/theme';

type Cover = Extract<CarouselItem, { kind: 'cover' }>;

export function EditCovers({
  title,
  binding,
  now,
  nowLine,
  others,
  nameOf,
  onNow,
  onWear,
  plus,
  photoTitle,
  note,
}: {
  title: string;
  binding: BindingName;
  /** The cover on the book, or the one Save will put there. */
  now: ReactNode;
  nowLine: string;
  /** The other covers it has; none for a borrowed book. */
  others: readonly Cover[];
  nameOf: (cover: Cover) => string;
  /** Offers the ways to change it; null for a cover that can't be changed. */
  onNow: (() => void) | null;
  onWear: (cover: Cover) => void;
  /** Opens one more cover; null when none is left. */
  plus: { balance: number; onPress: () => void } | null;
  photoTitle: string;
  note: string | null;
}) {
  const styles = useStyles();
  const colors = useColors();
  const cost = UNLOCK_COST.normal;
  const short = plus !== null && plus.balance < cost;
  return (
    <View style={styles.all}>
      <Text style={styles.header} accessibilityRole="header">
        Cover
      </Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
        style={styles.bleed}
      >
        <Pressable
          testID="edit-cover"
          accessibilityRole="button"
          accessibilityLabel={onNow ? 'Change cover' : `${title}, cover`}
          disabled={onNow === null}
          onPress={onNow ?? undefined}
          style={styles.one}
        >
          {now}
          <Text style={styles.nowLine}>{nowLine}</Text>
        </Pressable>
        {others.map(cover => (
          <Pressable
            key={cover.key}
            testID={`edit-other-${cover.key}`}
            accessibilityRole="button"
            accessibilityLabel={`Use this cover, ${nameOf(cover)}`}
            onPress={() => {
              haptics.choose();
              onWear(cover);
            }}
            style={styles.one}
          >
            <BookCover
              binding={binding}
              size="list"
              title={title}
              image={cover.image}
            />
            <Text style={styles.line} numberOfLines={1}>
              {nameOf(cover)}
            </Text>
          </Pressable>
        ))}
        {plus ? (
          <Pressable
            testID="edit-plus"
            accessibilityRole="button"
            accessibilityLabel={`Open another cover for ${cost} Bloom`}
            accessibilityHint={short ? 'Not enough Bloom yet' : undefined}
            onPress={() => {
              if (short) haptics.notEnough();
              else {
                haptics.choose();
                plus.onPress();
              }
            }}
            style={styles.one}
          >
            <View style={styles.plus}>
              <PlusIcon color={colors.buckram} size={sizes.rowIcon} />
            </View>
            <Text style={short ? styles.line : styles.nowLine}>
              {cost} Bloom
            </Text>
          </Pressable>
        ) : null}
      </ScrollView>
      {onNow ? (
        <Group>
          <Row
            title={photoTitle}
            left={<CameraIcon color={colors.buckram} size={sizes.rowIcon} />}
            onPress={onNow}
          />
        </Group>
      ) : null}
      {note ? (
        <Text style={styles.note} accessibilityLiveRegion="polite">
          {note}
        </Text>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  all: { gap: spacing.sm },
  header: { ...type.footnote, color: colors.faded, paddingLeft: spacing.md },
  // The row runs to both edges of the screen, and starts in line with the rest.
  bleed: { marginHorizontal: -spacing.md },
  row: {
    alignItems: 'flex-end',
    gap: spacing.row,
    paddingHorizontal: spacing.md,
    // Room for the covers' shadows.
    paddingVertical: spacing.sm,
  },
  one: { alignItems: 'center', gap: spacing.sm, maxWidth: 112 },
  nowLine: { ...type.footnote, color: colors.buckram, textAlign: 'center' },
  line: { ...type.footnote, color: colors.faded, textAlign: 'center' },
  plus: {
    ...coverSizes.list,
    borderRadius: radius.fore,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.faded,
    alignItems: 'center',
    justifyContent: 'center',
  },
  note: {
    ...type.footnote,
    color: colors.faded,
    paddingHorizontal: spacing.md,
  },
}));
