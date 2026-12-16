// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Adding a book to the library: typed in, or filled from a scan. The ISBN only ever comes from
 * the camera, so it shows locked; "Scan the barcode" fills it. Without one, Find online searches
 * Open Library by the title and author, as Settings allows, and fills in the book you pick.
 */
import React, { useRef, useState } from 'react';
import type { ComponentRef } from 'react';
import { Text, View } from 'react-native';
import type { TextInput } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { bindingForTitle } from '../../domain/bindings';
import type { FoundBook } from '../../domain/bookLookup';
import type { BookInputError } from '../../domain/library';
import { useLibrary } from '../../stores/library';
import { ActionSheet } from '../../ui/ActionSheet';
import { BookCover } from '../../ui/BookCover';
import { Button } from '../../ui/Button';
import { TextRow } from '../../ui/FormRows';
import { Group, Row } from '../../ui/Group';
import { CameraIcon } from '../../ui/icons';
import { insets, makeStyles, sizes, spacing, useColors } from '../../ui/theme';
import type { LogParams } from './LogNavigator';
import { resultLine, useFindOnline } from './useFindOnline';
import { useDialInset } from '../../ui/dialInset';
import { useMistScroll } from '../../ui/mistScroll';

type Props = NativeStackScreenProps<LogParams, 'AddBook'>;

const ERROR_TEXT: Record<BookInputError, string> = {
  TITLE_REQUIRED: 'Enter the book title.',
  AUTHOR_REQUIRED: 'Enter the author.',
  PAGES_NOT_POSITIVE: 'Total pages must be a whole number above 0.',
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
  const addBook = useLibrary(state => state.addBook);
  const [title, setTitle] = useState(draft?.title ?? '');
  const [author, setAuthor] = useState(draft?.author ?? '');
  const [pages, setPages] = useState(
    draft?.totalPages ? String(draft.totalPages) : '',
  );
  const [errors, setErrors] = useState<BookInputError[]>([]);
  const [busy, setBusy] = useState(false);
  const authorRef = useRef<ComponentRef<typeof TextInput>>(null);
  const pagesRef = useRef<ComponentRef<typeof TextInput>>(null);
  const isbn = draft?.isbn;
  const online = useFindOnline();
  const [cover, setCover] = useState(draft?.cover);
  /** Filled in by a lookup you agreed to: its details and editions come with it once added. */
  const [lookedUp, setLookedUp] = useState(draft?.lookedUp ?? false);

  async function pick(found: FoundBook) {
    online.close();
    setLookedUp(true);
    setTitle(found.title);
    if (found.author) setAuthor(found.author);
    if (found.totalPages) setPages(String(found.totalPages));
    online.setNote(
      'Filled in from Open Library. Check the details before you add it.',
    );
    // One that fails to download comes later, with the other missing covers.
    const image = await online.coverOf(found).catch(() => null);
    if (image) setCover(image);
  }

  async function save() {
    setBusy(true);
    setErrors([]);
    try {
      const result = await addBook({
        title,
        author,
        totalPages: Number(pages),
        ...(isbn ? { isbn } : {}),
        ...(cover ? { cover } : {}),
      });
      if (result.ok) {
        if (lookedUp)
          useLibrary
            .getState()
            .fetchDetails(result.id)
            .catch(error => console.warn('[lookup]', error));
        navigation.popTo('LogHome');
        // A scanned book comes with one free unlock: its book view opens on it.
        if (isbn) navigation.navigate('Book', { id: result.id, unlock: true });
      } else setErrors(result.errors);
    } finally {
      setBusy(false);
    }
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
            : 'Optional. The ISBN can only come from the barcode, so scan it to add one.'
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

      {!isbn && online.allowed && (
        <Group footer={online.note}>
          <Row
            title={online.finding ? 'Searching Open Library…' : 'Find online'}
            tone="accent"
            centered
            onPress={
              online.finding ? undefined : () => online.find(title, author)
            }
          />
        </Group>
      )}

      <Text style={styles.private}>
        Your library stays on this phone. A book only reaches a circle when you
        start reading one of that circle's books.
      </Text>

      <Button title="Add to my library" busy={busy} onPress={save} />

      <ActionSheet
        visible={online.results !== null}
        title="Which book is yours?"
        actions={(online.results ?? []).map(found => ({
          title: resultLine(found),
          onPress: () => {
            pick(found).catch(() => {});
          },
        }))}
        onClose={online.close}
      />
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
