// SPDX-License-Identifier: AGPL-3.0-or-later
import React, { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import type { BindingName } from '../../domain/bindings';
import type { ReaderProfile } from '../../domain/profiles';
import { readingWindow } from '../../domain/readingWindow';
import type { BookMeta } from '../../domain/types';
import { useIdentity } from '../../stores/identity';
import { useChat } from '../../stores/chat';
import { useCircle } from '../../stores/circle';
import { useCirclePhotos } from '../../stores/circlePhotos';
import { useCircles } from '../../stores/circles';
import { useLibrary } from '../../stores/library';
import { chooseCircleProfile } from '../../stores/profileSync';
import { useProfiles } from '../../stores/profiles';
import { useStats } from '../../stores/stats';
import { PageScroll } from '../../ui/PageScroll';
import { StatusLine } from '../../ui/StatusLine';
import { BindingFill } from '../../ui/BindingFill';
import { HeaderBack } from '../../ui/HeaderButton';
import { backgroundById } from '../../domain/circleBackground';
import { BookCover } from '../../ui/BookCover';
import { EmptyState } from '../../ui/EmptyState';
import { formatDate, isoFromDate } from '../../ui/format';
import { Group, Row } from '../../ui/Group';
import { GrowSheet } from '../../ui/GrowSheet';
import {
  CheckIcon,
  CircleIcon,
  LogIcon,
  PersonAddIcon,
  PlusIcon,
  PrintBookIcon,
  QrCodeIcon,
} from '../../ui/icons';
import { useNavigationStyles } from '../../ui/navigation';
import { ProgressBar } from '../../ui/ProgressBar';
import { SkeletonLine } from '../../ui/Skeleton';
import {
  bindings,
  pictureColours,
  insets,
  makeStyles,
  radius,
  sizes,
  spacing,
  tabular,
  useColors,
} from '../../ui/theme';
import { meshErrorText, shortAddress } from '../meshErrorText';
import { SyncLine } from '../SyncLine';
import { useSyncProblem } from '../../stores/syncHealth';
import { UnderHeader } from '../../ui/UnderHeader';
import type { CirclesParams } from '../circles/CirclesNavigator';
import { openLogFor } from '../log/openLog';
import { BackgroundPicker } from './BackgroundPicker';
import { PaintingPlacer } from './PaintingPlacer';
import { CircleSummary, Leaderboard } from './Leaderboard';
import { ReadersRow } from './ReadersRow';
import { SuggestedBooks } from './SuggestedBooks';
import { useDialInset } from '../../ui/dialInset';
import type { CircleBook } from '../../domain/circleBooks';
import { useShelfMatch } from './shelfBook';
import { useConfirm } from '../../ui/useConfirm';
import { HeldCover } from '../HeldCover';
import { holdBook, shelfBookOf } from '../holdBook';

type Props = NativeStackScreenProps<CirclesParams, 'CircleInfo'>;

/** The schedule of a circle book, for its bar: Day 12 of 30, Finish by 14 Dec. */
export function scheduleLine(
  book: BookMeta,
  today: string,
): { label: string; detail: string; elapsed: number } {
  const window = readingWindow(book.startDate, book.targetFinish, today);
  if (window.phase === 'before') {
    return {
      label: `Starts ${formatDate(book.startDate, false)}`,
      detail: `${window.totalDays} days`,
      elapsed: 0,
    };
  }
  if (window.phase === 'after') {
    return {
      label: 'Past the finish date',
      detail: `Ended ${formatDate(book.targetFinish, false)}`,
      elapsed: 1,
    };
  }
  return {
    label: `Day ${window.day} of ${window.totalDays}`,
    detail: `Finish by ${formatDate(book.targetFinish, false)}`,
    elapsed: window.elapsed,
  };
}

/**
 * Circle info, opened from the circle's chat bar, as a group's info in Messages or WhatsApp: the
 * book's title page, Log reading, members, the circle code, Invite, the circle's numbers and
 * leaderboard, the details, and Leave.
 */
export function CircleScreen({ navigation }: Props) {
  const colors = useColors();
  const { headerTitleStyle } = useNavigationStyles();
  const [clothHeight, setClothHeight] = useState(0);
  const styles = useStyles();
  const { ask, sheet } = useConfirm();
  const { match, sheet: shelfSheet } = useShelfMatch();
  // The dial floats over the screen: the content ends above it.
  const dialPad = useDialInset();
  const activeCircleId = useCircles(state => state.activeCircleId);
  const alarmActor = useCircles(state =>
    state.activeCircleId ? state.alarms[state.activeCircleId] : undefined,
  );
  const name = useCircle(state => state.name);
  const tooBig = useCircle(state => state.tooBig);
  const syncProblem = useSyncProblem();
  const background = useCircle(state => state.background);
  const setBackground = useCircle(state => state.setBackground);
  const backgroundPlace = useCircle(state => state.backgroundPlace);
  const setBackgroundPlace = useCircle(state => state.setBackgroundPlace);
  const backgroundInfo = backgroundById(background);
  const sharedAll = useCircle(state => state.shared);
  const chosenBookId = useCircle(state => state.bookId);
  /** A giver's name as the circle last showed it, or their short address once they've left. */
  const memberName = (address: string) =>
    members.find(m => m.address === address)?.name ?? shortAddress(address);
  const sharedHere = sharedAll.filter(
    c => c.kind !== 'cover' && c.book === chosenBookId,
  );
  const book = useCircle(state => state.book);
  const binding = useCircle(state => state.binding);
  const books = useCircle(state => state.books);
  const reading = useCircle(state => state.reading);
  const bookId = useCircle(state => state.bookId);
  const selectBook = useCircle(state => state.selectBook);
  const covers = useCircle(state => state.covers);
  /** Photos an admin shares of their own copy (2026-12-30). */
  const sharedCopy = useCirclePhotos(state =>
    bookId && state.circle === activeCircleId
      ? state.copies[bookId]
      : undefined,
  );
  useEffect(() => {
    if (activeCircleId)
      useCirclePhotos
        .getState()
        .load(activeCircleId)
        .catch(warning => console.warn('[circle] photos', warning));
  }, [activeCircleId]);
  const chatUnread = useChat(state => state.unread);
  const links = useLibrary(state => state.links);
  const readCircleBook = useLibrary(state => state.readCircleBook);
  const [joining, setJoining] = useState(false);
  const members = useCircle(state => state.members);
  const myRole = useCircle(state => state.myRole);
  const isLastAdmin = useCircle(state => state.isLastAdmin);
  const leave = useCircle(state => state.leave);
  const statsMembers = useStats(state => state.members);
  const summary = useStats(state => state.summary);
  const me = useIdentity(state => state.address);
  const profiles = useProfiles(state => state.profiles);
  const [shownProfile, setShownProfile] = useState<ReaderProfile | null>(
    profiles[0] ?? null,
  );
  const [pickingProfile, setPickingProfile] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const today = useMemo(() => isoFromDate(new Date()), []);

  useEffect(() => {
    if (!activeCircleId || profiles.length === 0) {
      setShownProfile(null);
      return;
    }
    let live = true;
    useProfiles
      .getState()
      .forCircle(activeCircleId)
      .then(profile => {
        if (live) setShownProfile(profile ?? profiles[0] ?? null);
      })
      .catch(() => {
        if (live) setShownProfile(profiles[0] ?? null);
      });
    return () => {
      live = false;
    };
  }, [activeCircleId, profiles]);

  async function pickProfile(profile: ReaderProfile) {
    if (!activeCircleId) return;
    setPickingProfile(false);
    setShownProfile(profile);
    try {
      await chooseCircleProfile(activeCircleId, profile.id);
      await useCircle.getState().load(activeCircleId);
    } catch (e) {
      setError(meshErrorText(e));
    }
  }

  useLayoutEffect(() => {
    // The cloth runs up behind the bar, so its title, Back and the status bar turn to a fresh page.
    const onCloth = binding !== null && book !== null;
    navigation.setOptions({
      title: activeCircleId && name ? `${name} info` : 'Circle info',
      headerTintColor: onCloth ? colors.onBinding : undefined,
      headerTitleStyle: onCloth
        ? { ...headerTitleStyle, color: colors.onBinding }
        : headerTitleStyle,
      headerLeft: ({ canGoBack }: { canGoBack?: boolean }) =>
        canGoBack ? (
          <HeaderBack
            color={onCloth ? colors.onBinding : undefined}
            onPress={() => navigation.goBack()}
          />
        ) : null,
      statusBarStyle: onCloth
        ? 'light'
        : colors.statusBar === 'light-content'
        ? 'light'
        : 'dark',
    });
  }, [
    navigation,
    activeCircleId,
    name,
    binding,
    book,
    colors.onBinding,
    colors.statusBar,
    headerTitleStyle,
  ]);

  if (!activeCircleId) {
    return (
      <EmptyState
        icon={CircleIcon}
        title="No circle open"
        text="Pick one of your circles."
      />
    );
  }

  const chosen = books.find(b => b.id === bookId) ?? null;
  const readers = bookId
    ? members
        .filter(m => reading[m.address]?.bookIds.includes(bookId))
        .map(m => ({
          address: m.address,
          name: m.name ?? shortAddress(m.address),
        }))
    : [];
  const readingIn = links.find(
    link => link.circleId === activeCircleId && link.circleBookId === bookId,
  )?.bookId;

  /** "I'm reading this": your own copy of it, asking when that isn't sure, or a new book. */
  function startReading() {
    if (!chosen || !activeCircleId) return;
    match({ circleId: activeCircleId, book: chosen.book }, choice =>
      join(activeCircleId, chosen, choice.libraryBookId),
    );
  }

  async function join(
    circleId: string,
    circleBook: CircleBook,
    libraryBookId: string | null,
  ) {
    setJoining(true);
    setError(null);
    try {
      await readCircleBook(circleId, circleBook, libraryBookId ?? undefined);
    } catch (e) {
      setError(meshErrorText(e));
    } finally {
      setJoining(false);
    }
  }

  const isAdmin = myRole === 'admin';
  const actorName =
    members.find(m => m.address === alarmActor)?.name ??
    (alarmActor ? shortAddress(alarmActor) : '');
  const schedule = book ? scheduleLine(book, today) : null;
  const icon = { color: colors.buckram, size: sizes.rowIcon };

  function confirmLeave() {
    ask({
      message:
        "You won't get this circle's news any more. What you shared stays with them.",
      action: {
        title: 'Leave circle',
        destructive: true,
        onPress: () => {
          leave().catch(e => setError(meshErrorText(e)));
        },
      },
    });
  }

  return (
    <View style={styles.screen}>
      <UnderHeader
        shown={syncProblem !== null || tooBig}
        lines={
          <>
            <SyncLine />
            {tooBig ? (
              <StatusLine
                text="Part of this circle has grown too big to pass between phones."
                tone="danger"
              />
            ) : null}
          </>
        }
      >
        <PageScroll
          style={styles.scroll}
          contentContainerStyle={[styles.content, { paddingBottom: dialPad }]}
        >
          {isAdmin && alarmActor && (
            <View style={styles.alarm} accessibilityRole="alert">
              <Text style={styles.alarmText}>
                {actorName} changed who's in the circle, but isn't an admin.
              </Text>
            </View>
          )}

          {/* The cloth runs to the very top of the screen, behind the bar and the books above it. */}
          <View
            style={styles.clothTop}
            onLayout={event => setClothHeight(event.nativeEvent.layout.height)}
          >
            {book && binding ? (
              <ClothRise binding={binding} height={clothHeight} />
            ) : null}
            {(books.length > 1 || myRole !== null) && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.shelfScroll}
                contentContainerStyle={styles.shelf}
                accessibilityRole="tablist"
              >
                {books.map(b => (
                  <Pressable
                    key={b.id}
                    accessibilityRole="tab"
                    accessibilityLabel={
                      chatUnread[b.id]
                        ? `${b.book.title}, ${chatUnread[b.id]} unread`
                        : b.book.title
                    }
                    accessibilityState={{ selected: b.id === bookId }}
                    onPress={() => selectBook(b.id)}
                    {...holdBook(shelfBookOf(activeCircleId, b.id))}
                    style={styles.shelfBook}
                  >
                    <BookCover binding={b.binding} image={covers[b.id]} />
                    {(chatUnread[b.id] ?? 0) > 0 && (
                      <View style={styles.unreadDot} />
                    )}
                    <View
                      style={[
                        styles.shelfMark,
                        b.id === bookId && styles.shelfMarkOn,
                      ]}
                    />
                  </Pressable>
                ))}
                {myRole !== null && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={isAdmin ? 'Add a book' : 'Suggest a book'}
                    onPress={() =>
                navigation.navigate(
                  'AddCircleBook',
                  isAdmin ? undefined : { suggest: true },
                )
              }
                    style={styles.shelfBook}
                  >
                    <View style={styles.addCover}>
                      <PlusIcon color={colors.buckram} size={18} />
                    </View>
                    <View style={styles.shelfMark} />
                  </Pressable>
                )}
              </ScrollView>
            )}

            {/* The title page: the book in its binding, a gilt rule, then the schedule. */}
            <View style={styles.titlePage}>
              {book && binding ? (
                <View style={styles.cloth}>
                  <HeldCover bookId={readingIn} label={book.title}>
                    <BookCover
                      binding={binding}
                      size="title"
                      title={book.title}
                      image={bookId ? covers[bookId] : undefined}
                      printed={books.find(b => b.id === bookId)?.size}
                    />
                  </HeldCover>
                  <View style={styles.titleText}>
                    <Text
                      style={styles.bookTitle}
                      numberOfLines={3}
                      accessibilityRole="header"
                    >
                      {book.title}
                    </Text>
                    <Text style={styles.author}>{book.author}</Text>
                    <Text style={styles.pages}>{book.totalPages} pages</Text>
                  </View>
                </View>
              ) : (
                <View style={[styles.cloth, styles.waiting]}>
                  <BookCover binding={null} size="title" />
                  <View style={styles.waitingText}>
                    <SkeletonLine width="80%" />
                    <SkeletonLine width="50%" />
                    <Text style={styles.waitingNote}>
                      The book's details aren't here yet. They come when you're
                      near someone in the circle.
                    </Text>
                  </View>
                </View>
              )}
              <View style={styles.giltRule} />
              {schedule && (
                <View style={styles.schedule}>
                  <View style={styles.scheduleText}>
                    <Text style={styles.scheduleLabel}>{schedule.label}</Text>
                    <Text style={styles.scheduleLabel}>{schedule.detail}</Text>
                  </View>
                  <ProgressBar
                    value={schedule.elapsed}
                    binding={binding}
                    label="Reading dates"
                  />
                </View>
              )}
              <ReadersRow readers={readers} />
            </View>

            <SuggestedBooks
              onChange={suggestionId =>
                navigation.navigate('AddCircleBook', { suggestionId })
              }
              onCopy={id => navigation.navigate('CircleCopy', { bookId: id })}
            />

            <Group inset={insets.icon}>
              {book &&
                (readingIn ? (
                  <Row
                    title="Log reading"
                    chevron
                    left={<LogIcon {...icon} />}
                    onPress={() => openLogFor(readingIn)}
                  />
                ) : (
                  <Row
                    title={
                      joining ? 'Adding to your shelf…' : "I'm reading this"
                    }
                    tone="accent"
                    disabled={joining}
                    left={<LogIcon {...icon} />}
                    accessibilityLabel={`I'm reading ${book.title}`}
                    onPress={startReading}
                  />
                ))}
              {sharedCopy && bookId ? (
                <Row
                  title={
                    sharedCopy.by === me
                      ? 'Your photos of this book'
                      : `${memberName(sharedCopy.by)}'s copy of this book`
                  }
                  chevron
                  left={<PrintBookIcon {...icon} />}
                  onPress={() => navigation.navigate('CircleCopy', { bookId })}
                />
              ) : null}
              <Row
                title={`Members (${members.length})`}
                chevron
                left={<CircleIcon {...icon} />}
                onPress={() => navigation.navigate('Members')}
              />
              <Row
                title="Show circle code"
                chevron
                left={<QrCodeIcon {...icon} />}
                onPress={() => navigation.navigate('CircleCode')}
              />
              {isAdmin && (
                <Row
                  title="Invite"
                  chevron
                  left={<PersonAddIcon {...icon} />}
                  onPress={() => navigation.navigate('Invite')}
                />
              )}
            </Group>

            {summary && summary.visible > 0 && (
              <CircleSummary summary={summary} />
            )}
            {statsMembers.length > 0 && (
              <Leaderboard members={statsMembers} me={me} />
            )}
          </View>

          {book && (
            <Group header="Details">
              <Row title="Started" value={formatDate(book.startDate)} />
              <Row title="Finish by" value={formatDate(book.targetFinish)} />
              <Row title="Your role" value={isAdmin ? 'Admin' : 'Member'} />
              {isAdmin && bookId && (
                <Row
                  title="Edit book"
                  chevron
                  onPress={() =>
                    navigation.navigate('AddCircleBook', { bookId })
                  }
                />
              )}
            </Group>
          )}

          {/* What members shared about this book (0.11.0): kept even when they leave. */}
          {sharedHere.length > 0 ? (
            <Group header="Shared with the circle">
              {sharedHere.map(c =>
                c.kind === 'cover' ? null : (
                  <Row
                    key={`${c.by}.${c.key}`}
                    title={c.kind === 'quote' ? `“${c.text}”` : c.text}
                    subtitle={[
                      memberName(c.by),
                      c.kind === 'quote' && c.page ? `p. ${c.page}` : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  />
                ),
              )}
            </Group>
          ) : null}

          {/* Admins pick the circle's painting; everyone sees it (0.11.0). */}
          {isAdmin ? (
            <Group
              header="Background"
              footer={
                backgroundInfo
                  ? `${backgroundInfo.title}, ${backgroundInfo.artist}, ${backgroundInfo.year}. Everyone in the circle sees it.`
                  : 'Everyone in the circle sees the painting you choose.'
              }
            >
              <BackgroundPicker
                value={background}
                onChange={id => {
                  setBackground(id).catch(e => setError(meshErrorText(e)));
                }}
              />
              {background !== null && backgroundInfo ? (
                <PaintingPlacer
                  id={background}
                  name={name ?? ''}
                  place={backgroundPlace}
                  onPlace={place => {
                    setBackgroundPlace(place).catch(e =>
                      setError(meshErrorText(e)),
                    );
                  }}
                />
              ) : null}
            </Group>
          ) : backgroundInfo ? (
            <Group header="Background">
              <Row title={backgroundInfo.title} value={backgroundInfo.artist} />
            </Group>
          ) : null}

          {profiles.length > 1 && shownProfile && (
            <Group
              inset={insets.plain}
              footer={`This circle sees ${shownProfile.label}.`}
            >
              <Row
                title="Shown as"
                value={shownProfile.label}
                chevron
                onPress={() => setPickingProfile(true)}
              />
            </Group>
          )}

          <Group
            footer={
              error ??
              (isLastAdmin
                ? "You're the only admin. Make someone else an admin, then you can leave."
                : null)
            }
            footerTone={error ? 'danger' : 'muted'}
          >
            <Row
              title="Leave circle"
              tone="danger"
              centered
              disabled={isLastAdmin}
              onPress={confirmLeave}
            />
          </Group>
        </PageScroll>
        {sheet}
        {shelfSheet}

        <GrowSheet
          visible={pickingProfile}
          from={null}
          title="Shown as"
          onClose={() => setPickingProfile(false)}
        >
          <Group
            inset={insets.icon}
            footer={`Choose which profile ${name ?? 'this circle'} sees.`}
          >
            {profiles.map(p => (
              <Row
                key={p.id}
                title={p.label}
                subtitle={`@${p.handle}`}
                left={
                  <View
                    style={[
                      styles.profileDot,
                      { backgroundColor: pictureColours[p.colour].fill },
                    ]}
                  />
                }
                right={
                  p.id === shownProfile?.id ? (
                    <CheckIcon color={colors.buckram} size={18} />
                  ) : undefined
                }
                onPress={() => pickProfile(p)}
              />
            ))}
          </Group>
        </GrowSheet>
      </UnderHeader>
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  screen: { flex: 1, backgroundColor: colors.paper },
  scroll: { flex: 1 },
  content: { padding: spacing.md, gap: spacing.lg, paddingBottom: spacing.xl },
  alarm: {
    backgroundColor: colors.warningSoft,
    borderRadius: radius.md,
    paddingVertical: spacing.row,
    paddingHorizontal: spacing.md,
  },
  alarmText: { ...type.subhead, color: colors.warning },
  // Full width: the title page runs to both edges of the screen.
  // The strip of books and the title page share one block that runs to both edges and up under the bar.
  clothTop: {
    marginHorizontal: -spacing.md,
    marginTop: -spacing.md,
    paddingTop: spacing.md,
    gap: spacing.row,
  },
  titlePage: { gap: spacing.row },
  shelfScroll: { marginBottom: -spacing.sm },
  shelf: { gap: spacing.row, paddingHorizontal: spacing.md },
  shelfBook: { alignItems: 'center', gap: spacing.xs },
  shelfMark: { width: 24, height: 2, borderRadius: 1 },
  shelfMarkOn: { backgroundColor: colors.gilt },
  // A book whose chat has unread messages: one buckram dot on its corner, like the dial's.
  unreadDot: {
    position: 'absolute',
    top: -3,
    right: -3,
    width: 9,
    height: 9,
    borderRadius: 4.5,
    backgroundColor: colors.buckram,
  },
  addCover: {
    width: 34,
    height: 48,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.rule,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cloth: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.md,
    paddingVertical: spacing.card,
    paddingHorizontal: spacing.md,
    overflow: 'hidden',
  },
  titleText: { flex: 1 },
  bookTitle: { ...type.title2, color: colors.giltBright },
  author: { ...type.subhead, color: colors.onBinding, marginTop: 2 },
  pages: {
    ...type.footnote,
    ...tabular,
    color: colors.onBinding,
    marginTop: 6,
  },
  waiting: { alignItems: 'center' },
  waitingText: { flex: 1, gap: spacing.sm },
  waitingNote: { ...type.subhead, color: colors.faded, marginTop: spacing.xs },
  giltRule: {
    height: 1,
    backgroundColor: colors.gilt,
    marginHorizontal: spacing.md,
    marginTop: -spacing.row,
  },
  schedule: { gap: spacing.sm, paddingHorizontal: spacing.md },
  scheduleText: { flexDirection: 'row', justifyContent: 'space-between' },
  scheduleLabel: { ...type.footnote, ...tabular, color: colors.faded },
  profileDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    marginHorizontal: (24 - 12) / 2,
  },
}));

