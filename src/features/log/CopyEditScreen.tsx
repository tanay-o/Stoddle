// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Edit your copy (1.2): a photo of each side of the book you own. A tap on a side photographs it
 * again or chooses a photo; Photograph my copy takes the sides that are missing, one after another.
 * Its condition is here too (2026-12-26).
 */
import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import {
  COPY_SIDES,
  SIDE_NAMES,
  missingSides,
  photographed,
} from '../../domain/bookCopy';
import type { CopySide } from '../../domain/bookCopy';
import { useBookCopies, useBookCopy } from '../../stores/bookCopies';
import { useLibrary } from '../../stores/library';
import { EdgeBack } from '../../ui/EdgeSwipe';
import { ActionSheet } from '../../ui/ActionSheet';
import { Button } from '../../ui/Button';
import { Group, Row } from '../../ui/Group';
import { useDialInset } from '../../ui/dialInset';
import { CameraIcon, PhotoIcon } from '../../ui/icons';
import { useMistScroll } from '../../ui/mistScroll';
import { makeStyles, spacing } from '../../ui/theme';
import { photoErrorCode } from '../photoPicker';
import { photographCopy } from '../scan/openBookPhoto';
import type { PhotoSource } from '../scan/openBookPhoto';
import { ConditionSheet, conditionName } from './ConditionSheet';
import { CopyBar } from './CopyBar';
import type { LogParams } from './LogNavigator';
import { SideTiles } from './SideTiles';
import { copyTop, imageTop } from '../menuTop';

type Props = NativeStackScreenProps<LogParams, 'CopyEdit'>;

export function CopyEditScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const styles = useStyles();
  const dialPad = useDialInset();
  const mistScroll = useMistScroll();
  const book = useLibrary(state => state.books.find(b => b.id === id));
  const copy = useBookCopy(id);
  const [note, setNote] = useState<string | null>(null);
  const [rating, setRating] = useState(false);
  const condition = conditionName(copy);
  /** The side whose photo is being chosen, and what to open once its sheet has gone. */
  const [choosing, setChoosing] = useState<CopySide | null>(null);
  const afterChoose = useRef<(() => void) | null>(null);
  const gone = !book?.owned;
  useEffect(() => {
    if (gone && navigation.canGoBack()) navigation.goBack();
  }, [gone, navigation]);

  /** Photographs or chooses each side in turn. Each is kept as it is done. */
  async function photograph(source: PhotoSource, take: readonly CopySide[]) {
    setNote(null);
    try {
      const have: Partial<Record<CopySide, string>> = {};
      for (const side of COPY_SIDES) {
        const image = copy?.[side];
        if (image) have[side] = image;
      }
      await photographCopy({
        source,
        take,
        have,
        pages: book?.totalPages ?? 0,
        onPhoto: (side, image) =>
          useBookCopies.getState().setSide(id, side, image),
      });
    } catch (e) {
      setNote(
        photoErrorCode(e) === 'library'
          ? 'To choose a photo, allow photos in Settings.'
          : "That photo didn't work. Try again.",
      );
    }
  }
  function photographAll() {
    const missing = missingSides(copy);
    photograph('camera', missing.length > 0 ? missing : COPY_SIDES).catch(
      () => {},
    );
  }
  const pick = (source: PhotoSource) => () => {
    const side = choosing;
    if (side)
      afterChoose.current = () => {
        photograph(source, [side]).catch(() => {});
      };
  };

  return (
    <EdgeBack
      style={styles.page}
      testID="copy-edit"
      onBack={() => navigation.goBack()}
      onAccessibilityEscape={() => navigation.goBack()}
    >
      <CopyBar title="Edit your copy" onBack={() => navigation.goBack()} />
      <ScrollView
        {...mistScroll}
        style={styles.flex}
        contentContainerStyle={[styles.content, { paddingBottom: dialPad }]}
      >
        <View style={styles.sidesBox}>
          <SideTiles
            images={copy ?? {}}
            photo={side => photographed(copy, side)}
            onPress={setChoosing}
          />
          <Text style={styles.note}>Tap a side to photograph it again.</Text>
          <Button title="Photograph my copy" onPress={photographAll} />
          {note ? (
            <Text style={styles.note} accessibilityLiveRegion="polite">
              {note}
            </Text>
          ) : null}
        </View>
        <Group>
          <Row
            title="Condition"
            value={condition ?? 'Not set'}
            accessibilityLabel={`Condition, ${condition ?? 'not set'}`}
            onPress={() => setRating(true)}
          />
        </Group>
      </ScrollView>
      {book ? (
        <ConditionSheet
          visible={rating}
          book={book}
          copy={copy}
          onChange={value => {
            setNote(null);
            useBookCopies
              .getState()
              .setStory(id, { condition: value })
              .catch(error => {
                console.warn('[copy]', error);
                setNote("That didn't save. Try again.");
              });
          }}
          onClose={() => setRating(false)}
        />
      ) : null}
      <ActionSheet
        visible={choosing !== null}
        title={choosing ? SIDE_NAMES[choosing] : undefined}
        top={
          !choosing || !book
            ? undefined
            : choosing === 'front'
            ? copyTop(book, copy?.front)
            : imageTop(copy?.[choosing], book.title)
        }
        actions={[
          {
            title: 'Take a photo',
            Icon: CameraIcon,
            onPress: pick('camera'),
          },
          {
            title: 'Choose a photo',
            Icon: PhotoIcon,
            onPress: pick('library'),
          },
        ]}
        onClose={() => setChoosing(null)}
        // The camera and the photo picker open only once this sheet has gone.
        onDismissed={() => {
          const run = afterChoose.current;
          afterChoose.current = null;
          run?.();
        }}
      />
    </EdgeBack>
  );
}

const useStyles = makeStyles((colors, type) => ({
  page: { flex: 1, backgroundColor: colors.paper },
  flex: { flex: 1 },
  content: { padding: spacing.md, gap: spacing.lg },
  sidesBox: { gap: spacing.md },
  note: { ...type.footnote, color: colors.faded, textAlign: 'center' },
}));
