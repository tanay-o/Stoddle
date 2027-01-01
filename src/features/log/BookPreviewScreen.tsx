// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * One of Search's results before you add it (F25, 1.2; preview B of the approved mock-up): its
 * cover, what Open Library says about it, and Add to my shelf, whose menu picks the shelf and adds
 * it in one tap (2026-12-26). Opening it asks for the description only. A book you have offers your
 * copy instead.
 */
import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { bindingForTitle } from '../../domain/bindings';
import type { SearchHit } from '../../domain/bookLookup';
import { hitKey, ownCopy } from '../../domain/bookSearch';
import type { BookStatus } from '../../domain/library';
import { findHit, useBookSearch } from '../../stores/bookSearch';
import type { About } from '../../stores/bookSearch';
import { LIBRARY_NAMES, sourceOf } from '../../domain/otherLibraries';
import type { LibraryHit } from '../../domain/otherLibraries';
import { useLibrary } from '../../stores/library';
import { BookCover } from '../../ui/BookCover';
import { Button } from '../../ui/Button';
import { useDialInset } from '../../ui/dialInset';
import { Card, Group, Row } from '../../ui/Group';
import { useMistScroll } from '../../ui/mistScroll';
import { SkeletonLine } from '../../ui/Skeleton';
import { makeStyles, spacing } from '../../ui/theme';
import { imageTop } from '../menuTop';
import type { LogParams } from './LogNavigator';
import { PILE_TITLES } from './piles';
import { ShelfMenu } from './ShelfMenu';
import { hitLine } from './SearchScreen';

type Props = NativeStackScreenProps<LogParams, 'BookPreview'>;

export function BookPreviewScreen({ navigation, route }: Props) {
  const { key } = route.params;
  const hit = useBookSearch(state => findHit(state, key));
  const styles = useStyles();
  return hit ? (
    <Preview key={key} hit={hit} navigation={navigation} />
  ) : (
    <View style={styles.scroll} />
  );
}

/** Whether something has to be typed before this result can go on `shelf`. */
const incomplete = (hit: SearchHit, shelf: BookStatus): boolean =>
  shelf === 'reading' && !hit.totalPages;

/** What Open Library left out, said before a shelf is picked; null when nothing is needed. */
function missingLine(hit: SearchHit): string | null {
  return hit.totalPages
    ? null
    : `${
        LIBRARY_NAMES[sourceOf(hit) ?? 'openLibrary']
      } doesn't know its page count. Only Reading now asks for it.`;
}

