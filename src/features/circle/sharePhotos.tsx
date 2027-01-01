// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Asked each time an admin adds a book whose spine or back they photographed (2026-12-30,
 * user-approved pictures): may the circle have the photos too? Leaving the question adds nothing.
 */
import React, { useRef, useState } from 'react';
import { Image, Text, View } from 'react-native';

import { getCopy } from '../../data/bookCopies';
import { SIDE_NAMES } from '../../domain/bookCopy';
import { sizeSaid } from '../../domain/circlePhotos';
import { shareableSides } from '../../stores/circlePhotos';
import { useLibrary } from '../../stores/library';
import { services } from '../../stores/services';
import { ActionSheet } from '../../ui/ActionSheet';
import { sizeOf } from '../../ui/bookPhoto';
import { makeStyles, radius, spacing } from '../../ui/theme';
import { wordsTop } from '../../features/me/friendParts';

const TALL = 150;

interface Question {
  title: string;
  /** The circle's name, or null for one being made. */
  circle: string | null;
  sides: ReturnType<typeof shareableSides>;
  then: (share: boolean) => void;
}

export function useSharePhotos(): {
  /** Runs `then` with the answer, at once when there is nothing to share. */
  askShare: (
    libraryBookId: string | null | undefined,
    circle: string | null,
    then: (share: boolean) => void,
  ) => void;
  sheet: React.ReactNode;
} {
  const styles = useStyles();
  const [asked, setAsked] = useState<Question | null>(null);
  const answer = useRef<boolean | null>(null);
  /** What the sheet shows while it closes. */
  const shown = useRef<Question | null>(null);
  if (asked) shown.current = asked;

  async function look(
    libraryBookId: string,
    circle: string | null,
    then: (share: boolean) => void,
  ) {
    const book = useLibrary.getState().books.find(b => b.id === libraryBookId);
    // Only the reader's own copy: a borrowed one's photos are the lender's.
    const sides =
      book?.owned && !book.borrowed
        ? shareableSides(await getCopy(await services().db, libraryBookId))
        : [];
    if (!book || sides.length === 0) then(false);
    else setAsked({ title: book.title, circle, sides, then });
  }

  const now = asked ?? shown.current;
  const bytes = now?.sides.reduce((sum, { size }) => sum + size, 0) ?? 0;
  return {
    askShare(libraryBookId, circle, then) {
      if (!libraryBookId) return then(false);
      look(libraryBookId, circle, then).catch(error => {
        console.warn('[circle] photos', error);
        then(false);
      });
    },
    sheet: (
      <ActionSheet
        visible={asked !== null}
        title="Share your photos of this book?"
        top={wordsTop(now?.title ?? '')}
        actions={[]}
        confirm={{
          title: 'Share the photos',
          onPress: () => {
            answer.current = true;
          },
        }}
        cancelTitle="Only the front cover"
        onCancel={() => {
          answer.current = false;
        }}
        onClose={() => setAsked(null)}
        onDismissed={() => {
          const said = answer.current;
          answer.current = null;
          if (said !== null) shown.current?.then(said);
        }}
      >
        <View style={styles.inside}>
          <Text style={styles.words}>
            You photographed your own copy. Everyone in{' '}
            {now?.circle ?? 'the circle'} can then see its photos, and turn the
            book in 3D.
          </Text>
          <View style={styles.sides}>
            {now?.sides.map(({ side, image }) => {
              const size = sizeOf(image);
              return (
                <View key={side} style={styles.side}>
                  <Image
                    source={{ uri: image }}
                    accessibilityLabel={`Your photo: ${SIDE_NAMES[
                      side
                    ].toLowerCase()}`}
                    style={[
                      styles.photo,
                      {
                        width: size
                          ? Math.min(TALL, (TALL * size.width) / size.height)
                          : TALL * (2 / 3),
                      },
                    ]}
                  />
                  <Text style={styles.label}>{SIDE_NAMES[side]}</Text>
                </View>
              );
            })}
          </View>
          <Text style={styles.label}>
            About {sizeSaid(bytes)}, sent phone to phone when you are near each
            other.
          </Text>
        </View>
      </ActionSheet>
    ),
  };
}

const useStyles = makeStyles((colors, type) => ({
  inside: { padding: spacing.card, gap: spacing.md, alignItems: 'center' },
  words: { ...type.subhead, color: colors.faded, textAlign: 'center' },
  sides: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: spacing.md,
  },
  side: { alignItems: 'center', gap: spacing.xs },
  photo: { height: TALL, borderRadius: radius.xs },
  label: { ...type.footnote, color: colors.faded, textAlign: 'center' },
}));
