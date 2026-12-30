// SPDX-License-Identifier: AGPL-3.0-or-later
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import type { PrintedSize } from '../../domain/editionFacts';
import { useIdentity } from '../../stores/identity';
import { useCircles } from '../../stores/circles';
import type { ConnectionRequest, JoinRequest } from '../../stores/circles';
import { PersonAvatar } from '../PersonAvatar';
import { OfflineProtocolBadge } from '../../ui/OfflineProtocolBadge';
import { PageScroll } from '../../ui/PageScroll';
import { BookCover } from '../../ui/BookCover';
import { Button } from '../../ui/Button';
import { EmptyState } from '../../ui/EmptyState';
import { Card, Group } from '../../ui/Group';
import { LogIcon } from '../../ui/icons';
import { tabGems } from '../tabGems';
import { useDialPageGems, useDialScroll } from '../dialPageGems';
import { MIST_LABEL_SPACE, PAGE_GEMS_SPACE } from '../NavDial';
import { useWalkthroughVisit } from '../walkthrough/useWalkthroughVisit';
import { SkeletonLine } from '../../ui/Skeleton';
import {
  circleStrip,
  insets,
  makeStyles,
  radius,
  sizes,
  spacing,
  useColors,
} from '../../ui/theme';
import { meshErrorText } from '../meshErrorText';
import { SyncLine } from '../SyncLine';
import { useSyncProblem } from '../../stores/syncHealth';
import { UnderHeader } from '../../ui/UnderHeader';
import { sessionsOf, useLibrary } from '../../stores/library';
import { bookPage } from '../../domain/library';
import { bindings } from '../../ui/theme';
import { Badge } from '../../ui/Badge';
import type { CircleSummary } from '../../stores/circles';
import type { CirclesParams } from '../circles/CirclesNavigator';
import { openLogFor } from '../log/openLog';
import { backgroundPicture } from '../../ui/circleBackgrounds';
import { PaintingBackdrop } from '../../ui/PaintingBackdrop';
import { DEFAULT_PLACE } from '../../domain/paintingPlace';
import { BookShelf } from '../log/BookShelf';
import { useDialInset } from '../../ui/dialInset';
import { useBookMenu } from '../../stores/bookMenu';
import { shelfBookOf } from '../holdBook';
import { ensureNearby } from '../nearbyGate';

type Props = NativeStackScreenProps<CirclesParams, 'CirclesList'>;

const requestKey = (request: ConnectionRequest) =>
  `${request.from}-${request.circleName}`;
const joinKey = (request: JoinRequest) =>
  `join-${request.from}-${request.circleId}`;

const PILL = 30;
const SKELETON_ROWS = [
  ['62%', '40%'],
  ['48%', '34%'],
  ['56%', '44%'],
] as const;

/** The shelf while the circles are read from the phone: covers and lines in their real sizes. */
function ShelfSkeleton() {
  const styles = useStyles();
  return (
    <Group header="Your circles" inset={insets.cover}>
      {SKELETON_ROWS.map(([title, book]) => (
        <View key={title} style={styles.skeletonRow}>
          <BookCover binding={null} />
          <View style={styles.skeletonText}>
            <SkeletonLine width={title} />
            <SkeletonLine width={book} />
          </View>
        </View>
      ))}
    </Group>
  );
}

/**
 * One circle as a card in its own colour: its name on a band of its binding, then every book it
 * reads on one straight shelf you turn sideways, with your page under the middle one. The band
 * sits behind the top quarter of the covers. It never moves on its own. Tapping the card opens
 * the circle; the middle cover opens the circle on that book; Log opens the log for the book you
 * read with it.
 */
