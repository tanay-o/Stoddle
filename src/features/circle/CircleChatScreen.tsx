// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A circle, as a group chat in Messages or WhatsApp. The bar names the circle and opens Circle
 * info; under it the circle's books, the chosen book's title and the schedule's progress; then a
 * switch between that book's chat and the circle's own; then the conversation and the composer.
 * Members, the circle code, the leaderboard and the rest live in Circle info.
 */
import React, { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useColorScheme,
  View,
} from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import type { CircleBook } from '../../domain/circleBooks';
import { useShelfMatch } from './shelfBook';
import { useChat } from '../../stores/chat';
import { useCircle } from '../../stores/circle';
import { useCircles } from '../../stores/circles';
import { useLibrary } from '../../stores/library';
import { BookCover } from '../../ui/BookCover';
import { backgroundPicture } from '../../ui/circleBackgrounds';
import { useHeaderHeight } from '@react-navigation/elements';
import { PaintingBackdrop } from '../../ui/PaintingBackdrop';
import { EmptyState } from '../../ui/EmptyState';
import { isoFromDate } from '../../ui/format';
import { CircleIcon, MoreIcon, PlusIcon } from '../../ui/icons';
import { ProgressBar } from '../../ui/ProgressBar';
import {
  clothTone,
  makeStyles,
  radius,
  spacing,
  tabular,
  ThemeChoiceProvider,
  useThemeChoice,
  useColors,
} from '../../ui/theme';
import { ChatThread } from '../chat/ChatThread';
import type { CirclesParams } from '../circles/CirclesNavigator';
import { HeaderButton } from '../../ui/HeaderButton';
import { meshErrorText } from '../meshErrorText';
import { openLogFor } from '../log/openLog';
import { SyncLine } from '../SyncLine';
import { useWalkthroughTarget } from '../walkthrough/targets';
import { useWalkthroughVisit } from '../walkthrough/useWalkthroughVisit';
import { scheduleLine } from './CircleScreen';
import { holdBook, shelfBookOf } from '../holdBook';

type Props = NativeStackScreenProps<CirclesParams, 'CircleHome'>;

type Thread = 'book' | 'circle';