/** How far the cloth runs on above its block: more than any phone's bar and status area. */
const RISE = 400;

/**
 * The binding's cloth for the block, plus a strip of it rising above the block to the top of the
 * screen. The strip takes the gradient's colours along the block's top edge, so the two meet
 * without a seam.
 */
function ClothRise({
  binding,
  height,
}: {
  binding: BindingName;
  height: number;
}) {
  const { light, dark } = bindings[binding];
  const width = useWindowDimensions().width;
  // The block's gradient runs corner to corner, so along its top edge it ends this far on.
  const along = height > 0 ? width / (width + height) : 1;
  const topRight = mix(light, dark, along);
  return (
    <>
      <BindingFill binding={binding} />
      <Svg
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: -RISE,
          height: RISE,
        }}
      >
        <Defs>
          <LinearGradient id={`rise-${binding}`} x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor={light} />
            <Stop offset="1" stopColor={topRight} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#rise-${binding})`} />
      </Svg>
    </>
  );
}

/** A colour part of the way from one hex colour to another. */
function mix(from: string, to: string, t: number): string {
  const a = from.match(/\w\w/g)!.map(h => parseInt(h, 16));
  const b = to.match(/\w\w/g)!.map(h => parseInt(h, 16));
  const c = a.map((v, k) => Math.round(v + (b[k] - v) * t));
  return `#${c.map(v => v.toString(16).padStart(2, '0')).join('')}`;
}
