// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Me's Favourites box (0.11.0, at the user's request; it replaces Top rated): your three favourite
 * books, the same three as your profile's, with Edit in the box. Edit opens a sheet of your
 * library, finished books first, where a tap adds or takes off a favourite (three at most, in the
 * order chosen). With none chosen, the box offers your top rated as a start.
 */
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import type { BindingName } from '../../domain/bindings';
import { matchFavourites, toggleFavourite } from '../../domain/favourites';
import { FAVOURITES_MAX } from '../../domain/profiles';
import type { FavouriteBook } from '../../domain/profiles';
import { GrowSheet } from '../../ui/GrowSheet';
import { haptics } from '../../ui/haptics';
import { CheckIcon } from '../../ui/icons';
import { makeStyles, radius, sizes, spacing, useColors } from '../../ui/theme';
import { MyCover } from '../MyCover';
import { HeldCover } from '../HeldCover';

export interface FavouriteCandidate {
  id: string;
  title: string;
  author: string;
  binding: BindingName;
  image?: string;
  finished: boolean;
}

export function FavouritesBox({
  favourites,
  books,
  suggested,
  onChange,
}: {
  favourites: FavouriteBook[];
  /** Your library. */
  books: FavouriteCandidate[];
  /** Your top rated, offered while no favourites are chosen. */
  suggested: FavouriteCandidate[];
  onChange: (next: FavouriteBook[]) => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const [editing, setEditing] = useState(false);
  const matched = matchFavourites(favourites, books);
  const ordered = useMemo(
    () => [...books].sort((a, b) => Number(b.finished) - Number(a.finished)),
    [books],
  );

  return (
    <View style={styles.box} testID="favourites-box">
      <View style={styles.head}>
        <Text style={styles.label}>Favourites</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Edit favourites"
          hitSlop={spacing.sm}
          onPress={() => setEditing(true)}
        >
          <Text style={styles.link}>Edit</Text>
        </Pressable>
      </View>
      {matched.length > 0 ? (
        <View style={styles.row}>
          {matched.map(({ favourite, book }) => (
            <View
              key={`${favourite.title}|${favourite.author}`}
              style={styles.book}
            >
              <HeldCover bookId={book?.id} label={favourite.title}>
                <MyCover
                  // One no longer on your shelf has no tabs.
                  bookId={book?.id ?? ''}
                  binding={book?.binding ?? 'buckram'}
                  size="title"
                  fits
                  title={favourite.title}
                  image={book?.image}
                />
              </HeldCover>
              <Text style={styles.title} numberOfLines={1}>
                {favourite.title}
              </Text>
            </View>
          ))}
        </View>
      ) : suggested.length > 0 ? (
        <View style={styles.suggest}>
          <Text style={styles.note}>
            Your top rated could be your favourites.
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              haptics.choose();
              onChange(
                suggested
                  .slice(0, FAVOURITES_MAX)
                  .map(b => ({ title: b.title, author: b.author })),
              );
            }}
          >
            <Text style={styles.link}>Use my top rated</Text>
          </Pressable>
        </View>
      ) : (
        <Text style={styles.note}>Choose up to three books you love.</Text>
      )}

      <GrowSheet
        visible={editing}
        from={null}
        title="Favourites"
        onClose={() => setEditing(false)}
      >
        <Text style={styles.note}>
          Up to {FAVOURITES_MAX}, in the order you choose. Others see them only
          if your profile shows Favourites.
        </Text>
        <ScrollView style={styles.list}>
          {ordered.map(b => {
            const at = favourites.findIndex(
              f => matchFavourites([f], [b])[0]?.book !== null,
            );
            const on = at >= 0;
            const full = !on && favourites.length >= FAVOURITES_MAX;
            return (
              <Pressable
                key={b.id}
                accessibilityRole="checkbox"
                accessibilityLabel={b.title}
                accessibilityState={{ checked: on, disabled: full }}
                disabled={full}
                onPress={() => {
                  haptics.choose();
                  onChange(toggleFavourite(favourites, b));
                }}
                style={[styles.pick, full && styles.full]}
              >
                <MyCover
                  bookId={b.id}
                  binding={b.binding}
                  size="row"
                  image={b.image}
                />
                <View style={styles.pickText}>
                  <Text style={styles.pickTitle} numberOfLines={1}>
                    {b.title}
                  </Text>
                  <Text style={styles.note} numberOfLines={1}>
                    {b.author}
                  </Text>
                </View>
                {on ? (
                  <View style={styles.order}>
                    <CheckIcon
                      color={colors.onAccent}
                      size={sizes.rowIcon - 8}
                    />
                    <Text style={styles.orderText}>{at + 1}</Text>
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </ScrollView>
      </GrowSheet>
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  box: {
    marginHorizontal: spacing.md,
    padding: spacing.row,
    borderRadius: radius.md,
    backgroundColor: colors.leaf,
    gap: spacing.sm,
  },
  head: { flexDirection: 'row', alignItems: 'center' },
  label: { ...type.caption, color: colors.faded, flex: 1 },
  link: { ...type.footnote, color: colors.buckram },
  // The covers stand on one line, whatever their shapes.
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.md },
  book: { width: 72, gap: spacing.xs },
  title: { ...type.caption, color: colors.ink },
  suggest: { gap: spacing.xs },
  note: { ...type.footnote, color: colors.faded },
  list: { maxHeight: 420 },
  pick: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.row,
    paddingVertical: spacing.sm,
  },
  full: { opacity: 0.4 },
  pickText: { flex: 1 },
  pickTitle: { ...type.body, color: colors.ink },
  order: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.sm,
    backgroundColor: colors.buckram,
  },
  orderText: { ...type.caption, color: colors.onAccent },
}));