/** The bar's title: the circle and its members, a button to Circle info. */
function CircleTitle({
  title,
  count,
  onPress,
}: {
  title: string;
  count: number;
  onPress: () => void;
}) {
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, circle info`}
      onPress={onPress}
      style={styles.titleButton}
      hitSlop={8}
    >
      <Text style={styles.titleName} numberOfLines={1}>
        {title}
      </Text>
      <Text style={styles.titleSub} numberOfLines={1}>
        {count === 1 ? '1 member' : `${count} members`} · tap for info
      </Text>
    </Pressable>
  );
}

function InfoButton({
  onPress,
  color,
}: {
  onPress: () => void;
  color?: string;
}) {
  return (
    <HeaderButton
      label="Circle info"
      icon={MoreIcon}
      color={color}
      onPress={onPress}
    />
  );
}

export function CircleChatScreen({ navigation, route }: Props) {
  const colors = useColors();
  const styles = useStyles();
  const { theme } = useThemeChoice();
  const activeCircleId = useCircles(state => state.activeCircleId);
  // The circle's own cloth: its chat wears it as the accent (1.0.0).
  const cloth = useCircles(
    state => state.circles.find(c => c.id === activeCircleId)?.binding,
  );
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const clothColor = cloth ? clothTone(cloth, scheme) : undefined;
  const name = useCircle(state => state.name);
  const members = useCircle(state => state.members);
  const myRole = useCircle(state => state.myRole);
  const books = useCircle(state => state.books);
  const background = useCircle(state => state.background);
  const backgroundPlace = useCircle(state => state.backgroundPlace);
  const book = useCircle(state => state.book);
  const bookId = useCircle(state => state.bookId);
  const binding = useCircle(state => state.binding);
  const covers = useCircle(state => state.covers);
  const headerHeight = useHeaderHeight();
  const selectBook = useCircle(state => state.selectBook);
  const chatUnread = useChat(state => state.unread);
  const links = useLibrary(state => state.links);
  const readCircleBook = useLibrary(state => state.readCircleBook);
  const { match, sheet } = useShelfMatch();
  const [thread, setThread] = useState<Thread>('book');
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const today = useMemo(() => isoFromDate(new Date()), []);
  const isAdmin = myRole === 'admin';
  // The one walkthrough allowed in a chat: it waits while the keyboard is up.
  useWalkthroughVisit('CircleHome');
  const bookTarget = useWalkthroughTarget('circle.book');
  const chatTarget = useWalkthroughTarget('circle.chat');

  // A conversation gets the whole screen, as in Messages: no dial.
  useEffect(() => {
    const tabs = navigation.getParent();
    tabs?.setOptions({ tabBarStyle: { display: 'none' } });
    return () => tabs?.setOptions({ tabBarStyle: undefined });
  }, [navigation]);

  // The bar is the circle, as a group's name is in Messages: tap it for Circle info.
  useLayoutEffect(() => {
    const title = activeCircleId && name ? name : 'Circle';
    const count = members.length;
    const openInfo = () => navigation.navigate('CircleInfo');
    navigation.setOptions({
      title,
      headerTitle: () => (
        <CircleTitle title={title} count={count} onPress={openInfo} />
      ),
      headerRight: () => <InfoButton onPress={openInfo} color={clothColor} />,
    });
  }, [navigation, activeCircleId, name, members.length, clothColor]);

  // Opened from a cover on Circles: show that book once the circle's books are in.
  const askedBookId = route.params?.bookId;
  useEffect(() => {
    if (!askedBookId || !books.some(b => b.id === askedBookId)) return;
    selectBook(askedBookId);
    setThread('book');
    navigation.setParams({ bookId: undefined });
  }, [askedBookId, books, selectBook, navigation]);

  if (!activeCircleId) {
    return (
      <EmptyState
        icon={CircleIcon}
        title="No circle open"
        text="Pick one of your circles."
      />
    );
  }

  const readingIn = links.find(
    link => link.circleId === activeCircleId && link.circleBookId === bookId,
  )?.bookId;
  const schedule = book ? scheduleLine(book, today) : null;
  const bookUnread = bookId ? chatUnread[bookId] ?? 0 : 0;
  const circleUnread = chatUnread[''] ?? 0;
  const showing: Thread = bookId ? thread : 'circle';

  function startReading() {
    const chosen = books.find(b => b.id === bookId);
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

  const picture = backgroundPicture(background);
  const header = (
    <View
      style={[
        styles.header,
        { paddingTop: headerHeight + spacing.sm },
        picture !== null && styles.headerPainted,
      ]}
    >
      {/* The circle's painting, faint behind the header so its text still reads. */}
      {picture !== null ? (
        <PaintingBackdrop
          testID="circle-chat-background"
          id={background!}
          focus={backgroundPlace.chat}
          style={styles.painting}
        />
      ) : null}
      <SyncLine />
      {(books.length > 1 || myRole !== null) && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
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
              onPress={() => {
                selectBook(b.id);
                setThread('book');
              }}
              {...holdBook(shelfBookOf(activeCircleId, b.id))}
              style={styles.shelfBook}
            >
              <BookCover binding={b.binding} image={covers[b.id]} />
              {(chatUnread[b.id] ?? 0) > 0 && <View style={styles.unreadDot} />}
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

      {book ? (
        <View
          ref={bookTarget.ref}
          onLayout={bookTarget.onLayout}
          style={styles.bookLine}
        >
          <View style={styles.bookText}>
            <Text
              style={styles.bookTitle}
              numberOfLines={1}
              accessibilityRole="header"
            >
              {book.title}
            </Text>
            <Text style={styles.bookAuthor} numberOfLines={1}>
              {book.author}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              readingIn ? 'Log reading' : `I'm reading ${book.title}`
            }
            disabled={joining}
            onPress={() => (readingIn ? openLogFor(readingIn) : startReading())}
            style={({ pressed }) => [
              styles.pill,
              !readingIn && styles.pillAccent,
              pressed && styles.pressed,
            ]}
          >
            <Text
              style={[styles.pillText, !readingIn && styles.pillTextAccent]}
            >
              {readingIn ? 'Log' : joining ? 'Adding…' : "I'm reading"}
            </Text>
          </Pressable>
        </View>
      ) : (
        <Text style={styles.waiting}>
          {name !== null && books.length === 0
            ? isAdmin
              ? 'Chat and meetups. Add a book whenever you like.'
              : 'Chat and meetups. No book yet. You can suggest one.'
            : "The book's details aren't here yet. They come when you're near someone in the circle."}
        </Text>
      )}
      {schedule && (
        <View style={styles.schedule}>
          <ProgressBar
            thin
            value={schedule.elapsed}
            binding={binding}
            label="Reading dates"
          />
          <View style={styles.scheduleText}>
            <Text style={styles.scheduleLabel}>{schedule.label}</Text>
            <Text style={styles.scheduleLabel}>{schedule.detail}</Text>
          </View>
        </View>
      )}
      {error && <Text style={styles.error}>{error}</Text>}

      {bookId && (
        <View
          ref={chatTarget.ref}
          onLayout={chatTarget.onLayout}
          style={styles.switch}
          accessibilityRole="tablist"
        >
          {(
            [
              ['book', book ? book.title : 'Book chat', bookUnread],
              ['circle', 'Circle chat', circleUnread],
            ] as const
          ).map(([value, label, unread]) => {
            const on = showing === value;
            return (
              <Pressable
                key={value}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                accessibilityLabel={
                  unread ? `${label}, ${unread} unread` : label
                }
                onPress={() => setThread(value)}
                style={[styles.switchItem, on && styles.switchItemOn]}
              >
                <Text
                  style={[styles.switchText, on && styles.switchTextOn]}
                  numberOfLines={1}
                >
                  {label}
                </Text>
                {unread > 0 && (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>{unread}</Text>
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );

  const chat = (
    <>
      <ChatThread
        circleId={activeCircleId}
        bookId={showing === 'book' ? bookId : null}
        header={header}
        floating
      />
      {sheet}
    </>
  );
  return cloth ? (
    <ThemeChoiceProvider value={{ theme, accent: cloth, cloth: true }}>
      {chat}
    </ThemeChoiceProvider>
  ) : (
    chat
  );
}

const useStyles = makeStyles((colors, type, fonts) => ({
  titleButton: { alignItems: 'center', maxWidth: 240 },
  titleName: { ...type.navTitle, color: colors.ink },
  titleSub: { ...type.caption, color: colors.faded },
  headerPainted: { overflow: 'hidden' },
  painting: { opacity: 0.22 },
  header: {
    gap: spacing.sm,
    paddingBottom: spacing.sm,
    backgroundColor: colors.paper,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.rule,
  },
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
  bookLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  bookText: { flex: 1 },
  bookTitle: { ...type.title3, color: colors.ink },
  bookAuthor: { ...type.footnote, color: colors.faded },
  waiting: {
    ...type.footnote,
    color: colors.faded,
    paddingHorizontal: spacing.md,
  },
  pill: {
    paddingHorizontal: spacing.row,
    paddingVertical: 6,
    borderRadius: radius.bubble,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.rule,
    backgroundColor: colors.leaf,
  },
  pillAccent: { backgroundColor: colors.buckram, borderColor: colors.buckram },
  pillText: {
    ...type.subhead,
    fontFamily: fonts.semiBold,
    color: colors.buckram,
  },
  pillTextAccent: { color: colors.onAccent },
  pressed: { opacity: 0.6 },
  schedule: { gap: 4, paddingHorizontal: spacing.md },
  scheduleText: { flexDirection: 'row', justifyContent: 'space-between' },
  scheduleLabel: { ...type.caption, ...tabular, color: colors.faded },
  error: {
    ...type.footnote,
    color: colors.danger,
    paddingHorizontal: spacing.md,
  },
  switch: {
    flexDirection: 'row',
    gap: spacing.xs,
    marginHorizontal: spacing.md,
    padding: 3,
    borderRadius: radius.bubble,
    backgroundColor: colors.rule,
  },
  switchItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingVertical: 6,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.bubble,
  },
  switchItemOn: { backgroundColor: colors.leaf },
  switchText: {
    ...type.footnote,
    fontFamily: fonts.semiBold,
    color: colors.faded,
    flexShrink: 1,
  },
  switchTextOn: { color: colors.ink },
  badge: {
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.buckram,
  },
  badgeText: { ...type.caption, ...tabular, color: colors.onAccent },
}));
