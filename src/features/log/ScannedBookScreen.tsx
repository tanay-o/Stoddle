// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A book just scanned (1.2; the user's design, 2026-12-26): what was found, then photos of its
 * three sides, which can be skipped, then its shelf, which is the last step and adds it. Until then
 * nothing is saved: the photos are only in memory, so going back with some asks first.
 */
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { usePreventRemove } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { bindingForTitle } from '../../domain/bindings';
import { COPY_SIDES, sidesLine } from '../../domain/bookCopy';
import type { CopySide } from '../../domain/bookCopy';
import type { BookStatus } from '../../domain/library';
import { useBookCopies } from '../../stores/bookCopies';
import { Book3D } from '../../ui/Book3D';
import { BookCover } from '../../ui/BookCover';
import { Button } from '../../ui/Button';
import { useDialInset } from '../../ui/dialInset';
import { CameraIcon } from '../../ui/icons';
import { useMistScroll } from '../../ui/mistScroll';
import { NumberPrompt } from '../../ui/NumberPrompt';
import { makeStyles, opacity, sizes, spacing, useColors } from '../../ui/theme';
import { useConfirm } from '../../ui/useConfirm';
import { imageTop } from '../menuTop';
import { photographCopy } from '../scan/openBookPhoto';
import type { LogParams } from './LogNavigator';
import { PILE_TITLES } from './piles';
import { ShelfMenu } from './ShelfMenu';
import { SideTiles } from './SideTiles';
import { useAddBook } from './useAddBook';

type Props = NativeStackScreenProps<LogParams, 'ScannedBook'>;
type Photos = Partial<Record<CopySide, string>>;

