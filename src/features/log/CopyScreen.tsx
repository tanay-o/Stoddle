// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Your copy (1.2, F27): the page of a book you own, as the real thing on your shelf. The book in 3D,
 * how many quotes, words and pages it has, where it came from and its condition; Edit has its
 * photos. It opens from the book view while the book wears its copy's cover, the way Edit book does,
 * so it draws its own bar.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { bindingForTitle } from '../../domain/bindings';
import { CONDITION_NAMES, COPY_CONDITIONS } from '../../domain/bookCopy';
import { picksLine } from '../../domain/bookPicks';
import { leftInCopy } from '../../domain/loans';
import { useBookCopies, useBookCopy } from '../../stores/bookCopies';
import { useOwnPages } from '../../stores/bookPages';
import { usePickables } from '../../stores/bookPicks';
import { useBookTabs } from '../../stores/bookTabs';
import { useLibrary } from '../../stores/library';
import { useLoans } from '../../stores/loans';
import { ActionSheet } from '../../ui/ActionSheet';
import { Book3D } from '../../ui/Book3D';
import type { OpenedFrom } from '../../ui/Book3D';
import { BookCover } from '../../ui/BookCover';
import { useDialInset } from '../../ui/dialInset';
import { Group, Row } from '../../ui/Group';
import { HeaderButton } from '../../ui/HeaderButton';
import { useMistScroll } from '../../ui/mistScroll';
import { makeStyles, radius, sizes, spacing, tabular } from '../../ui/theme';
import { CameFromSheet } from './CameFromSheet';
import { CopyBar } from './CopyBar';
import type { LogParams } from './LogNavigator';
import { useDialAway } from './useDialAway';
import { useInsideCopy } from './useInsideCopy';
import { BlockIcon } from '../../ui/icons';
import { copyTop } from '../menuTop';
import { StageBar } from '../../ui/StageBar';

type Props = NativeStackScreenProps<LogParams, 'Copy'>;

export function CopyScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const styles = useStyles();
  const dialPad = useDialInset();
  const mistScroll = useMistScroll();
  const book = useLibrary(state => state.books.find(b => b.id === id));
  const copy = useBookCopy(id);
  const tabs = useBookTabs(id);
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

  // Removed from the library, or no longer owned: no copy to show.
  const gone = !book?.owned;
  useEffect(() => {
    if (gone && navigation.canGoBack()) navigation.goBack();
  }, [gone, navigation]);
  const own = useOwnPages(id);
  const { quotes, words, picked } = usePickables(id);
  const loans = useLoans(state => state.loans);
  /** What friends left when they gave it back, counted with the reader's own. */
  const left = useMemo(() => leftInCopy(loans, id), [loans, id]);
  /** The book as it is turned, for a tap on Pages to open it from there. */
  const opener = useRef<(() => OpenedFrom | null) | null>(null);
  const stacked = useWindowDimensions().fontScale >= STACK_FROM;
  if (!book) return <View style={styles.page} />;

  const line = picksLine(picked);
  const openPicks = (what: 'quotes' | 'words') =>
    navigation.navigate('CopyPicks', { id, what });
  function openAtMine() {
    const from = opener.current?.();
    if (from) onPages(from, 'mine');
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
      <CopyBar title="Your copy" onBack={() => navigation.goBack()}>
        <HeaderButton
          label="Edit"
          onPress={() => navigation.navigate('CopyEdit', { id })}
        />
      </CopyBar>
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
                onCover={from => onPages(from)}
                onPages={from => onPages(from)}
                hint="Opens its pages"
                tabs={tabs}
                opener={opener}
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

        <View style={styles.inBook}>
          <View style={[styles.counts, stacked && styles.stacked]}>
            <Count
              label="Quotes"
              count={quotes.length + left.quotes}
              hint="Choose which are pages in the book"
              onPress={() => openPicks('quotes')}
            />
            <Count
              label="Words"
              count={words.length + left.words}
              hint="Choose which are pages in the book"
              onPress={() => openPicks('words')}
            />
            <Count
              label="Pages"
              count={own.length}
              hint="Opens the book at them"
              onPress={openAtMine}
            />
          </View>
          {line ? <Text style={styles.note}>{line}</Text> : null}
          {note ? (
            <Text style={styles.note} accessibilityLiveRegion="polite">
              {note}
            </Text>
          ) : null}
        </View>

        <Group
          header="Where it came from"
          footer="Where it came from stays on this phone. Condition goes along when you lend the book."
        >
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
        top={copyTop(book, copy?.front)}
        actions={[
          {
            title: 'Not set',
            Icon: BlockIcon,
            chosen: !copy?.condition,
            staysOpen: true,
            onPress: () => {
              saveStory({ condition: null });
            },
          },
        ]}
        cancelTitle="Done"
        onClose={() => setRating(false)}
      >
        <StageBar
          label="Condition"
          stages={COPY_CONDITIONS.map(value => CONDITION_NAMES[value])}
          value={
            copy?.condition ? COPY_CONDITIONS.indexOf(copy.condition) : null
          }
          onChange={stage => {
            saveStory({ condition: COPY_CONDITIONS[stage] });
          }}
        />
      </ActionSheet>
      {inside}
    </View>
  );
}

/** From this text size on the counts go under each other: side by side their names would break. */
const STACK_FROM = 1.6;

/** One count, which opens what it counts. */
function Count({
  label,
  count,
  hint,
  onPress,
}: {
  label: string;
  count: number;
  hint: string;
  onPress: () => void;
}) {
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${count}`}
      accessibilityHint={hint}
      onPress={onPress}
      style={({ pressed }) => [styles.count, pressed && styles.pressed]}
    >
      <Text style={styles.number}>{count}</Text>
      <Text style={styles.countName}>{label}</Text>
    </Pressable>
  );
}

const useStyles = makeStyles((colors, type) => ({
  // Opened as a see-through modal: the page paints its own paper, top to bottom.
  page: { flex: 1, backgroundColor: colors.paper },
  flex: { flex: 1 },
  content: { padding: spacing.md, gap: spacing.lg },
  top: { alignItems: 'center', gap: spacing.md },
  heading: { alignItems: 'center', gap: 2 },
  title: { ...type.title2, color: colors.ink, textAlign: 'center' },
  author: { ...type.subhead, color: colors.faded, textAlign: 'center' },
  inBook: { gap: spacing.sm },
  counts: { flexDirection: 'row', gap: spacing.sm },
  stacked: { flexDirection: 'column' },
  count: {
    flexGrow: 1,
    flexBasis: 'auto',
    minWidth: '30%',
    alignItems: 'center',
    gap: 2,
    paddingVertical: spacing.row,
    borderRadius: radius.md,
    backgroundColor: colors.leaf,
  },
  pressed: { backgroundColor: colors.pressed },
  number: { ...type.title2, ...tabular, color: colors.ink },
  countName: { ...type.footnote, color: colors.faded },
  note: { ...type.footnote, color: colors.faded, textAlign: 'center' },
  story: {
    minHeight: sizes.row,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.row,
  },
  storyText: { ...type.body, color: colors.ink },
}));
