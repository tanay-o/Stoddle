// SPDX-License-Identifier: AGPL-3.0-or-later
import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { ComponentRef } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { TextInput } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { BINDING_NAMES, bindingForTitle } from '../../domain/bindings';
import type { BindingName } from '../../domain/bindings';
import { readingWindow } from '../../domain/readingWindow';
import { validateCircleInput } from '../../domain/validate';
import type { CircleInput, CircleInputError } from '../../domain/validate';
import { MAIN_BOOK } from '../../domain/circleBooks';
import { useCirclePhotos } from '../../stores/circlePhotos';
import { useCircles } from '../../stores/circles';
import { useLibrary } from '../../stores/library';
import { backgroundById } from '../../domain/circleBackground';
import { BookCover } from '../../ui/BookCover';
import { SegmentedControl } from '../../ui/SegmentedControl';
import { BackgroundPicker } from '../circle/BackgroundPicker';
import { useSharePhotos } from '../circle/sharePhotos';
import { ShelfBookGroup, useShelfMatch } from '../circle/shelfBook';
import { printedIsbn } from '../log/AddBookScreen';
import { PaintingPlacer } from '../circle/PaintingPlacer';
import { DEFAULT_PLACE } from '../../domain/paintingPlace';
import type { PaintingPlace } from '../../domain/paintingPlace';
import { Button } from '../../ui/Button';
import { DateRow, TextRow } from '../../ui/FormRows';
import { daysToRead, isoFromDate } from '../../ui/format';
import { Group } from '../../ui/Group';
import { bindings, makeStyles, radius, sizes, spacing } from '../../ui/theme';
import { meshErrorText } from '../meshErrorText';
import type { CirclesParams } from '../circles/CirclesNavigator';
import { useDialInset } from '../../ui/dialInset';
import { useMistScroll } from '../../ui/mistScroll';

type Props = NativeStackScreenProps<CirclesParams, 'CreateCircle'>;

const ERROR_TEXT: Record<CircleInputError, string> = {
  NAME_REQUIRED: 'Give the circle a name.',
  TITLE_REQUIRED: 'Add the title first.',
  PAGES_NOT_POSITIVE: 'Total pages needs a whole number, 1 or more.',
  ISBN_INVALID: "That ISBN doesn't look right. Check it, or leave it empty.",
  PAGES_BELOW_LOGGED:
    "You've read further than that in your copy, so the total can't be lower.",
  DATE_INVALID: 'Pick a start date and a finish date.',
  FINISH_BEFORE_START: "The finish date can't be before the start date.",
};

const SECTION: Record<CircleInputError, 'circle' | 'book' | 'schedule'> = {
  NAME_REQUIRED: 'circle',
  TITLE_REQUIRED: 'book',
  PAGES_NOT_POSITIVE: 'book',
  ISBN_INVALID: 'book',
  PAGES_BELOW_LOGGED: 'book',
  DATE_INVALID: 'schedule',
  FINISH_BEFORE_START: 'schedule',
};

type OpenPicker = 'start' | 'finish' | null;

