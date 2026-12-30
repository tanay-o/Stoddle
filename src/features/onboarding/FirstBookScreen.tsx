// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The book in the reader's hand (1.2, user-approved pictures 2026-12-26): scan its barcode, see it in
 * 3D, put it on Reading now, then photograph its sides if they like. Once the barcode is read the row
 * of steps goes, and the book has the page.
 *
 * Only one camera is ever alive. The scanner goes as soon as a barcode is read, before the page that
 * photographs a book can be opened, and that page is over this one until it closes. The 3D book has
 * flown off before then, so it isn't painted again under the camera with every photo.
 */
import React, {
  forwardRef,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import type { ComponentRef } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import type { TextInputProps } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { COPY_SIDES } from '../../domain/bookCopy';
import type { BookCopy, CopySide } from '../../domain/bookCopy';
import { titleBy, validateLibraryBook } from '../../domain/library';
import { useBookCopies, useBookCopy } from '../../stores/bookCopies';
import { ownCopy, shelveNew, shelveOwn } from '../../stores/firstBook';
import type { HeldBook } from '../../stores/firstBook';
import { useLibrary } from '../../stores/library';
import { haptics } from '../../ui/haptics';
import { CameraIcon, CheckIcon } from '../../ui/icons';
import { makeStyles, sizes, spacing, useColors } from '../../ui/theme';
import { useConfirm } from '../../ui/useConfirm';
import type { BookDraft } from '../log/LogNavigator';
import { ScanBook } from '../log/ScanBookScreen';
import { photographCopy } from '../scan/openBookPhoto';
import { FlyingBook } from './FlyingBook';
import type { OnboardingParams } from './OnboardingNavigator';
import { SetupPage } from './SetupPage';
import { useSetupNext } from './useSetupNext';

type Props = NativeStackScreenProps<OnboardingParams, 'FirstBook'>;

type Step =
  | { kind: 'scan' }
  | { kind: 'type'; draft: BookDraft }
  /** The book itself: found, then, with its id, on the shelf and being photographed. */
  | { kind: 'held'; held: HeldBook; id: string | null };

const SIDES: Record<CopySide, string> = {
  front: 'Front',
  spine: 'Spine',
  back: 'Back',
};
const TITLES = "That didn't work. Try again.";

/** Whether the reader has photographed this side; a front from a lookup hasn't been. */
const photographed = (copy: BookCopy | null, side: CopySide): boolean =>
  side === 'front' ? copy?.frontSource === 'photo' : Boolean(copy?.[side]);

export function FirstBookScreen({ navigation }: Props) {
  const goOn = useSetupNext('book');
  const { ask, sheet } = useConfirm();
  const [step, setStep] = useState<Step>({ kind: 'scan' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);

  const go = (next: Step) => {
    setError(null);
    setStep(next);
  };

  /** What the scanner read: shown when it is whole, else its form with what is known. */
  function take(draft: BookDraft) {
    const { title, author, totalPages, isbn, cover, lookedUp } = draft;
    if (title && author && totalPages)
      go({
        kind: 'held',
        id: null,
        held: {
          title,
          author,
          totalPages,
          ...(isbn ? { isbn } : {}),
          ...(cover ? { cover } : {}),
          ...(lookedUp ? { lookedUp } : {}),
        },
      });
    else go({ kind: 'type', draft });
  }

  async function shelve(held: HeldBook, job: () => Promise<string | null>) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const id = await job();
      if (!live.current) return;
      if (id === null) setError(TITLES);
      else {
        haptics.saved();
        go({ kind: 'held', held, id });
      }
    } catch (e) {
      console.warn('[setup]', e);
      if (live.current) setError(TITLES);
    } finally {
      if (live.current) setBusy(false);
    }
  }

  function put(held: HeldBook) {
    const mine = ownCopy(held);
    if (!mine) shelve(held, () => shelveNew(held));
    else if (mine.kind === 'same')
      shelve(held, () => shelveOwn(mine.book, held));
    else
      ask({
        title: 'Is this the book on your shelf?',
        message: `${titleBy(mine.book)} is there already, maybe as another edition.`,
        action: {
          title: 'Use my copy',
          onPress: () => {
            shelve(held, () => shelveOwn(mine.book, held));
          },
        },
        more: [
          {
            title: 'Add as a new book',
            onPress: () => {
              shelve(held, () => shelveNew(held));
            },
          },
        ],
        afterClose: true,
      });
  }

  const back = () => navigation.goBack();
  if (step.kind === 'held')
    return (
      <>
        <HeldPage
          held={step.held}
          id={step.id}
          busy={busy}
          error={error}
          onPut={() => put(step.held)}
          onAnother={() => go({ kind: 'scan' })}
          onNext={goOn}
        />
        {sheet}
      </>
    );
  if (step.kind === 'type')
    return (
      <>
        <TypeIt
          draft={step.draft}
          busy={busy}
          error={error}
          onBack={() => go({ kind: 'scan' })}
          onPut={put}
          onSkip={goOn}
        />
        {sheet}
      </>
    );
  return (
    <SetupPage
      fill
      page="book"
      title="Pick up the book you're reading."
      onBack={back}
      next="No book here"
      quiet
      onNext={goOn}
      skip="Type it in"
      onSkip={() => go({ kind: 'type', draft: {} })}
    >
      <ScanBook bare onDraft={take} />
    </SetupPage>
  );
}

