// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * One of the reader's own pages, open to be edited (1.2, F24), with the stationery to stick on it.
 * It is saved as it changes: words once typing pauses, and at the latest on leaving the page or
 * the app, so nothing is lost.
 */
import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, AppState, StyleSheet, View } from 'react-native';
import { ulid } from 'ulid';

import type { OwnPage } from '../../domain/bookPages';
import type { Stationery } from '../../domain/stationery';
import { stickOn } from '../../domain/stuck';
import type { Stuck } from '../../domain/stuck';
import { dragIsNews, useBookPages } from '../../stores/bookPages';
import { useQuotes } from '../../stores/quotes';
import { haptics } from '../../ui/haptics';
import { keepWord } from './keepWord';
import { PageEditor } from './PageEditor';
import { quoteErrorText } from './QuotesSection';
import { StationeryStore } from './StationeryStore';
import { wordErrorText } from './WordsSection';

/** How long typing pauses before the words are saved. */
const SAVE_AFTER_MS = 600;

export function OwnPageEditor({
  page,
  totalPages,
  onDone,
}: {
  page: OwnPage;
  totalPages: number;
  onDone: () => void;
}) {
  /** The package the store opens at, while it is open. */
  const [adding, setAdding] = useState<number | null>(null);
  const [arriving, setArriving] = useState<string | null>(null);
  const [hint, setHint] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const typed = useRef<Partial<
    Pick<OwnPage, 'text' | 'marks' | 'stuck'>
  > | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const change = (
    to: Partial<Pick<OwnPage, 'text' | 'marks' | 'stuck' | 'drawing'>>,
  ) =>
    useBookPages
      .getState()
      .change(page, to)
      .catch(error => {
        console.warn('[bookPages]', error);
        setNote("That didn't save. Try again.");
      });
  function save() {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const words = typed.current;
    typed.current = null;
    if (words) change(words);
  }
  const saveNow = useRef(save);
  saveNow.current = save;
  useEffect(() => {
    const state = AppState.addEventListener('change', next => {
      if (next !== 'active') saveNow.current();
    });
    return () => {
      state.remove();
      saveNow.current();
    };
  }, []);

  async function keep(id: 'quote' | 'word', words: string) {
    try {
      const problem =
        id === 'quote'
          ? await useQuotes
              .getState()
              .add(page.bookId, { text: words, page: page.page }, totalPages)
              .then(error => error && quoteErrorText(error, totalPages))
          : await keepWord(page.bookId, words, page.page, totalPages).then(
              error => error && wordErrorText(error, totalPages),
            );
      const said = problem ?? (id === 'quote' ? 'Quote kept' : 'Word kept');
      if (!problem) haptics.logged();
      setNote(said);
      AccessibilityInfo.announceForAccessibility(said);
    } catch (error) {
      console.warn('[bookPages]', error);
      setNote("That didn't save. Try again.");
    }
  }
  async function putIn() {
    save();
    try {
      await useBookPages.getState().finish(page);
      haptics.logged();
      AccessibilityInfo.announceForAccessibility('In the book');
      onDone();
    } catch (error) {
      console.warn('[bookPages]', error);
      setNote("That didn't save. Try again.");
    }
  }
  /** Keeps what is typed until typing pauses. */
  function later(to: Partial<Pick<OwnPage, 'text' | 'marks' | 'stuck'>>) {
    typed.current = { ...typed.current, ...to };
    setNote(null);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => saveNow.current(), SAVE_AFTER_MS);
  }
  function stick(stuck: Stuck[], typing = false) {
    if (typing) return later({ stuck });
    // Newer than what a note's last letters left waiting.
    if (typed.current) delete typed.current.stuck;
    change({ stuck });
  }
  function add(item: Stationery) {
    const added = stickOn(page.stuck, item, ulid(Date.now(), Math.random));
    setAdding(null);
    setArriving(added.id);
    stick([...page.stuck, added]);
    dragIsNews()
      .then(setHint)
      .catch(error => console.warn('[bookPages]', error));
  }

  return (
    <View style={[StyleSheet.absoluteFill, styles.over]}>
      <PageEditor
        page={page}
        note={note}
        arriving={arriving}
        hint={hint}
        onStuck={(stuck, typing) => {
          setHint(false);
          stick(stuck, typing);
        }}
        onAdd={setAdding}
        onDraw={drawing => change({ drawing })}
        onChange={(text, marks) => later({ text, marks })}
        onAction={(id, words) => {
          keep(id, words).catch(() => {});
        }}
        onPutIn={
          page.draft
            ? () => {
                putIn().catch(() => {});
              }
            : undefined
        }
        onDone={() => {
          save();
          onDone();
        }}
      />
      {adding !== null && (
        <StationeryStore
          first={adding}
          onPick={add}
          onClose={() => setAdding(null)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({ over: { zIndex: 2 } });
