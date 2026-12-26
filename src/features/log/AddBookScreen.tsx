// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Adding a book to the library: typed in, or filled from a scan. The ISBN only ever comes from
 * the camera, so it shows locked; "Scan the barcode" fills it. Without one, Find online opens
 * Search (1.2) with the title and author typed here. A scanned book goes on to `ScannedBookScreen`
 * for its photos; any other picks its shelf from the menu.
 */
import React, { useRef, useState } from 'react';
import type { ComponentRef } from 'react';
import { Keyboard, Text, View } from 'react-native';
import type { TextInput } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { bindingForTitle } from '../../domain/bindings';
import { validateLibraryBook } from '../../domain/library';
import type { BookInputError, BookStatus } from '../../domain/library';
import { BookCover } from '../../ui/BookCover';
import { Button } from '../../ui/Button';
import { TextRow } from '../../ui/FormRows';
import { Group, Row } from '../../ui/Group';
import { CameraIcon } from '../../ui/icons';
import { insets, makeStyles, sizes, spacing, useColors } from '../../ui/theme';
import { useLookupConsent } from '../lookupConsent';
import type { LogParams } from './LogNavigator';
import { useDialInset } from '../../ui/dialInset';
import { useMistScroll } from '../../ui/mistScroll';
import { imageTop } from '../menuTop';
import { ShelfMenu } from './ShelfMenu';
import { useAddBook } from './useAddBook';
import type { NewBook } from './useAddBook';

type Props = NativeStackScreenProps<LogParams, 'AddBook'>;

const ERROR_TEXT: Record<BookInputError, string> = {
  TITLE_REQUIRED: 'Add the title first.',
  AUTHOR_REQUIRED: 'Add the author first.',
  PAGES_NOT_POSITIVE: 'Total pages needs a whole number, 1 or more.',
};

/** "978-0-441-17271-9": the ISBN-13 the way it is printed. */
export function printedIsbn(isbn: string): string {
  if (isbn.length !== 13) return isbn;
  return `${isbn.slice(0, 3)}-${isbn.slice(3, 4)}-${isbn.slice(
    4,
    7,
  )}-${isbn.slice(7, 12)}-${isbn.slice(12)}`;
}

