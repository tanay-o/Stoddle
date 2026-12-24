// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Your copy (1.2, F27): the page of a book you own, as the real thing on your shelf. Its cover, a
 * photo of each side, where it came from and its condition. It opens from the book view while the
 * book wears its copy's cover, the way Edit book does, so it draws its own bar.
 */
import React, { useContext, useEffect, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { bindingForTitle } from '../../domain/bindings';
import {
  CONDITION_NAMES,
  COPY_CONDITIONS,
  COPY_SIDES,
} from '../../domain/bookCopy';
import type { BookCopy, CopySide } from '../../domain/bookCopy';
import { useBookCopies, useBookCopy } from '../../stores/bookCopies';
import { useLibrary } from '../../stores/library';
import { ActionSheet } from '../../ui/ActionSheet';
import { BackButton } from '../../ui/BackButton';
import { Book3D } from '../../ui/Book3D';
import { BookCover } from '../../ui/BookCover';
import { Button } from '../../ui/Button';
import { useDialInset } from '../../ui/dialInset';
import { Group, Row } from '../../ui/Group';
import { PlusIcon } from '../../ui/icons';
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
import { CameFromSheet } from './CameFromSheet';
import type { LogParams } from './LogNavigator';
import { useDialAway } from './useDialAway';
import { useInsideCopy } from './useInsideCopy';

type Props = NativeStackScreenProps<LogParams, 'Copy'>;

const SIDE_NAMES: Record<CopySide, string> = {
  front: 'Front',
  spine: 'Spine',
  back: 'Back',
};

/** Whether the reader has photographed this side; a guessed front hasn't been. */
const photographed = (copy: BookCopy | null, side: CopySide): boolean =>
  side === 'front' ? copy?.frontSource === 'photo' : Boolean(copy?.[side]);

export function CopyScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const styles = useStyles();
  const top = useContext(SafeAreaInsetsContext)?.top ?? 0;
  const dialPad = useDialInset();
  const mistScroll = useMistScroll();
  const book = useLibrary(state => state.books.find(b => b.id === id));
  const copy = useBookCopy(id);
  const rootRef = useRef<React.ComponentRef<typeof View>>(null);
  const bookRef = useRef<React.ComponentRef<typeof View>>(null);
  const { copyOpen, onPages, inside } = useInsideCopy(
    id,
    copy,
    rootRef,
    bookRef,
  );
  useDialAway(navigation, copyOpen);
  const [note, setNote] = useState<string | null>(null);
  const [writing, setWriting] = useState(false);
  const [rating, setRating] = useState(false);
  /** The side whose photo is being chosen, and what to open once its sheet has gone. */
  const [choosing, setChoosing] = useState<CopySide | null>(null);
  const afterChoose = useRef<(() => void) | null>(null);

  // Removed from the library, or no longer owned: no copy to show.
  const gone = !book?.owned;
  useEffect(() => {
    if (gone && navigation.canGoBack()) navigation.goBack();
  }, [gone, navigation]);
  if (!book) return <View style={styles.page} />;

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
  const saveStory = (
    story: Parameters<ReturnType<typeof useBookCopies.getState>['setStory']>[1],
  ) =>
    useBookCopies
      .getState()
      .setStory(id, story)
      .catch(error => {
        console.warn('[copy]', error);
        setNote("That didn't save. Try again.");
      });
  const pick = (source: PhotoSource) => () => {
    const side = choosing;
    if (side)
      afterChoose.current = () => {
        photograph(source, [side]).catch(() => {});
      };
  };

  const condition = copy?.condition ? CONDITION_NAMES[copy.condition] : null;
  const flat = (
    <BookCover
      binding={book.binding ?? bindingForTitle(book.title)}
      size="large"
      title={book.title}
      image={copy?.front ?? undefined}
    />
  );
  return (
    <View
      ref={rootRef}
      collapsable={false}
      style={styles.page}
      testID="copy-page"
      onAccessibilityEscape={() => navigation.goBack()}
    >
      <View style={[styles.bar, { paddingTop: top }]}>
        <View style={styles.barRow}>
          <Text
            style={styles.barTitle}
            accessibilityRole="header"
            numberOfLines={1}
          >
            Your copy
          </Text>
          <BackButton onPress={() => navigation.goBack()} />
        </View>
      </View>
      <ScrollView
        {...mistScroll}
        style={styles.flex}
        contentContainerStyle={[styles.content, { paddingBottom: dialPad }]}
      >
        <View style={styles.top}>
          <View ref={bookRef} collapsable={false}>
            {copy?.front ? (
              // Here the whole book opens: this is already its page.
              <Book3D
                title={book.title}
                author={book.author}
                front={copy.front}
                spine={copy.spine}
                back={copy.back}
                pages={book.totalPages}
                condition={copy.condition}
                seed={book.id}
                away={copyOpen}
                onCover={onPages}
                onPages={onPages}
                hint="Opens its pages"
              >
                {flat}
              </Book3D>
            ) : (
              flat
            )}
          </View>
          <View style={styles.heading}>
            <Text style={styles.title}>{book.title}</Text>
            <Text style={styles.author}>
              {book.totalPages > 0
                ? `${book.author} · ${book.totalPages} pages`
                : book.author}
            </Text>
          </View>
        </View>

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
          <Button title="Photograph my copy" onPress={photographAll} />
          {note ? (
            <Text style={styles.note} accessibilityLiveRegion="polite">
              {note}
            </Text>
          ) : null}
        </View>

        <Group header="Where it came from" footer="Only on this phone.">
          {copy?.cameFrom ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Where it came from: ${copy.cameFrom}`}
              accessibilityHint="Opens it to change"
              onPress={() => setWriting(true)}
              style={styles.story}
            >
              <Text style={styles.storyText}>{copy.cameFrom}</Text>
            </Pressable>
          ) : (
            <Row
              title="Add a note"
              tone="accent"
              onPress={() => setWriting(true)}
            />
          )}
          <Row
            title="Condition"
            value={condition ?? 'Not set'}
            accessibilityLabel={`Condition, ${condition ?? 'not set'}`}
            onPress={() => setRating(true)}
          />
        </Group>
      </ScrollView>

      <CameFromSheet
        visible={writing}
        initial={copy?.cameFrom ?? ''}
        onClose={() => setWriting(false)}
        onSave={text => {
          setWriting(false);
          saveStory({ cameFrom: text });
        }}
      />
      <ActionSheet
        visible={rating}
        title="Condition"
        message="The older it is, the more worn it looks."
        actions={[
          ...COPY_CONDITIONS.map(value => ({
            title: CONDITION_NAMES[value],
            onPress: () => {
              saveStory({ condition: value });
            },
          })),
          {
            title: 'Not set',
            onPress: () => {
              saveStory({ condition: null });
            },
          },
        ]}
        onClose={() => setRating(false)}
      />
      <ActionSheet
        visible={choosing !== null}
        title={choosing ? SIDE_NAMES[choosing] : undefined}
        actions={[
          { title: 'Take a photo', onPress: pick('camera') },
          { title: 'Choose a photo', onPress: pick('library') },
        ]}
        onClose={() => setChoosing(null)}
        // The camera and the photo picker open only once this sheet has gone.
        onDismissed={() => {
          const run = afterChoose.current;
          afterChoose.current = null;
          run?.();
        }}
      />
      {inside}
    </View>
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
  // Opened as a see-through modal: the page paints its own paper, top to bottom.
  page: { flex: 1, backgroundColor: colors.paper },
  flex: { flex: 1 },
  bar: { backgroundColor: colors.paper, paddingHorizontal: spacing.md },
  barRow: {
    minHeight: sizes.minTap,
    flexDirection: 'row',
    alignItems: 'center',
  },
  // Centred across the whole bar, as Edit book's is; Back sits over it on the left.
  barTitle: {
    ...type.navTitle,
    color: colors.ink,
    position: 'absolute',
    left: sizes.minTap + spacing.sm,
    right: sizes.minTap + spacing.sm,
    textAlign: 'center',
  },
  content: { padding: spacing.md, gap: spacing.lg },
  top: { alignItems: 'center', gap: spacing.md },
  heading: { alignItems: 'center', gap: 2 },
  title: { ...type.title2, color: colors.ink, textAlign: 'center' },
  author: { ...type.subhead, color: colors.faded, textAlign: 'center' },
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
  story: {
    minHeight: sizes.row,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.row,
  },
  storyText: { ...type.body, color: colors.ink },
}));
