// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Editing a library book (1.0.0, redesigned 2026-12-02): a short page with only the book's own
 * details. The cover sits at the top left, with the title and author as they are typed at its right
 * (1.2, user-approved picture); a tap on it, or Change cover beside it, offers a photo, Open
 * Library (as Settings allows), a binding, or taking the photo off. Under them Title, Author, Pages,
 * and the ISBN, which can be typed or changed after a short warning (2026-12-16, user's decision:
 * it was read only before, from the camera alone). Save sits in the bar, greyed out
 * until something changes; Back asks before throwing changes away. Reading, owning, lists, Fetch
 * details again and Remove live in the Edit menu. A circle's own book stays as its admins set it.
 *
 * It opens over the book view as the book view does (`EDIT_BOOK_OPTIONS`), with no system header,
 * so it draws its own bar here.
 */
import React, { useContext, useEffect, useRef, useState } from 'react';
import type { ComponentRef } from 'react';
import {
  Pressable,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { bindingForTitle } from '../../domain/bindings';
import type { BindingName } from '../../domain/bindings';
import type { FoundBook } from '../../domain/bookLookup';
import type { BookEditError } from '../../domain/library';
import { knownIsbns } from '../../domain/joined';
import { isbnOfImport } from '../../domain/importCsv';
import { toIsbn13 } from '../../domain/isbn';
import { useBookCopies } from '../../stores/bookCopies';
import { linksOf, useLibrary } from '../../stores/library';
import { useUnlocks } from '../../stores/unlocks';
import { EdgeBack } from '../../ui/EdgeSwipe';
import { ActionSheet } from '../../ui/ActionSheet';
import type { SheetAction } from '../../ui/ActionSheet';
import { BackButton } from '../../ui/BackButton';
import { BindingPicker } from '../../ui/BindingPicker';
import { BookCover } from '../../ui/BookCover';
import { TextRow } from '../../ui/FormRows';
import { formatDate, isoFromDate } from '../../ui/format';
import { Group, Row } from '../../ui/Group';
import { HeaderButton } from '../../ui/HeaderButton';
import {
  CameraIcon,
  GlobeIcon,
  PaletteIcon,
  PhotoIcon,
  PrintBookIcon,
  TrashIcon,
  BarcodeIcon,
} from '../../ui/icons';
import {
  bindings,
  makeStyles,
  sizes,
  spacing,
  useColors,
} from '../../ui/theme';
import { usePageScanner } from '../scan/usePageScanner';
import { photoErrorCode } from '../photoPicker';
import { photographCover } from '../scan/openBookPhoto';
import type { PhotoSource } from '../scan/openBookPhoto';
import { meshErrorText } from '../meshErrorText';
import type { LogParams } from './LogNavigator';
import { resultRow, useFindOnline } from './useFindOnline';
import { useDialInset } from '../../ui/dialInset';
import { useMistScroll } from '../../ui/mistScroll';
import { useConfirm } from '../../ui/useConfirm';
import { bookTop, imageTop } from '../menuTop';
import { MyCover } from '../MyCover';

type Props = NativeStackScreenProps<LogParams, 'EditBook'>;

const ERROR_TEXT: Record<BookEditError, string> = {
  TITLE_REQUIRED: 'Add the title first.',
  AUTHOR_REQUIRED: 'Add the author first.',
  PAGES_NOT_POSITIVE: 'Total pages needs a whole number, 1 or more.',
  PAGES_BELOW_REACHED:
    "Total pages can't be lower than the furthest page you've read.",
  ISBN_INVALID: 'An ISBN has 10 or 13 digits. You can also leave it empty.',
  OL_WORK_INVALID:
    'An Open Library ID looks like OL45804W. You can also leave it empty.',
};

/** "26 Dec", with its year once that is over. */
const joinedOn = (at: number) =>
  formatDate(
    isoFromDate(new Date(at)),
    new Date(at).getFullYear() !== new Date().getFullYear(),
  );

/** The page's own bar: Back, the title in the book font, and Save. */
function EditBookBar({
  onBack,
  save,
}: {
  onBack: () => void;
  save?: { disabled: boolean; onPress: () => void };
}) {
  const styles = useStyles();
  const top = useContext(SafeAreaInsetsContext)?.top ?? 0;
  return (
    <View style={[styles.bar, { paddingTop: top }]}>
      <View style={styles.barRow}>
        <Text
          style={styles.title}
          accessibilityRole="header"
          numberOfLines={1}
          testID="edit-book-title"
        >
          Edit book
        </Text>
        <BackButton onPress={onBack} />
        {save && (
          <View style={styles.barEnd}>
            <HeaderButton
              label="Save"
              strong
              disabled={save.disabled}
              onPress={save.onPress}
            />
          </View>
        )}
      </View>
    </View>
  );
}

/** From this text size the words go under the cover, so a long title has room. */
const STACK_FROM = 1.6;

export function EditBookScreen({ navigation, route }: Props) {
  const styles = useStyles();
  const stacked = useWindowDimensions().fontScale >= STACK_FROM;
  const { ask, sheet } = useConfirm();
  const { scan, sheet: scanSheet } = usePageScanner();
  const colors = useColors();
  // The dial floats over the screen: the content ends above it.
  const dialPad = useDialInset();
  const mistScroll = useMistScroll();
  const { id } = route.params;
  const book = useLibrary(state => state.books.find(b => b.id === id));
  const savedCover = useLibrary(state => state.covers[id]);
  const linked = useLibrary(state => linksOf(state.links, id).length > 0);
  const [title, setTitle] = useState(book?.title ?? '');
  const [author, setAuthor] = useState(book?.author ?? '');
  const [pages, setPages] = useState(
    book && book.totalPages > 0 ? String(book.totalPages) : '',
  );
  /** The ISBN it has: the camera's or one typed here, else the one an import brought. */
  const savedIsbn = book ? book.isbn ?? isbnOfImport(book) ?? '' : '';
  const [isbn, setIsbn] = useState(savedIsbn);
  const isbnChanged = isbn.trim() !== savedIsbn;
  /** Its Open Library work ID (2026-12-16): shown and changed only here. */
  const savedWork = book?.olWork ?? '';
  const [olWork, setOlWork] = useState(savedWork);
  const workChanged = olWork.trim() !== savedWork;
  /** What Stoddle finds the book by changed: it asks first. */
  const lookupChanged = isbnChanged || workChanged;
  /** Another book here with the same ISBN: allowed, but said (2026-12-16). */
  const sharedIsbn = useLibrary(state => {
    const typed = toIsbn13(isbn);
    return (
      typed !== null &&
      isbnChanged &&
      state.books.some(b => b.id !== id && knownIsbns(b).includes(typed))
    );
  });
  const [picked, setPicked] = useState<BindingName | null>(
    book?.binding ?? null,
  );
  /** Undefined keeps the saved cover; null takes it away. */
  const [cover, setCover] = useState<string | null | undefined>(undefined);
  /** A photo taken with the camera here: the copy is yours (0.11.0), once saved. */
  const [photographed, setPhotographed] = useState(false);
  const [errors, setErrors] = useState<BookEditError[]>([]);
  const [busy, setBusy] = useState(false);
  const online = useFindOnline();
  const [choosing, setChoosing] = useState(
    route.params.cover === true && !book?.borrowed,
  );
  const [showBindings, setShowBindings] = useState(false);
  /** What a Change Cover choice opens, once that sheet has gone. */
  const afterChoose = useRef<(() => void) | null>(null);
  const pagesRef = useRef<ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    if (route.params.focus !== 'pages') return;
    // After the page has faded in, so the keyboard doesn't jump the fade.
    const timer = setTimeout(() => pagesRef.current?.focus(), 400);
    return () => clearTimeout(timer);
  }, [route.params.focus]);

  const changed =
    !!book &&
    (title !== book.title ||
      author !== book.author ||
      pages !== (book.totalPages > 0 ? String(book.totalPages) : '') ||
      picked !== book.binding ||
      lookupChanged ||
      cover !== undefined);

  function leave() {
    if (!changed) {
      navigation.goBack();
      return;
    }
    ask({
      message: "The changes you made to this book won't be saved.",
      action: {
        title: 'Discard changes',
        destructive: true,
        onPress: () => navigation.goBack(),
      },
      cancelTitle: 'Keep editing',
      afterClose: true,
    });
  }

  // A book removed meanwhile still leaves the way back.
  if (!book) {
    return (
      <EdgeBack
        style={styles.page}
        testID="edit-book"
        onBack={() => navigation.goBack()}
        onAccessibilityEscape={() => navigation.goBack()}
      >
        <EditBookBar onBack={() => navigation.goBack()} />
      </EdgeBack>
    );
  }

  const shownCover = cover === undefined ? savedCover : cover ?? undefined;
  const binding = picked ?? bindingForTitle(title);
  // Its tabs belong to the cover it wears now, not to one still to be saved.
  const wears = cover === undefined && picked === book.binding;
  const menuTop =
    wears && savedCover
      ? bookTop(book)
      : imageTop(shownCover, title.trim() || book.title);
  const withCovers = (online.results ?? []).filter(f => f.coverId !== null);
  const noCovers = online.results !== null && withCovers.length === 0;

  async function pick(found: FoundBook) {
    online.close();
    let image: string | null;
    try {
      image = await online.coverOf(found);
    } catch {
      online.setNote("That cover didn't come through. Try again.");
      return;
    }
    if (image) {
      setCover(image);
      online.setNote('From Open Library. Save to keep it.');
    } else online.setNote('Open Library has no cover for that one.');
  }

  async function photograph(source: PhotoSource) {
    try {
      const image = await photographCover(source, Number(pages) || 0);
      if (!image) return;
      setCover(image);
      if (source === 'camera') setPhotographed(true);
      online.setNote('Save to keep this photo.');
    } catch (e) {
      online.setNote(
        photoErrorCode(e) === 'library'
          ? 'To choose a cover, allow photos in Settings.'
          : "That photo didn't work. Try again.",
      );
    }
  }

  const coverChoices: SheetAction[] = [
    {
      title: 'Take a photo',
      Icon: CameraIcon,
      onPress: () => {
        afterChoose.current = () => {
          photograph('camera').catch(() => {});
        };
      },
    },
    {
      title: 'Choose a photo',
      Icon: PhotoIcon,
      onPress: () => {
        afterChoose.current = () => {
          photograph('library').catch(() => {});
        };
      },
    },
    ...(online.allowed
      ? [
          {
            title: 'Look online',
            Icon: GlobeIcon,
            onPress: () => {
              afterChoose.current = () => {
                online.find(title, author).catch(() => {});
              };
            },
          },
        ]
      : []),
    {
      title: 'Choose a binding',
      Icon: PaletteIcon,
      onPress: () => setShowBindings(true),
    },
    ...(shownCover
      ? [
          {
            title: 'Remove cover',
            Icon: TrashIcon,
            startsGroup: true,
            destructive: true,
            onPress: () => {
              setCover(null);
              online.setNote('Another cover takes its place. Save to keep it.');
            },
          },
        ]
      : []),
  ];

  /**
   * A changed ISBN or Open Library ID asks first (2026-12-16): what Stoddle looks the book up by
   * changes.
   */
  function trySave() {
    if (!book) return;
    if (!lookupChanged) {
      save(false).catch(() => {});
      return;
    }
    // A cover chosen on this page stays: only the one it wears now could be swapped.
    const wearsCover = !!savedCover && cover === undefined;
    const what = isbnChanged
      ? workChanged
        ? 'the ISBN and Open Library ID'
        : 'the ISBN'
      : 'the Open Library ID';
    const removing = isbnChanged
      ? isbn.trim() === '' && (!workChanged || olWork.trim() === '')
      : olWork.trim() === '';
    const byWhat = isbnChanged ? 'its ISBN' : 'its Open Library ID';
    ask({
      title: `${removing ? 'Remove' : 'Change'} ${what}?`,
      message: `Stoddle finds this book by ${byWhat}, so its cover and details may change. Your reading, dates and notes stay as they are.`,
      action: wearsCover
        ? {
            title: 'Change and find a cover',
            onPress: () => {
              save(true).catch(() => {});
            },
          }
        : {
            title: `${removing ? 'Remove' : 'Change'} ${
              isbnChanged && !workChanged ? 'ISBN' : isbnChanged ? 'both' : 'ID'
            }`,
            onPress: () => {
              save(false).catch(() => {});
            },
          },
      more: wearsCover
        ? [
            {
              title: 'Change, keep the cover',
              onPress: () => {
                save(false).catch(() => {});
              },
            },
          ]
        : undefined,
    });
  }

  async function save(replaceCover: boolean) {
    if (!book) return;
    setBusy(true);
    setErrors([]);
    try {
      // The cover it wore stays in Your covers, as on the book view.
      if (cover !== undefined && savedCover)
        await useUnlocks.getState().keepWorn(book.id, savedCover);
      const result = await useLibrary.getState().editBook(
        book.id,
        {
          title,
          author,
          totalPages: Number(pages),
          binding: picked,
          ...(isbnChanged ? { isbn } : {}),
          ...(workChanged ? { olWork } : {}),
        },
        cover,
      );
      if (!result.ok) {
        setErrors(result.errors);
        return;
      }
      // A book never goes back to its binding (2026-12-16): with no other cover, this one stays.
      const kept = 'coverKept' in result && result.coverKept;
      // The new ISBN's or ID's details, editions and (if asked) cover come on their own, after
      // the page.
      if (lookupChanged)
        useLibrary
          .getState()
          .isbnChanged(book.id, replaceCover, !isbnChanged)
          .catch(error => console.warn('[isbn]', error));
      // A cover you photographed is your own copy's, and its front (1.2).
      if (photographed && cover && !book.stoddle) {
        await useLibrary.getState().setOwned(book.id, true);
        await useBookCopies.getState().setSide(book.id, 'front', cover);
      }
      if (kept) {
        setCover(undefined);
        online.setNote('No other cover found, so this one stays.');
        return;
      }
      navigation.goBack();
    } catch (e) {
      online.setNote(meshErrorText(e));
    } finally {
      setBusy(false);
    }
  }

  const footer =
    [
      ...errors.map(e => ERROR_TEXT[e]),
      linked
        ? 'Changes are for your copy. Your circles keep the book as their admins set it.'
        : null,
      sharedIsbn ? 'Another book on your shelf has this ISBN.' : null,
    ]
      .filter(Boolean)
      .join('\n') || null;

  const worn = {
    binding,
    size: 'title',
    title: title.trim() || undefined,
    image: shownCover,
  } as const;
  const coverNow =
    book.borrowed || wears ? (
      <MyCover bookId={book.id} {...worn} />
    ) : (
      <BookCover {...worn} />
    );

  return (
    <EdgeBack
      style={styles.page}
      testID="edit-book"
      onBack={leave}
      onAccessibilityEscape={() => navigation.goBack()}
    >
      <EditBookBar
        onBack={leave}
        save={{ disabled: !changed || busy, onPress: trySave }}
      />
      <KeyboardAwareScrollView
        {...mistScroll}
        style={styles.scroll}
        contentContainerStyle={[styles.content, { paddingBottom: dialPad }]}
        keyboardShouldPersistTaps="handled"
        bottomOffset={spacing.lg}
      >
        <View
          style={[styles.top, stacked && styles.topStacked]}
          testID="edit-book-top"
        >
          {book.borrowed ? (
            coverNow
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Change cover"
              onPress={() => setChoosing(true)}
              testID="edit-cover"
            >
              {coverNow}
            </Pressable>
          )}
          <View
            style={stacked ? styles.wordsStacked : styles.words}
            testID="edit-book-words"
          >
            {title.trim() ? (
              <Text
                style={[styles.bookTitle, stacked && styles.centred]}
                numberOfLines={stacked ? undefined : 3}
              >
                {title.trim()}
              </Text>
            ) : null}
            {author.trim() ? (
              <Text
                style={[styles.author, stacked && styles.centred]}
                numberOfLines={stacked ? undefined : 2}
                testID="edit-book-author"
              >
                {author.trim()}
              </Text>
            ) : null}
            {book.borrowed ? (
              <Text style={[styles.note, stacked && styles.centred]}>
                It keeps the cover of the copy you borrowed.
              </Text>
            ) : (
              <Pressable
                accessibilityRole="button"
                onPress={() => setChoosing(true)}
                hitSlop={spacing.sm}
                style={styles.changeCover}
              >
                <Text style={styles.changeCoverText}>
                  {online.finding ? 'Asking Open Library…' : 'Change cover'}
                </Text>
              </Pressable>
            )}
            {(noCovers || online.note) && (
              <Text style={[styles.note, stacked && styles.centred]}>
                {noCovers
                  ? 'Open Library has no cover for that title.'
                  : online.note}
              </Text>
            )}
          </View>
        </View>

        {showBindings && (
          <Group header="Binding" footer={bindings[binding].label}>
            <BindingPicker value={binding} onChange={setPicked} />
          </Group>
        )}

        <Group
          header="Book"
          footer={footer}
          footerTone={errors.length > 0 ? 'danger' : 'muted'}
        >
          <TextRow label="Title" value={title} onChangeText={setTitle} />
          <TextRow
            label="Author"
            value={author}
            onChangeText={setAuthor}
            autoCapitalize="words"
          />
          <TextRow
            ref={pagesRef}
            label="Pages"
            placeholder={book.status === 'reading' ? '320' : 'Not known yet'}
            value={pages}
            onChangeText={text => setPages(text.replace(/[^0-9]/g, ''))}
            keyboardType="number-pad"
            right={
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Scan the last page"
                hitSlop={10}
                onPress={() =>
                  scan({
                    bookId: book.id,
                    what: 'total',
                    page: 0,
                    // Into the field; Save checks it against the pages already logged.
                    onNumber: last => setPages(String(last)),
                    onType: () => pagesRef.current?.focus(),
                  })
                }
              >
                <CameraIcon color={colors.buckram} size={sizes.rowIcon} />
              </Pressable>
            }
          />
          <TextRow
            label="ISBN"
            placeholder="Not known"
            value={isbn}
            onChangeText={text => setIsbn(text.replace(/[^0-9Xx -]/g, ''))}
            autoCapitalize="characters"
            autoCorrect={false}
            keyboardType="numbers-and-punctuation"
            testID="edit-isbn"
          />
          <TextRow
            label="Open Library ID"
            placeholder="Not known"
            value={olWork}
            onChangeText={setOlWork}
            autoCapitalize="characters"
            autoCorrect={false}
            keyboardType="url"
            testID="edit-ol-work"
          />
        </Group>

        {book.joined && book.joined.length > 0 ? (
          <Group header={`Joined from ${book.joined.length + 1} copies`}>
            {[
              {
                isbn: savedIsbn || null,
                pages: book.totalPages,
                which: 'yours',
              },
              ...book.joined.map(({ isbn: code, pages: long, joinedAt }) => ({
                isbn: code,
                pages: long,
                which: `joined ${joinedOn(joinedAt)}`,
              })),
            ].map((copy, i) => (
              <Row
                key={i}
                title={copy.isbn ? `ISBN ${copy.isbn}` : 'No ISBN'}
                subtitle={[
                  copy.pages > 0 ? `${copy.pages} pages` : null,
                  copy.which,
                ]
                  .filter(Boolean)
                  .join(' · ')}
                left={
                  <BarcodeIcon color={colors.buckram} size={sizes.rowIcon} />
                }
              />
            ))}
          </Group>
        ) : null}

        {sheet}
        {scanSheet}

        <ActionSheet
          visible={choosing}
          title="Change cover"
          top={menuTop}
          actions={coverChoices}
          onClose={() => setChoosing(false)}
          // The camera, the photo picker and Open Library's list each open once this sheet has gone.
          onDismissed={() => {
            const run = afterChoose.current;
            afterChoose.current = null;
            run?.();
          }}
        />

        <ActionSheet
          visible={withCovers.length > 0}
          title="Pick a cover"
          top={menuTop}
          actions={withCovers.map(found => ({
            ...resultRow(found),
            Icon: PrintBookIcon,
            onPress: () => {
              pick(found).catch(() => {});
            },
          }))}
          onClose={online.close}
        />
      </KeyboardAwareScrollView>
    </EdgeBack>
  );
}