export function ScannedBookScreen({ navigation, route }: Props) {
  const { lastShelf, front: taking, ...book } = route.params;
  const styles = useStyles();
  const colors = useColors();
  const dialPad = useDialInset();
  const mistScroll = useMistScroll();
  const [photos, setPhotos] = useState<Photos>(
    taking ? { front: taking } : {},
  );
  const [choosing, setChoosing] = useState(false);
  const [askPages, setAskPages] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [added, setAdded] = useState<{ id: string; shelf: BookStatus } | null>(
    null,
  );
  /** Not a book on the shelf already, or the reader said it is another one. */
  const isNew = useRef(false);
  const afterMenu = useRef<(() => void) | null>(null);
  const openBook = (id: string, unlock = false) => {
    navigation.popTo('LogHome');
    navigation.navigate('Book', { id, ...(unlock ? { unlock } : {}) });
  };
  const { busy, offerMine, add, sheet } = useAddBook(id => openBook(id));
  const leaving = useConfirm();
  const taken = COPY_SIDES.filter(side => photos[side]);

  function whenNew(run: () => void) {
    if (isNew.current) run();
    else
      offerMine(book, () => {
        isNew.current = true;
        run();
      });
  }
  // A book already on the shelf says so before any photo is taken.
  const check = useRef(() => whenNew(() => {}));
  useEffect(() => check.current(), []);

  const title = added ? '' : taken.length > 0 ? 'Your copy' : 'Found it';
  useLayoutEffect(() => navigation.setOptions({ title }), [navigation, title]);

  usePreventRemove(taken.length > 0 && !added, ({ data }) =>
    leaving.ask({
      title: 'Leave without adding it?',
      message: `${book.title} isn't on your shelf yet. Your photos of it will be lost.`,
      action: {
        title: 'Leave',
        destructive: true,
        onPress: () => navigation.dispatch(data.action),
      },
      cancelTitle: 'Stay',
      afterClose: true,
    }),
  );

  async function photograph(take: readonly CopySide[]) {
    setNote(null);
    try {
      await photographCopy({
        source: 'camera',
        take,
        skipFront: true,
        have: photos,
        pages: book.totalPages,
        onPhoto: async (side, image) =>
          setPhotos(before => ({ ...before, [side]: image })),
      });
    } catch (error) {
      console.warn('[bookPhoto]', error);
      setNote("That photo didn't work. Try again.");
    }
  }

  function pick(shelf: BookStatus) {
    if (shelf === 'reading' && book.totalPages === 0)
      afterMenu.current = () => setAskPages(true);
    else put(shelf, book.totalPages);
  }

  function put(shelf: BookStatus, totalPages: number) {
    addWithPhotos(shelf, totalPages).catch(error => {
      console.warn('[library]', error);
      setNote("That didn't save. Try again.");
    });
  }

  async function addWithPhotos(shelf: BookStatus, totalPages: number) {
    if (saving) return;
    setNote(null);
    setSaving(true);
    try {
      const result = await add({ ...book, totalPages }, shelf);
      if ('errors' in result) {
        setNote("That didn't save. Try again.");
        return;
      }
      const lost: CopySide[] = [];
      for (const side of taken)
        try {
          await useBookCopies
            .getState()
            .setSide(result.id, side, photos[side]!);
        } catch (error) {
          console.warn('[copy]', error);
          lost.push(side);
        }
      if (lost.length > 0)
        setNote(
          `The book is on your shelf, but not every photo was saved. Still missing: ${sidesLine(
            lost,
          ).toLowerCase()}. You can take them again from the book.`,
        );
      setAdded({ id: result.id, shelf });
    } finally {
      setSaving(false);
    }
  }

  const binding = bindingForTitle(book.title);
  const front = photos.front ?? book.cover;
  const said = note ? (
    <Text style={styles.line} accessibilityLiveRegion="polite">
      {note}
    </Text>
  ) : null;

  if (added) {
    const open = () => openBook(added.id, true);
    const flat = (
      <BookCover
        size="large"
        binding={binding}
        title={book.title}
        image={front}
      />
    );
    return (
      <ScrollView
        {...mistScroll}
        style={styles.scroll}
        contentContainerStyle={[styles.content, { paddingBottom: dialPad }]}
      >
        <View style={styles.done}>
          {photos.front ? (
            <Book3D
              title={book.title}
              author={book.author}
              front={photos.front}
              spine={photos.spine ?? null}
              back={photos.back ?? null}
              pages={book.totalPages}
              condition={null}
              seed={added.id}
              onCover={open}
              hint="Opens the book"
            >
              {flat}
            </Book3D>
          ) : (
            flat
          )}
          <View style={styles.words}>
            <Text
              style={styles.big}
              accessibilityRole="header"
              accessibilityLiveRegion="polite"
            >
              Added to {PILE_TITLES[added.shelf]}
            </Text>
            <Text style={styles.centred}>{book.title}</Text>
          </View>
          {said}
        </View>
        <View style={styles.buttons}>
          <Button title="Open the book" onPress={open} />
          <Quiet
            title="Scan another"
            onPress={() =>
              navigation.replace('ScanBook', { lastShelf: added.shelf })
            }
          />
        </View>
      </ScrollView>
    );
  }

  const toShelf = () => whenNew(() => setChoosing(true));
  const takePhotos = (sides: readonly CopySide[]) =>
    whenNew(() => {
      photograph(sides).catch(() => {});
    });
  return (
    <>
      <ScrollView
        {...mistScroll}
        style={styles.scroll}
        contentContainerStyle={[styles.content, { paddingBottom: dialPad }]}
      >
        <View style={styles.found}>
          <View style={styles.book}>
            <BookCover
              size="menu"
              binding={binding}
              title={book.title}
              image={book.cover}
            />
            <View style={styles.about}>
              <Text style={styles.title} accessibilityRole="header">
                {book.title}
              </Text>
              <Text style={styles.line}>{book.author}</Text>
              {book.totalPages > 0 ? (
                <Text style={styles.line}>{book.totalPages} pages</Text>
              ) : null}
            </View>
          </View>
          <View style={styles.photos}>
            <View style={styles.heading}>
              <Text style={styles.head} accessibilityRole="header">
                {taken.length > 0 ? 'Your photos' : 'Photograph your copy'}
              </Text>
              <Text style={styles.line}>
                {taken.length === 0
                  ? 'These make your 3D book.'
                  : taken.length === COPY_SIDES.length
                  ? 'Tap one to take it again.'
                  : 'Tap a side to photograph it.'}
              </Text>
            </View>
            <SideTiles
              shaped
              images={photos}
              photo={side => Boolean(photos[side])}
              onPress={side => takePhotos([side])}
            />
          </View>
          {said}
        </View>
        <View style={styles.buttons}>
          {taken.length > 0 ? (
            <Button
              title="Add to my shelf"
              busy={busy || saving}
              onPress={toShelf}
            />
          ) : (
            <>
              <Button
                title="Photograph it"
                icon={
                  <CameraIcon size={sizes.menuIcon} color={colors.onAccent} />
                }
                busy={busy || saving}
                onPress={() => takePhotos(COPY_SIDES)}
              />
              <Quiet title="Skip for now" onPress={toShelf} />
            </>
          )}
        </View>
      </ScrollView>
      <ShelfMenu
        visible={choosing}
        top={imageTop(front, book.title, binding)}
        chosen={lastShelf}
        onPick={pick}
        onClose={() => setChoosing(false)}
        onDismissed={() => {
          const run = afterMenu.current;
          afterMenu.current = null;
          run?.();
        }}
      />
      <NumberPrompt
        visible={askPages}
        heading="How many pages?"
        message={`Stoddle needs to know how long ${book.title} is before you start.`}
        label="Pages"
        action="Start reading"
        invalid="Total pages needs a whole number, 1 or more."
        onCancel={() => setAskPages(false)}
        onSave={async pages => {
          setAskPages(false);
          put('reading', pages);
        }}
      />
      {sheet}
      {leaving.sheet}
    </>
  );
}

/** The quieter way on, under the filled button. */
function Quiet({ title, onPress }: { title: string; onPress: () => void }) {
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.quiet, pressed && styles.pressed]}
    >
      <Text style={styles.quietText}>{title}</Text>
    </Pressable>
  );
}

const useStyles = makeStyles((colors, type, fonts) => ({
  scroll: { flex: 1, backgroundColor: colors.paper },
  // The buttons rest at the foot of a tall screen, and follow the rest on a short one.
  content: {
    flexGrow: 1,
    justifyContent: 'space-between',
    padding: spacing.md,
    gap: spacing.lg,
  },
  found: { gap: spacing.lg },
  book: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  about: { flex: 1, gap: spacing.xs },
  title: { ...type.title3, color: colors.ink },
  line: { ...type.subhead, color: colors.faded },
  photos: { gap: spacing.row },
  heading: { gap: spacing.xs },
  head: { ...type.headline, color: colors.ink },
  buttons: { gap: spacing.sm },
  quiet: {
    minHeight: sizes.minTap,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  quietText: {
    ...type.body,
    fontFamily: fonts.semiBold,
    color: colors.buckram,
    textAlign: 'center',
  },
  pressed: { opacity: opacity.struck },
  done: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.lg,
  },
  words: { gap: spacing.xs, alignSelf: 'stretch' },
  big: { ...type.title2, color: colors.ink, textAlign: 'center' },
  centred: { ...type.subhead, color: colors.faded, textAlign: 'center' },
}));
