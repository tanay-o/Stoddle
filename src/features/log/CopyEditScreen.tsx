// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Edit your copy (1.2): a photo of each side of the book you own. A tap on a side photographs it
 * again or chooses a photo; Photograph my copy takes the sides that are missing, one after another.
 * Its condition is here too (2026-12-26).
 */
import React, { useEffect, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { COPY_SIDES } from '../../domain/bookCopy';
import type { BookCopy, CopySide } from '../../domain/bookCopy';
import { useBookCopies, useBookCopy } from '../../stores/bookCopies';
import { useLibrary } from '../../stores/library';
import { EdgeBack } from '../../ui/EdgeSwipe';
import { ActionSheet } from '../../ui/ActionSheet';
import { Button } from '../../ui/Button';
import { Group, Row } from '../../ui/Group';
import { useDialInset } from '../../ui/dialInset';
import { CameraIcon, PhotoIcon, PlusIcon } from '../../ui/icons';
import { useMistScroll } from '../../ui/mistScroll';
import {
  copySide,
  coverShadow,
  makeStyles,
  radius,
  sizes,
  spacing,
  useColors,
} from '../../ui/theme';
import { photoErrorCode } from '../photoPicker';
import { photographCopy } from '../scan/openBookPhoto';
import type { PhotoSource } from '../scan/openBookPhoto';
import { ConditionSheet, conditionName } from './ConditionSheet';
import { CopyBar } from './CopyBar';
import type { LogParams } from './LogNavigator';
import { copyTop, imageTop } from '../menuTop';

type Props = NativeStackScreenProps<LogParams, 'CopyEdit'>;

const SIDE_NAMES: Record<CopySide, string> = {
  front: 'Front',
  spine: 'Spine',
  back: 'Back',
};

/** Whether the reader has photographed this side; a guessed front hasn't been. */
const photographed = (copy: BookCopy | null, side: CopySide): boolean =>
  side === 'front' ? copy?.frontSource === 'photo' : Boolean(copy?.[side]);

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
    const missing = COPY_SIDES.filter(side => !photographed(copy, side));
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
          <View style={styles.sides}>
            {COPY_SIDES.map(side => (
              <Side
                key={side}
                side={side}
                image={copy?.[side] ?? null}
                photo={photographed(copy, side)}
                onPress={() => setChoosing(side)}
              />
            ))}
          </View>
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

/** One side of the copy: its photo, or a dashed place for one. */
function Side({
  side,
  image,
  photo,
  onPress,
}: {
  side: CopySide;
  image: string | null;
  photo: boolean;
  onPress: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const box = side === 'spine' ? copySide.spine : copySide.cover;
  const state = photo
    ? 'photographed'
    : image
    ? "Stoddle's best guess"
    : 'not photographed yet';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${SIDE_NAMES[side]}, ${state}`}
      onPress={onPress}
      style={styles.side}
    >
      <View style={styles.tile}>
        {image ? (
          <View style={styles.photo}>
            <Image
              source={{ uri: image }}
              style={box}
              resizeMode="cover"
              fadeDuration={0}
            />
          </View>
        ) : (
          <View style={[styles.empty, copySide.cover]}>
            <PlusIcon color={colors.buckram} size={sizes.rowIcon} />
          </View>
        )}
      </View>
      <Text style={styles.sideName}>{SIDE_NAMES[side]}</Text>
    </Pressable>
  );
}

const useStyles = makeStyles((colors, type) => ({
  page: { flex: 1, backgroundColor: colors.paper },
  flex: { flex: 1 },
  content: { padding: spacing.md, gap: spacing.lg },
  sidesBox: { gap: spacing.md },
  sides: { flexDirection: 'row', gap: spacing.sm },
  side: { flex: 1, alignItems: 'center', gap: spacing.xs },
  tile: {
    alignSelf: 'stretch',
    height: copySide.tile,
    borderRadius: radius.md,
    backgroundColor: colors.leaf,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photo: { ...coverShadow, backgroundColor: colors.leaf },
  empty: {
    borderWidth: copySide.edge,
    borderStyle: 'dashed',
    borderColor: colors.faded,
    borderRadius: radius.spine,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sideName: { ...type.footnote, color: colors.faded },
  note: { ...type.footnote, color: colors.faded, textAlign: 'center' },
}));
