// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Admins add another book for the circle to read, with its own schedule and binding, or edit one
 * of its books (`bookId`). An edit keeps everyone's logs of the book. Members who aren't admins
 * suggest one here (`suggest`), and an admin changes a suggestion before adding it (`suggestionId`).
 */
import React, {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ComponentRef } from 'react';
import { Text, View } from 'react-native';
import type { TextInput } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { bindingForTitle } from '../../domain/bindings';
import type { BindingName } from '../../domain/bindings';
import { readingWindow } from '../../domain/readingWindow';
import { validateCircleBook } from '../../domain/validate';
import type { CircleBookInput } from '../../domain/validate';
import { sidesLine } from '../../domain/bookCopy';
import { MAX_WAITING } from '../../domain/bookSuggestions';
import type { SuggestError } from '../../domain/bookSuggestions';
import { shortAddress } from '../../domain/docs';
import { useCircle } from '../../stores/circle';
import { shareableSides, useCirclePhotos } from '../../stores/circlePhotos';
import { useIdentity } from '../../stores/identity';
import { useLibrary } from '../../stores/library';
import { addSuggestion, suggestBook } from '../../stores/suggestions';
import { Button } from '../../ui/Button';
import { DateRow, TextRow } from '../../ui/FormRows';
import { printedIsbn } from '../log/AddBookScreen';
import { daysToRead, isoFromDate } from '../../ui/format';
import { Group, Row } from '../../ui/Group';
import { BindingPicker } from '../../ui/BindingPicker';
import { bindings, makeStyles, spacing } from '../../ui/theme';
import type { CirclesParams } from '../circles/CirclesNavigator';
import { PersonAvatar } from '../PersonAvatar';
import { useSharePhotos } from './sharePhotos';
import { SuggestedLook, useOwnCopy } from './SuggestedLook';
import { ShelfBookGroup, useShelfMatch } from './shelfBook';
import { meshErrorText } from '../meshErrorText';
import { useDialInset } from '../../ui/dialInset';
import { useMistScroll } from '../../ui/mistScroll';

type Props = NativeStackScreenProps<CirclesParams, 'AddCircleBook'>;

const ERROR_TEXT: Partial<Record<SuggestError, string>> = {
  TITLE_REQUIRED: 'Add the title first.',
  PAGES_NOT_POSITIVE: 'Total pages needs a whole number, 1 or more.',
  PAGES_BELOW_LOGGED:
    "Someone has read further than that already, so the total can't be lower.",
  ISBN_INVALID: "That ISBN doesn't look right. Check it, or leave it empty.",
  DATE_INVALID: 'Pick a start date and a finish date.',
  FINISH_BEFORE_START: "The finish date can't be before the start date.",
  ALREADY_HERE: 'The circle has this book already.',
  ALREADY_SUGGESTED: 'Someone suggested this book already. It waits for an admin.',
  TOO_MANY: 'You have three books waiting. Withdraw one to suggest another.',
};

const SCHEDULE: SuggestError[] = ['DATE_INVALID', 'FINISH_BEFORE_START'];

type OpenPicker = 'start' | 'finish' | null;

