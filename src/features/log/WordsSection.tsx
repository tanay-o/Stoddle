// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * New words from a book (0.13.0), on the Log reading page and in the book view: add one with its
 * page and, if you like, what it means; look it up in the phone's own dictionary or search the
 * web for it. Swipe a word left, or tap it, to delete it, with Undo for a few seconds. The words
 * stay on this phone; the web search opens the browser, and the app itself sends nothing.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable';

import type { BookWord, WordError } from '../../domain/words';
import { canDefine, define, searchWeb } from '../../native/dictionary';
import { useLibrary } from '../../stores/library';
import { useBookWords, useWords } from '../../stores/words';
import { ActionSheet } from '../../ui/ActionSheet';
import type { SheetAction } from '../../ui/ActionSheet';
import { Button } from '../../ui/Button';
import { TextRow } from '../../ui/FormRows';
import { Group, Row } from '../../ui/Group';
import { makeStyles, sizes, spacing } from '../../ui/theme';
import { ScanPageRow } from '../scan/usePageScanner';
import { useCapped } from './useCapped';
import { LogIcon, SearchIcon, TrashIcon } from '../../ui/icons';
import { bookTop } from '../menuTop';

/** How long Undo stays after a word is deleted. */
export const UNDO_MS = 5000;

export function wordErrorText(error: WordError, totalPages: number): string {
  return error === 'WORD_REQUIRED'
    ? 'Type the word first.'
    : `The page needs to be from 1 to ${totalPages}.`;
}

const digits = (value: string) => value.replace(/[^0-9]/g, '');

export async function lookUp(word: string) {
  if (!(await define(word))) await searchWeb(word);
}

/** The dictionary and the browser open once the menu has faded: one modal at a time on iOS. */
const MENU_FADE_MS = 350;

/** A tapped word's menu. */
function wordActions(word: BookWord, onDelete: () => void): SheetAction[] {
  const later = (open: () => Promise<unknown>) => () => {
    setTimeout(() => {
      open().catch(() => {});
    }, MENU_FADE_MS);
  };
  return [
    {
      title: 'Look up',
      Icon: LogIcon,
      onPress: later(() => lookUp(word.word)),
    },
    {
      title: 'Search the web',
      Icon: SearchIcon,
      onPress: later(() => searchWeb(word.word)),
    },
    {
      title: 'Delete',
      Icon: TrashIcon,
      startsGroup: true,
      destructive: true,
      onPress: onDelete,
    },
  ];
}

