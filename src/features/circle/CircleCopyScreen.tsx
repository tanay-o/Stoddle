// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A member's copy of a circle's book, or of one they suggest (2026-12-30, user-approved pictures): Get the photos fetches
 * its spine and back from their phone, and then the book turns in 3D as that copy. It stays apart
 * from the reader's own copy.
 */
import React, { useEffect, useMemo } from 'react';
import { ScrollView, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { bindingForTitle } from '../../domain/bindings';
import { sidesLine } from '../../domain/bookCopy';
import type { CopySide } from '../../domain/bookCopy';
import { bytesToCome, sizeSaid } from '../../domain/circlePhotos';
import { shortAddress } from '../../domain/docs';
import { useCircle } from '../../stores/circle';
import { useCirclePhotos } from '../../stores/circlePhotos';
import { useIdentity } from '../../stores/identity';
import { Book3D } from '../../ui/Book3D';
import { BookCover } from '../../ui/BookCover';
import { Button } from '../../ui/Button';
import { useDialInset } from '../../ui/dialInset';
import { Card } from '../../ui/Group';
import { useMistScroll } from '../../ui/mistScroll';
import { OwnedBadge } from '../../ui/OwnedBadge';
import { makeStyles, spacing } from '../../ui/theme';
import { useConfirm } from '../../ui/useConfirm';
import type { CirclesParams } from '../circles/CirclesNavigator';

type Props = NativeStackScreenProps<CirclesParams, 'CircleCopy'>;

const warn = (error: unknown) => console.warn('[circle] photos', error);

export function CircleCopyScreen({ navigation, route }: Props) {
  const { bookId } = route.params;
  const styles = useStyles();
  const dialPad = useDialInset();
  const mistScroll = useMistScroll();
  const { ask, sheet } = useConfirm();
  const circle = useCircle(state => state.circleId);
  const added = useCircle(state => state.books.find(b => b.id === bookId));
  // A suggested book isn't in the circle yet, and has no binding of its own (F18).
  const suggested = useCircle(state =>
    state.suggestions?.find(s => s.id === bookId),
  );
  const entry = added ?? suggested;
  const cover = useCircle(state => state.covers[bookId]);
  const members = useCircle(state => state.members);
  const me = useIdentity(state => state.address);
  const copy = useCirclePhotos(state =>
    state.circle === circle ? state.copies[bookId] : undefined,
  );
  const kept = useCirclePhotos(state => state.kept[bookId]);
  useEffect(() => {
    if (circle) useCirclePhotos.getState().load(circle).catch(warn);
  }, [circle]);

  /** The photos here, of the copy shared now or, once it was taken back, of the one kept. */
  const photos = useMemo(() => {
    const out: Partial<Record<CopySide, string>> = {};
    for (const { side, hash, image } of kept ?? [])
      if (image && (!copy || copy.sides[side]?.hash === hash))
        out[side] = image;
    return out;
  }, [kept, copy]);

  const gone = !entry || (!copy && Object.keys(photos).length === 0);
  if (!circle || !entry) return <View style={styles.page} />;

  const { book } = entry;
  const binding = added?.binding ?? null;
  const mine = copy?.by === me;
  const owner = copy
    ? members.find(m => m.address === copy.by)?.name ?? shortAddress(copy.by)
    : null;
  const have = new Set(
    (kept ?? []).filter(one => one.image !== null).map(one => one.hash),
  );
  const toCome = copy ? bytesToCome(copy, have) : 0;
  const asked =
    toCome > 0 &&
    (kept ?? []).some(
      one => one.image === null && copy?.sides[one.side]?.hash === one.hash,
    );
  const front = photos.front ?? cover;
  const missing = copy
    ? (['spine', 'back'] as const).filter(side => copy.sides[side])
    : [];

  const flat = (
    <BookCover
      size="large"
      binding={binding ?? bindingForTitle(book.title)}
      title={book.title}
      image={front}
    />
  );
  return (
    <>
      <ScrollView
        {...mistScroll}
        contentInsetAdjustmentBehavior="automatic"
        style={styles.page}
        contentContainerStyle={[styles.content, { paddingBottom: dialPad }]}
      >
        <View style={styles.book}>
          {front ? (
            <Book3D
              title={book.title}
              author={book.author}
              front={front}
              spine={photos.spine ?? null}
              back={photos.back ?? null}
              pages={book.totalPages}
              condition={null}
              seed={`${circle}/${bookId}`}
              onCover={() => {}}
            >
              {flat}
            </Book3D>
          ) : (
            flat
          )}
        </View>
        <View style={styles.heading}>
          <Text style={styles.title} accessibilityRole="header">
            {book.title}
          </Text>
          {book.author ? (
            <Text style={styles.author}>{book.author}</Text>
          ) : null}
          {toCome === 0 && !gone ? (
            <OwnedBadge
              label={
                mine
                  ? 'Your copy'
                  : owner
                  ? `${owner}'s copy`
                  : "A member's copy"
              }
            />
          ) : null}
          <Text style={styles.quiet}>Drag to turn it.</Text>
        </View>
        {gone ? (
          <Card>
            <Text style={styles.text}>
              These photos aren't shared any more.
            </Text>
          </Card>
        ) : mine ? (
          <Card>
            <Text style={styles.text}>
              The circle can get these photos from your phone.
            </Text>
            <Button
              title="Stop sharing"
              variant="plain"
              onPress={() =>
                ask({
                  title: 'Stop sharing your photos?',
                  message:
                    'Nobody else can get them from now on. Anyone who has them keeps them.',
                  action: {
                    title: 'Stop sharing',
                    destructive: true,
                    onPress: () => {
                      useCirclePhotos
                        .getState()
                        .unshare(circle, bookId)
                        .then(() => navigation.goBack())
                        .catch(warn);
                    },
                  },
                  afterClose: true,
                })
              }
            />
          </Card>
        ) : toCome > 0 ? (
          <Card>
            <Text style={styles.strong}>
              {owner} photographed the {sidesLine(missing).toLowerCase()}
            </Text>
            <Text style={styles.small} accessibilityLiveRegion="polite">
              {asked
                ? `They come when ${owner}'s phone is near and both of you have sync on.`
                : `Get them to see this very copy in 3D. About ${sizeSaid(
                    toCome,
                  )}, from ${owner}'s phone when it is near.`}
            </Text>
            {asked ? null : (
              <Button
                title="Get the photos"
                onPress={() => {
                  useCirclePhotos.getState().get(circle, bookId).catch(warn);
                }}
              />
            )}
          </Card>
        ) : (
          <Card>
            <Text style={styles.small}>
              These photos stay with the circle's book. Your own copy keeps its
              own front, spine and back.
            </Text>
          </Card>
        )}
      </ScrollView>
      {sheet}
    </>
  );
}

const useStyles = makeStyles((colors, type) => ({
  page: { flex: 1, backgroundColor: colors.paper },
  content: { padding: spacing.md, gap: spacing.lg },
  book: { alignItems: 'center', paddingVertical: spacing.lg },
  heading: { alignItems: 'center', gap: spacing.xs },
  title: { ...type.title2, color: colors.ink, textAlign: 'center' },
  author: { ...type.subhead, color: colors.faded, textAlign: 'center' },
  quiet: { ...type.footnote, color: colors.faded, paddingTop: spacing.sm },
  strong: { ...type.headline, color: colors.ink },
  text: { ...type.body, color: colors.ink },
  small: { ...type.subhead, color: colors.faded },
}));