function Preview({
  hit,
  navigation,
}: {
  hit: SearchHit;
  navigation: Props['navigation'];
}) {
  const styles = useStyles();
  const dialPad = useDialInset();
  const mist = useMistScroll();
  const key = hitKey(hit);
  const image = useBookSearch(state => state.covers[key]);
  const about = useBookSearch(state => state.about[key]);
  const books = useLibrary(state => state.books);
  /** The form, opened once the menu has gone. */
  const afterMenu = useRef<(() => void) | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [added, setAdded] = useState(false);
  const copy = ownCopy(books, hit);
  const unknown = missingLine(hit);

  const describe = () => {
    useBookSearch
      .getState()
      .describe(key)
      .catch(error => console.warn('[search]', error));
  };
  useEffect(describe, [key]);

  async function add(shelf: BookStatus) {
    const book = {
      title: hit.title,
      author: hit.author,
      ...(image ? { cover: image } : {}),
      ...(hit.workId ? { olWork: hit.workId } : {}),
      status: shelf,
    };
    if (incomplete(hit, shelf)) {
      afterMenu.current = () =>
        navigation.navigate('AddBook', {
          ...book,
          ...(hit.totalPages ? { totalPages: hit.totalPages } : {}),
          lookedUp: true,
        });
      return;
    }
    setBusy(true);
    try {
      // The ISBN typed isn't kept: on a book it stands for a scan, which earns Bloom.
      const result = await useLibrary
        .getState()
        .addBook({ ...book, totalPages: hit.totalPages ?? 0 });
      if (!result.ok) return;
      setAdded(true);
      const { facts } = hit as Partial<LibraryHit>;
      if (facts) {
        // Another library's book: what it said is kept, and Open Library isn't asked again now.
        await useLibrary.getState().keepDetails(result.id, {
          publisher: facts.publisher,
          published: hit.year,
          subjects: [],
          description: null,
          series: null,
          edition: facts,
        });
        return;
      }
      // Its details and editions come with it, in the same allowed lookup.
      useLibrary
        .getState()
        .fetchDetails(result.id)
        .catch(error => console.warn('[lookup]', error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView
      {...mist}
      contentInsetAdjustmentBehavior="automatic"
      style={styles.scroll}
      contentContainerStyle={[styles.content, { paddingBottom: dialPad }]}
    >
      <View style={styles.top}>
        <View style={styles.cover}>
          <BookCover
            size="large"
            binding={image === undefined ? null : bindingForTitle(hit.title)}
            title={hit.title}
            image={image ?? undefined}
          />
        </View>
        <Text style={styles.title} accessibilityRole="header">
          {hit.title}
        </Text>
        {hit.author !== '' && <Text style={styles.author}>{hit.author}</Text>}
        {hitLine(hit) !== '' && <Text style={styles.line}>{hitLine(hit)}</Text>}
      </View>

      {copy ? (
        <View style={styles.actions}>
          <Text style={styles.line} accessibilityLiveRegion="polite">
            {added ? 'Added to' : 'On your shelf:'} {PILE_TITLES[copy.status]}
          </Text>
          <Button
            title="Open my copy"
            onPress={() => navigation.navigate('Book', { id: copy.id })}
          />
        </View>
      ) : (
        <View style={styles.actions}>
          <Button
            title="Add to my shelf"
            busy={busy}
            onPress={() => setChoosing(true)}
          />
          {unknown && <Text style={styles.line}>{unknown}</Text>}
        </View>
      )}

      <AboutBook about={about} onRetry={describe} />

      <ShelfMenu
        visible={choosing}
        top={imageTop(image, hit.title, bindingForTitle(hit.title))}
        onPick={shelf => {
          add(shelf).catch(error => console.warn('[library]', error));
        }}
        onClose={() => setChoosing(false)}
        onDismissed={() => {
          const run = afterMenu.current;
          afterMenu.current = null;
          run?.();
        }}
      />
    </ScrollView>
  );
}

function AboutBook({
  about,
  onRetry,
}: {
  about: About | undefined;
  onRetry: () => void;
}) {
  const styles = useStyles();
  const head = (
    <Text style={styles.head} accessibilityRole="header">
      About this book
    </Text>
  );
  if (about === undefined || about === 'loading')
    return (
      <View>
        {head}
        <Card>
          <SkeletonLine width="96%" />
          <SkeletonLine width="88%" />
          <SkeletonLine width="54%" />
        </Card>
      </View>
    );
  if (about === 'failed')
    return (
      <View>
        {head}
        <Group>
          <Row title="The description didn't come" />
          <Row title="Try again" tone="accent" onPress={onRetry} />
        </Group>
      </View>
    );
  // Nothing to say is nothing to show.
  if (about.text === null) return null;
  return (
    <View>
      {head}
      <Card>
        <Text style={styles.text}>{about.text}</Text>
      </Card>
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  scroll: { flex: 1, backgroundColor: colors.paper },
  content: { padding: spacing.md, gap: spacing.lg },
  top: { alignItems: 'center', gap: spacing.xs },
  cover: { paddingBottom: spacing.md },
  title: { ...type.title2, color: colors.ink, textAlign: 'center' },
  author: { ...type.body, color: colors.faded, textAlign: 'center' },
  line: { ...type.footnote, color: colors.faded, textAlign: 'center' },
  actions: { gap: spacing.row },
  head: {
    ...type.footnote,
    color: colors.faded,
    paddingHorizontal: spacing.md,
    paddingBottom: 6,
  },
  text: { ...type.bodySerif, color: colors.ink },
}));