const useStyles = makeStyles((colors, type) => ({
  // Opened as a see-through modal: the page paints its own paper, top to bottom.
  page: { flex: 1, backgroundColor: colors.paper },
  bar: { backgroundColor: colors.paper, paddingHorizontal: spacing.md },
  barRow: {
    minHeight: sizes.minTap,
    flexDirection: 'row',
    alignItems: 'center',
  },
  // Centred across the whole bar, as the stack headers' titles are; Back sits over it on the left.
  title: {
    ...type.navTitle,
    color: colors.ink,
    position: 'absolute',
    left: sizes.minTap + spacing.sm,
    right: sizes.minTap + spacing.sm,
    textAlign: 'center',
  },
  scroll: { flex: 1, backgroundColor: colors.paper },
  content: { padding: spacing.md, gap: spacing.lg },
  // Save sits at the bar's trailing edge, as in Apple's edit screens.
  barEnd: { marginLeft: 'auto' },
  // As in the Edit menu, the cover stands at the left of the book's words.
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: spacing.sm,
    gap: spacing.md,
  },
  topStacked: { flexDirection: 'column' },
  words: { flex: 1 },
  wordsStacked: { alignSelf: 'stretch', alignItems: 'center' },
  centred: { textAlign: 'center' },
  bookTitle: { ...type.headline, color: colors.ink },
  author: { ...type.subhead, color: colors.faded },
  changeCover: { minHeight: sizes.minTap, justifyContent: 'center' },
  changeCoverText: { ...type.body, color: colors.buckram },
  note: { ...type.footnote, color: colors.faded },
}));
