// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A friend's copy, lent to you (1.2, F24): the real book as its owner sent it, in 3D, to turn and to
 * open. What they and earlier readers left can only be read; the pages you add are your own. Once it
 * has gone back only your pages are here, in the cover your book wears.
 */
import React, { useEffect, useMemo, useRef } from 'react';
import { ScrollView, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { bindingForTitle } from '../../domain/bindings';
import { bookTabs } from '../../domain/bookTabs';
import { lentPages } from '../../domain/copyPages';
import { useOwnPages } from '../../stores/bookPages';
import { useLibrary } from '../../stores/library';
import { useLentCopy } from '../../stores/loanFiles';
import { useLoans } from '../../stores/loans';
import { EdgeBack } from '../../ui/EdgeSwipe';
import { Book3D } from '../../ui/Book3D';
import { usePrintedSize } from '../../stores/printedSizes';
import type { OpenedFrom } from '../../ui/Book3D';
import { BookCover } from '../../ui/BookCover';
import { Button } from '../../ui/Button';
import { useDialInset } from '../../ui/dialInset';
import { useMistScroll } from '../../ui/mistScroll';
import { makeStyles, spacing } from '../../ui/theme';
import { CopyBar } from './CopyBar';
import type { LogParams } from './LogNavigator';
import { useDialAway } from './useDialAway';
import { useInsideCopy } from './useInsideCopy';
import { useBackWords } from './preparedBook';
import { useBookMenu } from '../../stores/bookMenu';
import { HeldCover } from '../HeldCover';

type Props = NativeStackScreenProps<LogParams, 'LentCopy'>;
const NOTHING_LENT = { quotes: [], words: [], earlier: [], pages: [] };

export function LentCopyScreen({ navigation, route }: Props) {
  const { id, loanId } = route.params;
  const styles = useStyles();
  const dialPad = useDialInset();
  const mistScroll = useMistScroll();
  const book = useLibrary(state => state.books.find(b => b.id === id));
  const worn = useLibrary(state => state.covers[id]);
  const loan = useLoans(state => state.loans.find(l => l.id === loanId));
  const open = loan?.state === 'active' || loan?.state === 'giving_back';
  const lent = useLentCopy(open && loanId ? loanId : null);
  const all = useOwnPages(id);
  const owner = loan?.peer.name || 'Your friend';
  const pages = useMemo(
    () => lentPages(owner, lent ?? NOTHING_LENT, all),
    [owner, lent, all],
  );
  const tabs = useMemo(
    () =>
      bookTabs(
        pages.flatMap(page => page.own ?? []),
        book?.totalPages ?? 0,
      ),
    [pages, book?.totalPages],
  );
  const rootRef = useRef<React.ComponentRef<typeof View>>(null);
  const bookRef = useRef<React.ComponentRef<typeof View>>(null);
  const printed = usePrintedSize(id);
  const words = useBackWords(id);
  const opener = useRef<(() => OpenedFrom | null) | null>(null);
  const { copyOpen, onPages, inside } = useInsideCopy(
    id,
    null,
    rootRef,
    bookRef,
    { title: open ? `Inside ${owner}'s copy` : 'Your pages', pages },
  );
  useDialAway(navigation, copyOpen);

  // Taken out of the library, or given back while it was on screen.
  const gone = !book || (loanId !== null && !open);
  useEffect(() => {
    if (gone && navigation.canGoBack()) navigation.goBack();
  }, [gone, navigation]);
  if (!book) return <View style={styles.page} />;

  const front = lent?.front ?? worn;
  const flat = (
    <BookCover
      binding={book.binding ?? bindingForTitle(book.title)}
      size="large"
      printed={printed}
      title={book.title}
      image={front}
    />
  );
  return (
    <EdgeBack
      ref={rootRef}
      onBack={() => navigation.goBack()}
      collapsable={false}
      style={styles.page}
      testID="lent-copy"
      onAccessibilityEscape={() => navigation.goBack()}
    >
      <CopyBar
        title={open ? `${owner}'s copy` : 'Your pages'}
        onBack={() => navigation.goBack()}
      />
      <ScrollView
        {...mistScroll}
        style={styles.flex}
        contentContainerStyle={[styles.content, { paddingBottom: dialPad }]}
      >
        <View ref={bookRef} collapsable={false}>
          {front ? (
            <Book3D
              title={book.title}
              author={book.author}
              front={front}
              spine={lent?.spine ?? null}
              back={lent?.back ?? null}
              pages={book.totalPages}
              printed={printed}
              words={words}
              condition={lent?.condition ?? null}
              seed={book.id}
              away={copyOpen}
              onCover={from => onPages(from)}
              onPages={from => onPages(from)}
              onHold={() => useBookMenu.getState().show(book.id)}
              hint="Opens its pages"
              tabs={tabs}
              opener={opener}
            >
              {flat}
            </Book3D>
          ) : (
            <HeldCover bookId={book.id} label={`${book.title}, cover`}>
              {flat}
            </HeldCover>
          )}
        </View>
        <View style={styles.heading}>
          <Text style={styles.title}>{book.title}</Text>
          <Text style={styles.author}>{book.author}</Text>
        </View>
        {front ? (
          <Button
            title="Open the book"
            onPress={() => {
              const from = opener.current?.();
              if (from) onPages(from);
            }}
          />
        ) : null}
        <Text style={styles.note}>
          {!front
            ? 'It opens once its cover is here.'
            : open
            ? `You can add pages of your own. What ${owner} sent stays as it is, and goes from your phone once the book is back.`
            : 'The pages you added. They stay with you.'}
        </Text>
      </ScrollView>
      {inside}
    </EdgeBack>
  );
}

const useStyles = makeStyles((colors, type) => ({
  page: { flex: 1, backgroundColor: colors.paper },
  flex: { flex: 1 },
  content: { padding: spacing.md, gap: spacing.lg, alignItems: 'center' },
  heading: { alignItems: 'center', gap: 2 },
  title: { ...type.title2, color: colors.ink, textAlign: 'center' },
  author: { ...type.subhead, color: colors.faded, textAlign: 'center' },
  note: { ...type.footnote, color: colors.faded, textAlign: 'center' },
}));