export function AddBookScreen({ navigation, route }: Props) {
  const colors = useColors();
  const styles = useStyles();
  // The dial floats over the screen: the content ends above it.
  const dialPad = useDialInset();
  const mistScroll = useMistScroll();
  const draft = route.params;
  const { busy, offerMine, add, sheet } = useAddBook(id => {
    navigation.popTo('LogHome');
    navigation.navigate('Book', { id });
  });
  const [choosing, setChoosing] = useState(false);
  const [title, setTitle] = useState(draft?.title ?? '');
  const [author, setAuthor] = useState(draft?.author ?? '');
  const [pages, setPages] = useState(
    draft?.totalPages ? String(draft.totalPages) : '',
  );
  const [errors, setErrors] = useState<BookInputError[]>([]);
  const authorRef = useRef<ComponentRef<typeof TextInput>>(null);
  const pagesRef = useRef<ComponentRef<typeof TextInput>>(null);
  const isbn = draft?.isbn;
  const { choice } = useLookupConsent();
  const cover = draft?.cover;
  /** Its work, from Search, unless the title was changed: that is another book. */
  const olWork = title.trim() === draft?.title ? draft?.olWork : undefined;

  const book: NewBook = {
    title,
    author,
    totalPages: Number(pages),
    ...(isbn ? { isbn } : {}),
    ...(cover ? { cover } : {}),
    ...(olWork ? { olWork } : {}),
    ...(draft?.lookedUp ? { lookedUp: true } : {}),
  };

  /** What is missing, for the shelf it goes on. Only Reading now needs the page count. */
  function complete(status: BookStatus): boolean {
    const problems = validateLibraryBook({ ...book, status });
    setErrors(problems);
    return problems.length === 0;
  }

  /**
   * A scanned book goes on to its photos, which end with the shelf. A shelf picked in Search is
   * kept; any other book picks one here (1.2).
   */
  function save() {
    const shelf = draft?.status;
    if (!complete(shelf ?? 'want')) return;
    Keyboard.dismiss();
    if (isbn)
      navigation.replace('ScannedBook', {
        ...book,
        isbn,
        title: title.trim(),
        author: author.trim(),
        ...(draft?.lastShelf ? { lastShelf: draft.lastShelf } : {}),
      });
    else
      offerMine(book, () => {
        if (shelf) putOn(shelf);
        else setChoosing(true);
      });
  }

  function putOn(shelf: BookStatus) {
    if (!complete(shelf)) return;
    add(book, shelf)
      .then(result => {
        if ('errors' in result) setErrors(result.errors);
        else navigation.popTo('LogHome');
      })
      .catch(error => console.warn('[library]', error));
  }

  return (
    <KeyboardAwareScrollView
      {...mistScroll}
      style={styles.scroll}
      contentContainerStyle={[styles.content, { paddingBottom: dialPad }]}
      keyboardShouldPersistTaps="handled"
      bottomOffset={spacing.lg}
    >
      <View style={styles.preview}>
        <BookCover
          binding={bindingForTitle(title)}
          size="title"
          title={title.trim() || undefined}
          image={cover}
        />
      </View>

      <Group
        header="ISBN"
        footer={
          isbn
            ? draft?.note ?? 'From the barcode.'
            : 'Not needed. If you want it, scan the barcode.'
        }
        inset={isbn ? undefined : insets.icon}
      >
        {isbn ? (
          <Row
            title={printedIsbn(isbn)}
            value="Scanned"
            accessibilityLabel={`ISBN ${isbn}, scanned`}
          />
        ) : (
          <Row
            title="Scan the barcode"
            tone="accent"
            left={<CameraIcon color={colors.buckram} size={sizes.rowIcon} />}
            onPress={() => navigation.replace('ScanBook')}
          />
        )}
      </Group>

      <Group
        header="Book"
        footer={errors.map(e => ERROR_TEXT[e]).join('\n') || null}
        footerTone="danger"
      >
        <TextRow
          label="Title"
          placeholder="Title"
          value={title}
          onChangeText={setTitle}
          autoFocus={!draft?.title}
          returnKeyType="next"
          onSubmitEditing={() => authorRef.current?.focus()}
          submitBehavior="submit"
        />
        <TextRow
          ref={authorRef}
          label="Author"
          placeholder="Author"
          value={author}
          onChangeText={setAuthor}
          autoCapitalize="words"
          returnKeyType="next"
          onSubmitEditing={() => pagesRef.current?.focus()}
          submitBehavior="submit"
        />
        <TextRow
          ref={pagesRef}
          label="Total pages"
          placeholder="320"
          value={pages}
          onChangeText={text => setPages(text.replace(/[^0-9]/g, ''))}
          keyboardType="number-pad"
          returnKeyType="done"
          onSubmitEditing={save}
        />
      </Group>

      {!isbn && choice !== 'never' && (
        <Group>
          <Row
            title="Look online"
            tone="accent"
            centered
            onPress={() =>
              navigation.navigate('Search', {
                query: `${title.trim()} ${author.trim()}`.trim(),
              })
            }
          />
        </Group>
      )}

      <Text style={styles.private}>
        Your shelf stays on this phone. A circle sees your progress in a book
        only when you're reading it with them.
      </Text>

      <Button
        title={isbn ? 'Next' : 'Add to my shelf'}
        busy={busy}
        onPress={save}
      />

      <ShelfMenu
        visible={choosing}
        top={imageTop(cover, title.trim(), bindingForTitle(title))}
        onPick={putOn}
        onClose={() => setChoosing(false)}
      />

      {sheet}
    </KeyboardAwareScrollView>
  );
}

const useStyles = makeStyles((colors, type) => ({
  scroll: { flex: 1, backgroundColor: colors.paper },
  content: { padding: spacing.md, gap: spacing.lg },
  preview: { alignItems: 'center', paddingTop: spacing.sm },
  private: {
    ...type.footnote,
    color: colors.faded,
    paddingHorizontal: spacing.md,
  },
}));