export function AddCircleBookScreen({ navigation, route }: Props) {
  const styles = useStyles();
  // The dial floats over the screen: the content ends above it.
  const dialPad = useDialInset();
  const mistScroll = useMistScroll();
  const addBook = useCircle(state => state.addBook);
  const editBook = useCircle(state => state.editBook);
  const circleId = useCircle(state => state.circleId);
  const circleName = useCircle(state => state.name);
  const editing = useCircle(state =>
    state.books.find(b => b.id === route.params?.bookId),
  );
  const suggesting = route.params?.suggest === true;
  const me = useIdentity(state => state.address);
  /** As it was when the form opened: its suggester may take it back meanwhile. */
  const [suggestion] = useState(() =>
    useCircle
      .getState()
      .suggestions.find(s => s.id === route.params?.suggestionId),
  );
  const waiting = useCircle(
    state =>
      state.suggestions.filter(s => s.by === me && s.state === 'waiting')
        .length,
  );
  /** Full when the form opened, so the third one sent doesn't swap the form for the note. */
  const [full] = useState(suggesting && waiting >= MAX_WAITING);
  const filled = editing ?? suggestion;
  const today = useMemo(() => isoFromDate(new Date()), []);
  const [title, setTitle] = useState(filled?.book.title ?? '');
  const [author, setAuthor] = useState(filled?.book.author ?? '');
  const [isbn, setIsbn] = useState(
    filled?.book.isbn ? printedIsbn(filled.book.isbn) : '',
  );
  const [pages, setPages] = useState(
    filled ? String(filled.book.totalPages) : '',
  );
  /** The library book picked from your shelf (1.1). */
  const [shelfBookId, setShelfBookId] = useState<string | null>(null);
  const ownCopy = useOwnCopy(suggesting ? shelfBookId : null);
  /** The photos that go with a suggestion of the reader's own copy. */
  const photos = shareableSides(ownCopy).map(({ side }) => side);
  const { match, sheet } = useShelfMatch();
  const { askShare, sheet: shareSheet } = useSharePhotos();
  const [startDate, setStartDate] = useState(filled?.book.startDate ?? today);
  const [targetFinish, setTargetFinish] = useState(
    filled?.book.targetFinish ?? '',
  );
  const [picked, setPicked] = useState<BindingName | null>(
    editing?.binding ?? null,
  );
  const binding = picked ?? bindingForTitle(title);
  const [picker, setPicker] = useState<OpenPicker>(null);
  const [errors, setErrors] = useState<SuggestError[]>([]);
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const authorRef = useRef<ComponentRef<typeof TextInput>>(null);
  const pagesRef = useRef<ComponentRef<typeof TextInput>>(null);
  const isbnRef = useRef<ComponentRef<typeof TextInput>>(null);

  useLayoutEffect(() => {
    if (editing) navigation.setOptions({ title: 'Edit book' });
    else if (suggesting) navigation.setOptions({ title: 'Suggest a book' });
  }, [navigation, editing, suggesting]);

  // A book picked from your shelf fills the form (1.1).
  const askedShelfBook = route.params?.shelfBookId;
  useEffect(() => {
    if (!askedShelfBook) return;
    navigation.setParams({ shelfBookId: undefined });
    const book = useLibrary.getState().books.find(b => b.id === askedShelfBook);
    if (!book) return;
    setShelfBookId(book.id);
    setTitle(book.title);
    setAuthor(book.author);
    setIsbn(book.isbn ? printedIsbn(book.isbn) : '');
    setPages(book.totalPages > 0 ? String(book.totalPages) : '');
    setErrors([]);
  }, [askedShelfBook, navigation]);

  /** Another title, author or ISBN is another book, so it is no longer the one picked. */
  const retype = (set: (text: string) => void) => (text: string) => {
    setShelfBookId(null);
    set(text);
  };

  function chooseFromShelf() {
    navigation.navigate('PickShelfBook', {
      returnTo: 'AddCircleBook',
      circleId: circleId ?? undefined,
    });
  }

  function clearShelfBook() {
    setShelfBookId(null);
    setTitle('');
    setAuthor('');
    setIsbn('');
    setPages('');
  }

  const bookErrors =
    errors
      .filter(e => !SCHEDULE.includes(e))
      .map(e => ERROR_TEXT[e])
      .join('\n') || null;
  const scheduleErrors =
    errors
      .filter(e => SCHEDULE.includes(e))
      .map(e => ERROR_TEXT[e])
      .join('\n') || null;
  const scheduleNote =
    startDate && targetFinish && targetFinish >= startDate
      ? daysToRead(readingWindow(startDate, targetFinish, startDate).totalDays)
      : null;

  function toggle(which: Exclude<OpenPicker, null>) {
    setPicker(open => (open === which ? null : which));
  }

  function changeStart(value: string) {
    setStartDate(value);
    if (targetFinish && targetFinish < value) setTargetFinish(value);
  }

  function submit() {
    const input: CircleBookInput = {
      title,
      author,
      ...(isbn.trim() ? { isbn: isbn.trim() } : {}),
      totalPages: Number(pages),
      startDate,
      targetFinish,
      binding: picked ?? undefined,
    };
    if (suggesting) {
      save({ ...input, libraryBookId: shelfBookId });
      return;
    }
    // Only a book picked from your shelf is linked to it here; others wait for "I'm reading this".
    if (editing || !shelfBookId || validateCircleBook(input).length > 0) {
      save(input);
      return;
    }
    setPicker(null);
    match(
      {
        circleId,
        book: input,
        picked: shelfBookId,
        askReread: startDate <= today,
      },
      choice =>
        askShare(
          choice.libraryBookId,
          useCircle.getState().name,
          share => save({ ...input, ...choice }, share),
        ),
    );
  }

  async function save(input: CircleBookInput, share = false) {
    setBusy(true);
    setErrors([]);
    setFailure(null);
    setPicker(null);
    try {
      const result = editing
        ? await editBook(editing.id, input)
        : suggesting
        ? await suggestBook(circleId ?? '', input)
        : suggestion
        ? await addSuggestion(
            circleId ?? '',
            suggestion.id,
            input,
            suggestion.by,
          )
        : await addBook(input);
      if (result.ok) {
        if (share && circleId && input.libraryBookId && 'id' in result)
          await useCirclePhotos
            .getState()
            .share(circleId, String(result.id), input.libraryBookId)
            .catch(error => console.warn('[circle] photos', error));
        navigation.goBack();
      }
      else setErrors(result.errors);
    } catch (e) {
      setFailure(meshErrorText(e));
    } finally {
      setBusy(false);
    }
  }

  if (full)
    return (
      <View style={[styles.full, { paddingBottom: dialPad }]}>
        <View style={styles.fullWords}>
          <Text style={styles.fullTitle} accessibilityRole="header">
            You have three books waiting
          </Text>
          <Text style={styles.quiet}>
            Withdraw one on the circle's page to suggest another, or wait until
            an admin has answered.
          </Text>
        </View>
        <Button
          title="Back to the circle"
          onPress={() => navigation.navigate('CircleInfo')}
        />
      </View>
    );

  const near = `the next time your phones are near each other.`;
  const everyone = `Everyone in ${circleName ?? 'the circle'} sees`;
  const bookFooter = suggesting
    ? [
        `${everyone} your suggestion ${near} It joins the circle when an admin adds it.`,
        photos.length > 0
          ? `Your photos go with it: ${sidesLine(photos).toLowerCase()}.`
          : null,
      ]
        .filter(Boolean)
        .join('\n')
    : `${everyone} ${
        editing ? 'the change' : 'it'
      } ${near} An ISBN helps their phones find the cover.`;

  return (
    <KeyboardAwareScrollView
      {...mistScroll}
      style={styles.scroll}
      contentContainerStyle={[styles.content, { paddingBottom: dialPad }]}
      keyboardShouldPersistTaps="handled"
      bottomOffset={spacing.lg}
    >
      {suggestion ? (
        <View style={styles.by}>
          <PersonAvatar
            address={suggestion.by}
            name={suggestion.name || shortAddress(suggestion.by)}
            size={32}
          />
          <Text style={[styles.quiet, styles.byText]}>
            Suggested by {suggestion.name || shortAddress(suggestion.by)}.
            Change what you like, then add it.
          </Text>
        </View>
      ) : null}
      {filled ? null : suggesting && shelfBookId ? (
        <>
          <SuggestedLook bookId={shelfBookId} copy={ownCopy} />
          <Group>
            <Row
              title="Choose another from your shelf"
              tone="accent"
              onPress={chooseFromShelf}
            />
            <Row
              title="Type a book in instead"
              tone="accent"
              onPress={clearShelfBook}
            />
          </Group>
        </>
      ) : (
        <ShelfBookGroup
          bookId={shelfBookId}
          onChoose={chooseFromShelf}
          onClear={clearShelfBook}
        />
      )}
      <Group
        header="Book"
        footer={
          bookErrors ?? bookFooter
        }
        footerTone={bookErrors ? 'danger' : 'muted'}
      >
        <TextRow
          label="Title"
          placeholder="Title"
          value={title}
          onChangeText={retype(setTitle)}
          autoFocus={!filled}
          returnKeyType="next"
          onSubmitEditing={() => authorRef.current?.focus()}
          submitBehavior="submit"
        />
        <TextRow
          ref={authorRef}
          label="Author"
          placeholder="Or its publisher, or none"
          value={author}
          onChangeText={retype(setAuthor)}
          autoCapitalize="words"
          returnKeyType="next"
          onSubmitEditing={() => isbnRef.current?.focus()}
          submitBehavior="submit"
        />
        <TextRow
          ref={isbnRef}
          label="ISBN"
          placeholder="Optional"
          value={isbn}
          onChangeText={text => retype(setIsbn)(text.replace(/[^0-9Xx-]/g, ''))}
          autoCapitalize="characters"
          autoCorrect={false}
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
        />
      </Group>

      <Group
        header="Reading dates"
        footer={scheduleErrors ?? scheduleNote}
        footerTone={scheduleErrors ? 'danger' : 'muted'}
      >
        <DateRow
          label="Start"
          value={startDate}
          onChange={changeStart}
          fallback={today}
          open={picker === 'start'}
          onToggle={() => toggle('start')}
        />
        <DateRow
          label="Finish by"
          value={targetFinish}
          onChange={setTargetFinish}
          minimumDate={startDate || undefined}
          fallback={startDate || today}
          open={picker === 'finish'}
          onToggle={() => toggle('finish')}
        />
      </Group>

      {suggesting ? (
        failure ? (
          <Text style={styles.failure} accessibilityLiveRegion="polite">
            {failure}
          </Text>
        ) : null
      ) : (
        <Group
          header="Binding"
          footer={failure ?? bindings[binding].label}
          footerTone={failure ? 'danger' : 'muted'}
        >
          <BindingPicker value={binding} onChange={setPicked} />
        </Group>
      )}

      <View style={styles.submit}>
        <Button
          title={editing ? 'Save' : suggesting ? 'Suggest' : 'Add book'}
          busy={busy}
          onPress={submit}
        />
      </View>
      {sheet}
      {shareSheet}
    </KeyboardAwareScrollView>
  );
}

const useStyles = makeStyles((colors, type) => ({
  scroll: { flex: 1, backgroundColor: colors.paper },
  content: { padding: spacing.md, gap: spacing.lg },
  submit: { marginTop: spacing.sm },
  by: { flexDirection: 'row', alignItems: 'center', gap: spacing.row },
  byText: { flex: 1 },
  quiet: { ...type.subhead, color: colors.faded },
  failure: { ...type.footnote, color: colors.danger },
  full: { flex: 1, backgroundColor: colors.paper, padding: spacing.md },
  fullWords: { flex: 1, justifyContent: 'center', gap: spacing.sm },
  fullTitle: { ...type.title2, color: colors.ink },
}));