export function CreateCircleScreen({ navigation, route }: Props) {
  const styles = useStyles();
  // The dial floats over the screen: the content ends above it.
  const dialPad = useDialInset();
  const mistScroll = useMistScroll();
  const createCircle = useCircles(state => state.createCircle);
  const openCircle = useCircles(state => state.openCircle);
  const today = useMemo(() => isoFromDate(new Date()), []);
  const [name, setName] = useState('');
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [isbn, setIsbn] = useState('');
  const [pages, setPages] = useState('');
  /** The library book picked from your shelf (1.1). */
  const [shelfBookId, setShelfBookId] = useState<string | null>(null);
  const { match, sheet } = useShelfMatch();
  const { askShare, sheet: shareSheet } = useSharePhotos();
  const [startDate, setStartDate] = useState(today);
  const [targetFinish, setTargetFinish] = useState('');
  // Until the admin picks, the title's own binding is selected and follows the title.
  const [picked, setPicked] = useState<BindingName | null>(null);
  /** A circle with a book to read, or one for chat and meetups only (0.11.0). */
  const [kind, setKind] = useState<'book' | 'chat'>('book');
  const [background, setBackground] = useState<number | null>(null);
  const [backgroundPlace, setBackgroundPlace] =
    useState<PaintingPlace>(DEFAULT_PLACE);
  const binding = picked ?? bindingForTitle(kind === 'chat' ? name : title);
  const [picker, setPicker] = useState<OpenPicker>(null);
  const [errors, setErrors] = useState<CircleInputError[]>([]);
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const titleRef = useRef<ComponentRef<typeof TextInput>>(null);
  const authorRef = useRef<ComponentRef<typeof TextInput>>(null);
  const isbnRef = useRef<ComponentRef<typeof TextInput>>(null);
  const pagesRef = useRef<ComponentRef<typeof TextInput>>(null);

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

  function clearShelfBook() {
    setShelfBookId(null);
    setTitle('');
    setAuthor('');
    setIsbn('');
    setPages('');
  }

  const footerFor = (section: 'circle' | 'book' | 'schedule') =>
    errors
      .filter(e => SECTION[e] === section)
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
    const input: CircleInput = {
      name,
      title,
      author,
      ...(isbn.trim() ? { isbn: isbn.trim() } : {}),
      totalPages: Number(pages),
      startDate,
      targetFinish,
      binding: picked ?? undefined,
      noBook: kind === 'chat' ? true : undefined,
      background: background ?? undefined,
      backgroundPlace: background === null ? undefined : backgroundPlace,
    };
    // Nothing is asked about a form that isn't ready: creating it says what is missing.
    if (input.noBook || validateCircleInput(input).length > 0) {
      create(input);
      return;
    }
    setPicker(null);
    match(
      {
        circleId: null,
        book: input,
        picked: shelfBookId,
        askReread: true,
      },
      choice =>
        askShare(choice.libraryBookId, name.trim(), share =>
          create({ ...input, ...choice }, share ? choice.libraryBookId : null),
        ),
    );
  }

  async function create(input: CircleInput, photosOf: string | null = null) {
    setBusy(true);
    setErrors([]);
    setFailure(null);
    setPicker(null);
    try {
      const result = await createCircle(input);
      if (result.ok) {
        if (photosOf)
          await useCirclePhotos
            .getState()
            .share(result.id, MAIN_BOOK, photosOf)
            .catch(error => console.warn('[circle] photos', error));
        // Straight into the new circle, leaving Home behind it.
        openCircle(result.id);
        navigation.replace('CircleHome');
      } else setErrors(result.errors);
    } catch (e) {
      setFailure(meshErrorText(e));
    } finally {
      setBusy(false);
    }
  }

  const scheduleErrors = footerFor('schedule');

  return (
    <KeyboardAwareScrollView
      {...mistScroll}
      style={styles.scroll}
      contentContainerStyle={[styles.content, { paddingBottom: dialPad }]}
      keyboardShouldPersistTaps="handled"
      bottomOffset={spacing.lg}
    >
      <Group
        header="Circle name"
        footer={footerFor('circle')}
        footerTone="danger"
      >
        <TextRow
          label="Name"
          placeholder="Thursday book club"
          value={name}
          onChangeText={setName}
          returnKeyType={kind === 'book' ? 'next' : 'done'}
          onSubmitEditing={() => {
            if (kind === 'book') titleRef.current?.focus();
          }}
          submitBehavior={kind === 'book' ? 'submit' : 'blurAndSubmit'}
        />
      </Group>

      <SegmentedControl
        options={[
          { value: 'book', label: 'Read a book' },
          { value: 'chat', label: 'Chat only' },
        ]}
        value={kind}
        onChange={value => {
          setKind(value);
          setErrors([]);
        }}
      />
      {kind === 'chat' ? (
        <Text style={styles.chatNote}>
          A place to talk and meet. Add a book whenever you like.
        </Text>
      ) : null}

      {kind === 'book' ? (
        <>
          <ShelfBookGroup
            bookId={shelfBookId}
            onChoose={() =>
              navigation.navigate('PickShelfBook', { returnTo: 'CreateCircle' })
            }
            onClear={clearShelfBook}
          />
          <Group header="Book" footer={footerFor('book')} footerTone="danger">
            <TextRow
              ref={titleRef}
              label="Title"
              placeholder="Title"
              value={title}
              onChangeText={retype(setTitle)}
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
              onChangeText={text =>
                retype(setIsbn)(text.replace(/[^0-9Xx-]/g, ''))
              }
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
        </>
      ) : null}

      <Group
        header="Background"
        footer={
          background === null
            ? 'The circle wears its binding.'
            : (() => {
                const b = backgroundById(background);
                return b ? `${b.title}, ${b.artist}, ${b.year}` : null;
              })()
        }
      >
        <BackgroundPicker
          value={background}
          onChange={id => {
            setBackground(id);
            setBackgroundPlace(DEFAULT_PLACE);
          }}
        />
        {background !== null && backgroundById(background) ? (
          <PaintingPlacer
            id={background}
            name={name.trim() || 'Your circle'}
            place={backgroundPlace}
            onPlace={setBackgroundPlace}
          />
        ) : null}
      </Group>

      <Group
        header="Binding"
        footer={failure ?? bindings[binding].label}
        footerTone={failure ? 'danger' : 'muted'}
      >
        <View style={styles.bindings} accessibilityRole="radiogroup">
          {BINDING_NAMES.map(option => (
            <Pressable
              key={option}
              accessibilityRole="radio"
              accessibilityLabel={bindings[option].label}
              accessibilityState={{ selected: option === binding }}
              hitSlop={4}
              onPress={() => setPicked(option)}
              style={[
                styles.binding,
                option === binding && styles.bindingPicked,
              ]}
            >
              <BookCover binding={option} size="pick" />
            </Pressable>
          ))}
        </View>
      </Group>

      <View style={styles.submit}>
        <Button title="Create circle" busy={busy} onPress={submit} />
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
  chatNote: {
    ...type.footnote,
    color: colors.faded,
    textAlign: 'center',
    marginTop: -spacing.sm,
  },
  bindings: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
    minHeight: sizes.minTap,
  },
  binding: {
    padding: 3,
    borderWidth: 2,
    borderColor: colors.none,
    borderRadius: radius.sm + 3,
  },
  bindingPicked: { borderColor: colors.buckram },
}));