/** Its title, author and pages, when no lookup filled them in. */
function TypeIt({
  draft,
  busy,
  error,
  onBack,
  onPut,
  onSkip,
}: {
  draft: BookDraft;
  busy: boolean;
  error: string | null;
  onBack: () => void;
  onPut: (held: HeldBook) => void;
  onSkip: () => void;
}) {
  const [title, setTitle] = useState(draft.title ?? '');
  const [author, setAuthor] = useState(draft.author ?? '');
  const [pages, setPages] = useState(
    draft.totalPages ? String(draft.totalPages) : '',
  );
  const authorRef = useRef<ComponentRef<typeof TextInput>>(null);
  const pagesRef = useRef<ComponentRef<typeof TextInput>>(null);
  const held: HeldBook = {
    title: title.trim(),
    author: author.trim(),
    totalPages: Number(pages),
    ...(draft.isbn ? { isbn: draft.isbn } : {}),
    ...(draft.cover ? { cover: draft.cover } : {}),
    ...(draft.lookedUp ? { lookedUp: true } : {}),
  };
  const whole = validateLibraryBook(held).length === 0;
  const put = () => {
    if (whole && !busy) onPut(held);
  };
  return (
    <SetupPage
      page="book"
      title="Which book is it?"
      line={
        draft.title
          ? 'Fill in what is missing.'
          : draft.note ?? "Fill it in, and it's on your shelf."
      }
      onBack={onBack}
      backDisabled={busy}
      next="Put it on my shelf"
      nextDisabled={!whole}
      busy={busy}
      onNext={put}
      skip="No book here"
      onSkip={onSkip}
      note={error}
    >
      <Line
        label="Title"
        placeholder="What it is called"
        value={title}
        onChangeText={setTitle}
        returnKeyType="next"
        onSubmitEditing={() => authorRef.current?.focus()}
        submitBehavior="submit"
      />
      <Line
        ref={authorRef}
        label="Author"
        placeholder="Who wrote or published it"
        value={author}
        onChangeText={setAuthor}
        autoCapitalize="words"
        returnKeyType="next"
        onSubmitEditing={() => pagesRef.current?.focus()}
        submitBehavior="submit"
      />
      <Line
        ref={pagesRef}
        label="Pages"
        placeholder="How many"
        value={pages}
        onChangeText={text => setPages(text.replace(/[^0-9]/g, ''))}
        keyboardType="number-pad"
        returnKeyType="done"
        onSubmitEditing={put}
      />
    </SetupPage>
  );
}

/** One thing to fill in: its name over it, and a line under it. */
const Line = forwardRef<
  ComponentRef<typeof TextInput>,
  Omit<TextInputProps, 'style'> & { label: string }
>(function LineInput({ label, ...input }, ref) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <View style={styles.line}>
      <Text style={styles.lineLabel}>{label}</Text>
      <TextInput
        ref={ref}
        accessibilityLabel={label}
        placeholderTextColor={colors.faint}
        selectionColor={colors.buckram}
        style={styles.lineInput}
        {...input}
      />
    </View>
  );
});

/**
 * The book, from the moment it is read to its photos: one 3D book the whole way. It flies off before
 * the camera opens or the page changes, and back in with what was photographed. Once it is on the
 * shelf there is no way back.
 */
