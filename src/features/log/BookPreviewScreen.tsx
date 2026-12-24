// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * One of Search's results before you add it (F25, 1.2; preview B of the approved mock-up): its
 * cover, what Open Library says about it, and the shelf to put it on, Want to read unless you
 * change it. Opening it asks for the description only. A book you have offers your copy instead.
 */
import React, { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { bindingForTitle } from '../../domain/bindings';
import type { SearchHit } from '../../domain/bookLookup';
import { hitKey, ownCopy } from '../../domain/bookSearch';
import { BOOK_STATUSES } from '../../domain/library';
import type { BookStatus } from '../../domain/library';
import { useBookSearch } from '../../stores/bookSearch';
import type { About } from '../../stores/bookSearch';
import { useLibrary } from '../../stores/library';
import { BookCover } from '../../ui/BookCover';
import { Button } from '../../ui/Button';
import { useDialInset } from '../../ui/dialInset';
import { Card, Group, Row } from '../../ui/Group';
import { GrowSheet } from '../../ui/GrowSheet';
import { haptics } from '../../ui/haptics';
import { useMistScroll } from '../../ui/mistScroll';
import { SkeletonLine } from '../../ui/Skeleton';
import { makeStyles, spacing } from '../../ui/theme';
import type { LogParams } from './LogNavigator';
import { PILE_TITLES } from './piles';
import { hitLine } from './SearchScreen';

type Props = NativeStackScreenProps<LogParams, 'BookPreview'>;

export function BookPreviewScreen({ navigation, route }: Props) {
  const { key } = route.params;
  const hit = useBookSearch(state => state.hits.find(h => hitKey(h) === key));
  const styles = useStyles();
  return hit ? (
    <Preview key={key} hit={hit} navigation={navigation} />
  ) : (
    <View style={styles.scroll} />
  );
}

/** What has to be typed before this result can go on `shelf`, or null when nothing has. */
function missing(hit: SearchHit, shelf: BookStatus): string | null {
  const pages = shelf === 'reading' && !hit.totalPages;
  if (hit.author === '')
    return pages ? 'its author or page count' : 'its author';
  return pages ? 'its page count' : null;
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
  const [shelf, setShelf] = useState<BookStatus>('want');
  const [choosing, setChoosing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [added, setAdded] = useState(false);
  const copy = ownCopy(books, hit);
  const unknown = missing(hit, shelf);

  const describe = () => {
    useBookSearch
      .getState()
      .describe(key)
      .catch(error => console.warn('[search]', error));
  };
  useEffect(describe, [key]);

  async function add() {
    const book = {
      title: hit.title,
      author: hit.author,
      ...(image ? { cover: image } : {}),
      ...(hit.workId ? { olWork: hit.workId } : {}),
      status: shelf,
    };
    if (unknown) {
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
          <Group>
            <Row
              title="Shelf"
              value={PILE_TITLES[shelf]}
              chevron
              accessibilityLabel={`Shelf, ${PILE_TITLES[shelf]}`}
              onPress={() => setChoosing(true)}
            />
          </Group>
          <Button
            title="Add to my library"
            busy={busy}
            onPress={() => {
              add().catch(error => console.warn('[library]', error));
            }}
          />
          {unknown && (
            <Text style={styles.line}>
              Open Library doesn't know {unknown}. You can type it in next.
            </Text>
          )}
        </View>
      )}

      <AboutBook about={about} onRetry={describe} />

      <GrowSheet
        visible={choosing}
        from={null}
        title="Put it on"
        onClose={() => setChoosing(false)}
      >
        <Group>
          {BOOK_STATUSES.map(status => (
            <Row
              key={status}
              title={PILE_TITLES[status]}
              selected={shelf === status}
              onPress={() => {
                haptics.tick();
                setShelf(status);
                setChoosing(false);
              }}
            />
          ))}
        </Group>
      </GrowSheet>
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
