// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The book view's "This cover" tiles: what the cover in the middle of the carousel is. An edition
 * says when and by whom it was published, its language, pages and ISBN; an unlocked one adds its
 * rarity and when it was unlocked; a locked one says it waits to be unlocked.
 */
import React from 'react';
import { Text, View } from 'react-native';

import { languageName } from '../../domain/bookLookup';
import type { EditionCover } from '../../domain/bookLookup';
import type { CarouselItem } from '../../domain/unlocks';
import { TIER_NAMES } from '../../domain/unlocks';
import { localDate } from '../../domain/week';
import { formatDate } from '../../ui/format';
import { makeStyles, spacing, tabular } from '../../ui/theme';
import { Tile } from './BookTiles';

export function CoverTiles({
  item,
  edition,
  unlockedAt,
  readNumber,
  timeZone,
}: {
  item: Exclude<CarouselItem, { kind: 'pull' } | { kind: 'find' }>;
  /** The edition this cover belongs to, when it is one of the book's editions. */
  edition: EditionCover | undefined;
  /** When it was unlocked; null for a cover the book came with. */
  unlockedAt: number | null;
  /** The read that earned it. */
  readNumber: number | null;
  timeZone: string;
}) {
  const styles = useStyles();
  const kind =
    item.kind === 'binding'
      ? 'Cloth binding'
      : item.tier
      ? TIER_NAMES[item.tier]
      : 'Your cover';
  const status = item.current ? 'On your book now' : 'Unlocked, not in use';
  const published = [edition?.publisher, edition?.year]
    .filter(Boolean)
    .join(', ');

  return (
    <View style={styles.grid}>
      <View style={styles.row}>
        <Tile label="Cover">
          <Text style={styles.value}>{kind}</Text>
          <Text style={styles.quiet}>{status}</Text>
        </Tile>
        <Tile label="Unlocked">
          <Text style={unlockedAt ? styles.value : styles.quiet}>
            {unlockedAt && unlockedAt > 0
              ? formatDate(localDate(unlockedAt, timeZone))
              : 'Came with the book'}
          </Text>
          {readNumber && unlockedAt ? (
            <Text style={styles.quiet}>
              {readNumber > 1 ? `On read ${readNumber}` : 'On your first read'}
            </Text>
          ) : null}
        </Tile>
      </View>
      {edition ? (
        <>
          <View style={styles.row}>
            <Tile label="Edition">
              <Text
                style={published ? styles.value : styles.quiet}
                numberOfLines={3}
              >
                {published || 'Not known'}
              </Text>
            </Tile>
            <Tile label="Language">
              <Text style={edition.language ? styles.value : styles.quiet}>
                {edition.language
                  ? languageName(edition.language)
                  : 'Not known'}
              </Text>
            </Tile>
          </View>
          <View style={styles.row}>
            <Tile label="Pages">
              <Text
                style={[edition.pages ? styles.value : styles.quiet, tabular]}
              >
                {edition.pages ?? 'Not known'}
              </Text>
            </Tile>
            <Tile label="ISBN">
              <Text
                style={[edition.isbn ? styles.value : styles.quiet, tabular]}
                selectable
              >
                {edition.isbn ?? 'None'}
              </Text>
            </Tile>
          </View>
        </>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  grid: { gap: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.sm },
  value: { ...type.subhead, color: colors.ink },
  quiet: { ...type.subhead, color: colors.faded },
}));