function CircleCard({
  circle,
  pageOf,
  onOpen,
  onLog,
  onBook,
}: {
  circle: CircleSummary;
  pageOf: (circleId: string, circleBookId: string) => number | null;
  onOpen: () => void;
  onLog: () => void;
  onBook: (circleBookId: string) => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const tint = bindings[circle.binding];
  const picture = backgroundPicture(circle.background);
  const books = circle.books;
  const covers: Record<string, string> = {};
  const printed: Record<string, PrintedSize | undefined> = {};
  for (const book of books) {
    if (book.cover) covers[book.id] = book.cover;
    printed[book.id] = book.size;
  }
  const pageLine = (bookId: string) => {
    const page = pageOf(circle.id, bookId);
    return page !== null && page > 0 ? page : null;
  };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        circle.unread > 0
          ? `${circle.name}, ${circle.unread} unread`
          : circle.name
      }
      onPress={onOpen}
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
      testID="circle-card"
    >
      <View
        testID="circle-band"
        style={[
          styles.band,
          { backgroundColor: tint.light },
          picture !== null && styles.bandPainted,
          books.length > 0 && styles.bandUnderShelf,
        ]}
      >
        {/* The circle's painting replaces the band's cloth, under a soft shade for the name. */}
        {picture !== null ? (
          <>
            <PaintingBackdrop
              testID="circle-background"
              id={circle.background!}
              focus={(circle.backgroundPlace ?? DEFAULT_PLACE).card}
            />
            <View style={[StyleSheet.absoluteFill, styles.bandShade]} />
          </>
        ) : null}
        <Text style={styles.bandName} numberOfLines={1}>
          {circle.name}
        </Text>
        {circle.unread > 0 ? <Badge count={circle.unread} /> : null}
        {/* A chat-only circle has nothing to log. */}
        {books.length === 0 && circle.bookTitle === null ? null : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Log reading for ${circle.name}`}
            hitSlop={8}
            onPress={onLog}
            style={({ pressed }) => [
              styles.logPill,
              styles.bandPill,
              pressed && styles.logPillPressed,
            ]}
          >
            <LogIcon color={colors.onBinding} size={16} />
            <Text style={[styles.logPillText, styles.bandPillText]}>Log</Text>
          </Pressable>
        )}
      </View>
      {books.length === 0 ? (
        <View style={styles.books}>
          <Text style={styles.bookMeta}>
            {circle.bookTitle ?? 'Chat and meetups. No book yet.'}
          </Text>
        </View>
      ) : (
        // The circle's books on a straight shelf like Reading now: edge to edge, the band
        // behind the top quarter of the covers.
        <View testID="circle-strip" style={styles.shelf}>
          <BookShelf
            label={`${circle.name}: its books`}
            books={books}
            covers={covers}
            sizes={printed}
            onOpen={id => onBook(id)}
            canHold={id => shelfBookOf(circle.id, id) !== null}
            onHold={id => {
              const mine = shelfBookOf(circle.id, id);
              if (mine) useBookMenu.getState().show(mine);
            }}
            coverLabel={book => {
              const page = pageLine(book.id);
              return page !== null ? `${book.title}, page ${page}` : book.title;
            }}
            caption={book => {
              const page = pageLine(book.id);
              return [book.title, page !== null ? `p. ${page}` : null];
            }}
          />
        </View>
      )}
    </Pressable>
  );
}

export function HomeScreen({ navigation }: Props) {
  const styles = useStyles();
  // The dial floats over the screen: the content ends above it.
  /** The credit at the foot ends over this page's gems and the label above them. */
  const foot = useDialInset() + PAGE_GEMS_SPACE + MIST_LABEL_SPACE;
  const circles = useCircles(state => state.circles);
  const loaded = useCircles(state => state.loaded);
  const requests = useCircles(state => state.requests);
  const refresh = useCircles(state => state.refresh);
  const openCircle = useCircles(state => state.openCircle);
  const acceptRequest = useCircles(state => state.acceptRequest);
  const declineRequest = useCircles(state => state.declineRequest);
  const joinRequests = useCircles(state => state.joinRequests);
  const acceptJoin = useCircles(state => state.acceptJoin);
  const declineJoin = useCircles(state => state.declineJoin);
  const address = useIdentity(state => state.address);
  const links = useLibrary(state => state.links);
  const libraryBooks = useLibrary(state => state.books);
  const sessions = useLibrary(state => state.sessions);
  /** Your page in a circle's book, from the library book you read it as, or null. */
  const pageOf = (circleId: string, circleBookId: string): number | null => {
    const link = links.find(
      l => l.circleId === circleId && l.circleBookId === circleBookId,
    );
    const mine = link && libraryBooks.find(b => b.id === link.bookId);
    if (!mine) return null;
    return bookPage(mine, sessionsOf(sessions, mine.id));
  };
  const [error, setError] = useState<{ key: string; text: string } | null>(
    null,
  );
  const [busy, setBusy] = useState<string | null>(null);

  // The circles are on the phone before sync is up; the book titles follow once it is.
  useEffect(() => {
    refresh().catch(e => console.warn('[home]', e));
  }, [address, refresh]);

  async function answer(
    key: string,
    which: 'accept' | 'decline',
    action: () => Promise<void>,
  ) {
    setError(null);
    setBusy(`${which}-${key}`);
    try {
      await action();
    } catch (e) {
      setError({ key, text: meshErrorText(e) });
    } finally {
      setBusy(null);
    }
  }

  /** A request card: who is asking, and Accept and Decline. */
  function requestCard(
    key: string,
    from: string,
    name: string,
    wants: string,
    circleName: string,
    accept: () => Promise<void>,
    decline: () => Promise<void>,
  ) {
    return (
      <View key={key} style={styles.request}>
        <Card>
          <View style={styles.requestHead}>
            <PersonAvatar name={name} address={from} />
            <Text style={styles.requestText}>
              <Text style={styles.strong}>{name}</Text> {wants}{' '}
              <Text style={styles.circleName}>{circleName}</Text>
            </Text>
          </View>
          <View style={styles.requestActions}>
            <Button
              compact
              title="Decline"
              variant="plain"
              busy={busy === `decline-${key}`}
              disabled={busy !== null}
              onPress={() => answer(key, 'decline', decline)}
            />
            <Button
              compact
              title="Accept"
              busy={busy === `accept-${key}`}
              disabled={busy !== null}
              onPress={() => answer(key, 'accept', accept)}
            />
          </View>
        </Card>
        {error?.key === key && (
          <Text style={styles.requestError}>{error.text}</Text>
        )}
      </View>
    );
  }

  function open(id: string) {
    openCircle(id);
    navigation.navigate('CircleHome');
  }

  const create = () => navigation.navigate('CreateCircle');
  const join = () => navigation.navigate('JoinCircle');
  // The Circles tab's gems (0.12.0): screen actions live on the dial.
  const dialScroll = useDialScroll();
  useDialPageGems(navigation, tabGems('Circles', { create, join }));
  const syncProblem = useSyncProblem();
  useWalkthroughVisit('CirclesList');

  /** Opens the circle on one of its books. */
  function bookFor(id: string, circleBookId: string) {
    openCircle(id);
    navigation.navigate('CircleHome', { bookId: circleBookId });
  }

  /** Opens Log reading for the library book you read in this circle, as the spec asks. */
  function logFor(id: string) {
    const bookId = links.find(link => link.circleId === id)?.bookId;
    if (bookId) openLogFor(bookId);
    else open(id);
  }

  const showEmpty =
    loaded &&
    circles.length === 0 &&
    requests.length === 0 &&
    joinRequests.length === 0;

  return (
    <View style={styles.screen}>
      <UnderHeader shown={syncProblem !== null} lines={<SyncLine />}>
        {showEmpty ? (
          <>
            <EmptyState
              icon={LogIcon}
              title="No circles yet"
              text="Start one with friends, or join one by scanning its code. To be invited, show a friend your code, on Me."
            >
              <Button title="Create a circle" onPress={create} />
              <Button title="Join a circle" variant="plain" onPress={join} />
            </EmptyState>
            {/* Nothing scrolls here, so the dial's gems never move off it. */}
            <OfflineProtocolBadge style={{ paddingBottom: foot }} />
          </>
        ) : (
          <PageScroll
            onScroll={dialScroll}
            style={styles.scroll}
            contentContainerStyle={[styles.content, { paddingBottom: foot }]}
          >
            {requests.map(request =>
              requestCard(
                requestKey(request),
                request.from,
                request.name,
                'would like you in',
                request.circleName,
                () => {
                  ensureNearby({ queued: true }).catch(() => {});
                  return acceptRequest(request);
                },
                () => declineRequest(request),
              ),
            )}
            {joinRequests.map(request =>
              requestCard(
                joinKey(request),
                request.from,
                request.name,
                'would like to join',
                request.circleName,
                () => acceptJoin(request),
                () => declineJoin(request),
              ),
            )}

            {!loaded ? (
              <ShelfSkeleton />
            ) : (
              <>
                {circles.map(circle => (
                  <CircleCard
                    key={circle.id}
                    circle={circle}
                    pageOf={pageOf}
                    onOpen={() => open(circle.id)}
                    onLog={() => logFor(circle.id)}
                    onBook={circleBookId => bookFor(circle.id, circleBookId)}
                  />
                ))}
              </>
            )}
            <OfflineProtocolBadge style={styles.builtWith} />
          </PageScroll>
        )}
      </UnderHeader>
    </View>
  );
}

const useStyles = makeStyles((colors, type, fonts) => ({
  screen: { flex: 1, backgroundColor: colors.paper },
  scroll: { flex: 1 },
  content: { padding: spacing.md, gap: spacing.lg, flexGrow: 1 },
  /** At the very bottom, however few circles there are. */
  builtWith: { marginTop: 'auto' },
  request: { gap: 6 },
  requestHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.row,
  },
  requestText: { ...type.body, color: colors.ink, flex: 1 },
  strong: { fontFamily: fonts.semiBold },
  circleName: { fontFamily: fonts.regular },
  requestActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.sm,
  },
  requestError: {
    ...type.footnote,
    color: colors.danger,
    paddingHorizontal: spacing.md,
  },
  skeletonRow: {
    minHeight: sizes.row,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.row,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
  },
  skeletonText: { flex: 1, gap: spacing.sm },
  logPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    height: PILL,
    borderRadius: PILL / 2,
    paddingHorizontal: spacing.row,
    backgroundColor: colors.buckramSoft,
  },
  logPillPressed: { backgroundColor: colors.buckramSoftPressed },
  logPillText: {
    ...type.subhead,
    fontFamily: fonts.semiBold,
    color: colors.buckram,
  },
  card: {
    borderRadius: radius.lg,
    backgroundColor: colors.leaf,
  },
  cardPressed: { opacity: 0.85 },
  band: {
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.row,
  },
  /** Room under the name for the shelf's covers to rest on the band. */
  bandPainted: { minHeight: 88, overflow: 'hidden', alignItems: 'flex-end' },
  bandShade: { backgroundColor: colors.scrim },
  bandUnderShelf: { paddingBottom: spacing.row + circleStrip.overlap },
  bandName: {
    ...type.title3,
    fontFamily: fonts.semiBold,
    color: colors.giltBright,
    flex: 1,
  },
  bandPill: { backgroundColor: colors.onBindingSoft },
  bandPillText: { color: colors.onBinding },
  books: { padding: spacing.md, gap: spacing.md },
  bookMeta: { ...type.footnote, color: colors.faded },
  /** The shelf runs edge to edge, over the foot of the band. */
  shelf: {
    marginTop: -circleStrip.overlap,
    marginHorizontal: -spacing.md,
    paddingBottom: spacing.sm,
  },
  /** Create and Join always come after the circles. */
}));