function HeldPage({
  held,
  id,
  busy,
  error: shelfError,
  onPut,
  onAnother,
  onNext,
}: {
  held: HeldBook;
  /** Its id once it is on the shelf. */
  id: string | null;
  busy: boolean;
  error: string | null;
  onPut: () => void;
  onAnother: () => void;
  onNext: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const cover = useLibrary(state => (id ? state.covers[id] : undefined));
  const copy = useBookCopy(id ?? '');
  const [error, setError] = useState<string | null>(null);
  /** Where the book is: on the page, on its way off, or put away while the camera has the phone. */
  const [place, setPlace] = useState<'here' | 'leaving' | 'away'>('here');
  const after = useRef<() => void>(() => {});
  const missing = COPY_SIDES.filter(side => !photographed(copy, side));
  const first = missing[0];

  // Back from the next page: the book comes in again.
  useFocusEffect(
    useCallback(() => {
      setPlace(now => (now === 'away' ? 'here' : now));
    }, []),
  );

  /** Sends it off the page, then goes on. A second tap meanwhile does nothing. */
  function leave(then: () => void) {
    if (place !== 'here') return;
    after.current = then;
    setPlace('leaving');
  }

  async function photograph(take: readonly CopySide[]) {
    if (!id) return;
    setError(null);
    try {
      const have: Partial<Record<CopySide, string>> = {};
      for (const side of COPY_SIDES) {
        const image = copy?.[side];
        if (image) have[side] = image;
      }
      await photographCopy({
        source: 'camera',
        take,
        have,
        pages: held.totalPages,
        onPhoto: async (side, image) => {
          // A copy in your hand is yours: only an owned book is shown in 3D.
          if (!useLibrary.getState().books.find(b => b.id === id)?.owned)
            await useLibrary.getState().setOwned(id, true);
          await useBookCopies.getState().setSide(id, side, image);
        },
      });
    } catch (e) {
      console.warn('[setup]', e);
      setError("That photo didn't work. Try again.");
    } finally {
      setPlace('here');
    }
  }
  const camera = (take: readonly CopySide[]) =>
    leave(() => {
      photograph(take);
    });
  const another = () => leave(onAnother);
  const next = () => leave(onNext);

  return (
    <SetupPage
      fill
      title={id ? 'Make it yours.' : 'There it is.'}
      line={id ? 'Three photos, and this copy is on your shelf.' : null}
      onBack={id ? undefined : another}
      backDisabled={busy}
      next={
        !id
          ? 'Put it on my shelf'
          : first
          ? `Photograph the ${SIDES[first].toLowerCase()}`
          : 'Next'
      }
      busy={busy}
      onNext={() => {
        if (!id) {
          if (place === 'here') onPut();
        } else if (first) camera(missing);
        else next();
      }}
      skip={
        !id
          ? 'Not this one'
          : !first
          ? undefined
          : missing.length < COPY_SIDES.length
          ? "That's enough"
          : 'Not now'
      }
      onSkip={id ? next : another}
      note={shelfError ?? error}
    >
      <View style={styles.stage}>
        {place === 'away' ? null : (
          <FlyingBook
            title={held.title}
            author={held.author}
            pages={held.totalPages}
            front={copy?.front ?? held.cover ?? cover ?? null}
            spine={copy?.spine ?? null}
            back={copy?.back ?? null}
            seed={held.isbn ?? held.title}
            here={place === 'here'}
            onGone={() => {
              setPlace('away');
              after.current();
            }}
          />
        )}
      </View>
      {id ? (
        <View style={styles.sides}>
          {COPY_SIDES.map(side => {
            const done = photographed(copy, side);
            return (
              <Pressable
                key={side}
                accessibilityRole="button"
                accessibilityLabel={
                  done
                    ? `${SIDES[side]}, photograph it again`
                    : `${SIDES[side]}, not photographed yet`
                }
                onPress={() => camera([side])}
                style={styles.side}
              >
                <View
                  style={[
                    styles.round,
                    side === first && styles.roundNow,
                    done && styles.roundDone,
                  ]}
                >
                  {done ? (
                    <CheckIcon
                      color={colors.onAccent}
                      size={sizes.searchIcon}
                    />
                  ) : side === first ? (
                    <CameraIcon
                      color={colors.buckram}
                      size={sizes.searchIcon}
                    />
                  ) : null}
                </View>
                <Text style={styles.sideName} maxFontSizeMultiplier={1.4}>
                  {SIDES[side]}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : (
        <View style={styles.words}>
          <Text style={styles.bookTitle} numberOfLines={2}>
            {held.title}
          </Text>
          <Text style={styles.author} numberOfLines={1}>
            {[held.author, `${held.totalPages} pages`]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        </View>
      )}
    </SetupPage>
  );
}

const useStyles = makeStyles((colors, type) => ({
  line: { borderBottomWidth: 1, borderBottomColor: colors.rule },
  lineLabel: { ...type.subhead, color: colors.faded },
  lineInput: {
    ...type.title3,
    // Its own line height would cut the letters off on Android.
    lineHeight: undefined,
    color: colors.ink,
    minHeight: sizes.minTap,
    paddingVertical: spacing.xs,
    paddingHorizontal: 0,
  },
  stage: { flex: 1 },
  words: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm, gap: 2 },
  bookTitle: { ...type.title2, color: colors.ink, textAlign: 'center' },
  author: { ...type.subhead, color: colors.faded, textAlign: 'center' },
  sides: { flexDirection: 'row', justifyContent: 'center', gap: spacing.lg },
  side: { alignItems: 'center', gap: spacing.xs, minWidth: sizes.minTap },
  round: {
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.faded,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roundNow: { borderStyle: 'solid', borderWidth: 2, borderColor: colors.gilt },
  roundDone: {
    borderStyle: 'solid',
    borderColor: colors.buckram,
    backgroundColor: colors.buckram,
  },
  sideName: { ...type.footnote, color: colors.faded },
}));