export function WordsSection({
  bookId,
  totalPages,
  page,
  startOpen = false,
  canAdd = true,
  onScan,
}: {
  bookId: string;
  totalPages: number;
  /** The page a new word starts on. */
  page: number | null;
  /** Show the add form at once. */
  startOpen?: boolean;
  /** False on the Log reading page, where the dial's Look up gem adds words. */
  canAdd?: boolean;
  /** Opens the page scanner, to tap words on a page. */
  onScan?: () => void;
}) {
  const styles = useStyles();
  const words = useBookWords(bookId);
  const book = useLibrary(state => state.books.find(b => b.id === bookId));
  const { shown, more } = useCapped(words, 'words');
  const { add, remove, restore } = useWords.getState();
  const [adding, setAdding] = useState(startOpen);
  const [word, setWord] = useState('');
  const [meaning, setMeaning] = useState('');
  const [pageText, setPageText] = useState(page ? String(page) : '');
  const [error, setError] = useState<string | null>(null);
  const [definable, setDefinable] = useState(false);
  const [removed, setRemoved] = useState<BookWord | null>(null);
  const [tapped, setTapped] = useState<BookWord | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let live = true;
    const term = word.trim();
    if (term === '') setDefinable(false);
    else
      canDefine(term).then(yes => {
        if (live) setDefinable(yes);
      });
    return () => {
      live = false;
    };
  }, [word]);

  useEffect(
    () => () => {
      if (undoTimer.current) clearTimeout(undoTimer.current);
    },
    [],
  );

  async function save() {
    const problem = await add(
      bookId,
      {
        word,
        meaning: meaning.trim() === '' ? null : meaning,
        page: pageText === '' ? null : Number(pageText),
      },
      totalPages,
    );
    if (problem) {
      setError(wordErrorText(problem, totalPages));
      return;
    }
    setWord('');
    setMeaning('');
    setError(null);
  }

  function deleteWord(target: BookWord) {
    remove(target.id).catch(() => {});
    setRemoved(target);
    if (undoTimer.current) clearTimeout(undoTimer.current);
    undoTimer.current = setTimeout(() => setRemoved(null), UNDO_MS);
  }

  return (
    <View style={styles.section}>
      <Group
        footer={
          error ??
          (adding ? 'Words stay on this phone, with this book.' : undefined)
        }
        footerTone={error ? 'danger' : 'muted'}
      >
        {onScan ? <ScanPageRow onPress={onScan} /> : null}
        {!canAdd && words.length === 0 && (
          <Row title="Words you look up are kept here." />
        )}
        {shown.map(item => (
          <ReanimatedSwipeable
            key={item.id}
            friction={2}
            rightThreshold={40}
            renderRightActions={() => (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Delete ${item.word}`}
                style={styles.delete}
                onPress={() => deleteWord(item)}
              >
                <Text style={styles.deleteText}>Delete</Text>
              </Pressable>
            )}
            onSwipeableOpen={direction => {
              if (direction === 'left') deleteWord(item);
            }}
          >
            <Row
              title={item.word}
              serif
              subtitle={item.meaning}
              value={item.page ? `p. ${item.page}` : undefined}
              accessibilityLabel={[
                item.word,
                item.meaning,
                item.page ? `page ${item.page}` : null,
              ]
                .filter(Boolean)
                .join(', ')}
              onPress={() => setTapped(item)}
            />
          </ReanimatedSwipeable>
        ))}
        {more}
        {removed && (
          <Row
            title={`“${removed.word}” deleted`}
            right={
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Undo deleting ${removed.word}`}
                hitSlop={12}
                style={styles.undo}
                onPress={() => {
                  restore(removed).catch(() => {});
                  setRemoved(null);
                }}
              >
                <Text style={styles.undoText}>Undo</Text>
              </Pressable>
            }
          />
        )}
        {!canAdd ? null : adding ? (
          <>
            <TextRow
              label="Word"
              value={word}
              onChangeText={value => {
                setError(null);
                setWord(value);
              }}
              placeholder="A word to remember"
              autoCapitalize="none"
              autoCorrect={false}
              autoFocus={!startOpen}
              returnKeyType="done"
            />
            <TextRow
              label="Meaning"
              value={meaning}
              onChangeText={setMeaning}
              placeholder="Optional"
              multiline
            />
            <TextRow
              label="Page"
              value={pageText}
              onChangeText={value => {
                setError(null);
                setPageText(digits(value));
              }}
              keyboardType="number-pad"
              placeholder="Optional"
            />
          </>
        ) : (
          <Row
            title="Add a word"
            tone="accent"
            centered
            onPress={() => setAdding(true)}
          />
        )}
      </Group>
      {canAdd && adding && (
        <View style={styles.buttons}>
          <View style={styles.flex}>
            <Button
              title={definable ? 'Look up' : 'Search the web'}
              variant="plain"
              compact
              disabled={word.trim() === ''}
              onPress={() =>
                (definable ? lookUp(word) : searchWeb(word)).catch(() => {})
              }
            />
          </View>
          <View style={styles.flex}>
            <Button
              title="Add word"
              compact
              disabled={word.trim() === ''}
              onPress={() => {
                save().catch(() => {});
              }}
            />
          </View>
        </View>
      )}
      <ActionSheet
        visible={tapped !== null}
        title={tapped?.word}
        top={book ? bookTop(book) : undefined}
        message={tapped?.meaning ?? undefined}
        actions={tapped ? wordActions(tapped, () => deleteWord(tapped)) : []}
        onClose={() => setTapped(null)}
      />
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  section: { gap: spacing.sm },
  buttons: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
  delete: {
    backgroundColor: colors.danger,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    minWidth: sizes.iconButton + spacing.md,
  },
  deleteText: { ...type.headline, color: colors.onAccent },
  undo: {
    minHeight: sizes.minTap,
    minWidth: sizes.minTap,
    justifyContent: 'center',
    alignItems: 'flex-end',
  },
  undoText: { ...type.headline, color: colors.buckram },
}));
