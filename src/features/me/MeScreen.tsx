// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Me (0.10.0; laid out again in 1.1, F16, to the user's design): your page as a reader. At the top
 * your picture, with an edit button for your profiles (`ProfilesSheet`) and the QR badge for your
 * code, beside your name, which you edit right there, and your About line; then your Bloom. Under
 * them three numbers, the calendar of the days you read with your streak, your goals, and Show more stats,
 * which opens Reading stats in place. Then your current reads, the shelf wheel of your piles and
 * lists (`ListWheel`), your reading in your circle when you have one, and your favourites.
 */
import React, { useMemo, useRef, useState } from 'react';
import type { ComponentRef } from 'react';
import {
  Pressable,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import Animated, {
  FadeIn,
  LinearTransition,
  useReducedMotion,
} from 'react-native-reanimated';

import { tabGems } from '../tabGems';
import { useDialPageGems, useDialScroll } from '../dialPageGems';
import { useWalkthroughTarget } from '../walkthrough/targets';
import { useWalkthroughVisit } from '../walkthrough/useWalkthroughVisit';
import { bindingForTitle } from '../../domain/bindings';
import type { Rect } from '../../domain/coverFlight';
import { DURATION } from '../../domain/motionValues';
import { pileOf } from '../../domain/library';
import type { BookStatus } from '../../domain/library';
import { LIST_NAME_MAX, cleanListName, shelfEntries } from '../../domain/lists';
import { meStats } from '../../domain/meStats';
import { useBloom } from '../../stores/bloom';
import { useCircle } from '../../stores/circle';
import { changeMyName } from '../../stores/circles';
import { useFriends } from '../../stores/friends';
import { useIdentity } from '../../stores/identity';
import { useLibrary, useShownBooks } from '../../stores/library';
import { useShelfBooks } from '../../stores/loans';
import { useLists } from '../../stores/lists';
import { useProfiles } from '../../stores/profiles';
import { deviceTimeZone, useStats } from '../../stores/stats';
import { PageScroll } from '../../ui/PageScroll';
import { Avatar } from '../../ui/Avatar';
import { useDialInset } from '../../ui/dialInset';
import { haptics } from '../../ui/haptics';
import { Group, Row } from '../../ui/Group';
import {
  BloomIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  PencilIcon,
  QrCodeIcon,
} from '../../ui/icons';
import { measureInWindow } from '../../ui/measure';
import { TextPrompt } from '../../ui/TextPrompt';
import {
  MIN_TAP,
  makeStyles,
  radius,
  sizes,
  spacing,
  useColors,
} from '../../ui/theme';
import { GoalsCard } from '../goals/GoalsCard';
import { PILE_TITLES } from '../log/piles';
import { CurrentReads } from './CurrentReads';
import { FavouritesBox } from './FavouritesBox';
import type { FavouriteCandidate } from './FavouritesBox';
import { ListWheel } from './ListWheel';
import { OpenShelf } from './OpenShelf';
import type { ShelfBook } from './OpenShelf';
import { ProfilesSheet } from './ProfilesSheet';
import { ReadingCalendar } from './ReadingCalendar';
import { ReadingStats } from './ReadingStats';
import { useProfileSuggestion } from './useProfileSuggestion';
import type { WheelStop } from './ListWheel';
import { nested } from '../navigationRef';
import type { MeParams } from './MeNavigator';
import { MyCodeSheet } from './MyCodeSheet';

type Props = NativeStackScreenProps<MeParams, 'MeHome'>;

const BADGE = 28;
const DOT = 8;
/** From this text size your name goes under your picture, and the numbers under each other. */
const STACK_FROM = 1.6;
const CHIP = 28;
const CHIP_ICON = 16;
const warn = (error: unknown) => console.warn('[me]', error);

export function MeScreen({ navigation }: Props) {
  const colors = useColors();
  const styles = useStyles();
  const dialPad = useDialInset();
  const name = useIdentity(state => state.name);
  const address = useIdentity(state => state.address);
  const about = useIdentity(state => state.about);
  const symbol = useIdentity(state => state.symbol);
  const colour = useIdentity(state => state.colour);
  const bloom = useBloom(state => state.balance);
  const books = useShownBooks();
  /** Without the copies lent out: they are on Lent, not on their own shelf. */
  const shelved = useShelfBooks();
  const reads = useLibrary(state => state.reads);
  const sessions = useLibrary(state => state.sessions);
  const covers = useLibrary(state => state.covers);
  const lists = useLists(state => state.lists);
  const members = useLists(state => state.members);
  const circleName = useCircle(state => state.name);
  const totalPages = useCircle(state => state.book?.totalPages ?? null);
  const mine = useStats(state => state.mine);
  const attended = useStats(state => state.myEventsAttended);
  const profiles = useProfiles(state => state.profiles);
  const activeId = useProfiles(state => state.activeId);
  const reviewDue = useFriends(state => state.reviewDue);
  const { suggestion, dismissSuggestion } = useProfileSuggestion();
  const stacked = useWindowDimensions().fontScale >= STACK_FROM;
  const [showCode, setShowCode] = useState(false);
  const [showProfiles, setShowProfiles] = useState(false);
  const [editFrom, setEditFrom] = useState<Rect | null>(null);
  const editBadge = useRef<ComponentRef<typeof View>>(null);
  const [showStats, setShowStats] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [naming, setNaming] = useState(false);

  // Me's gems (0.12.0): Settings in place of the gear, and your code.
  const dialScroll = useDialScroll();
  useWalkthroughVisit('MeHome');
  const bloomTarget = useWalkthroughTarget('me.bloom');
  useDialPageGems(
    navigation,
    tabGems('Me', {
      settings: () => navigation.navigate('Settings'),
      code: () => setShowCode(true),
    }),
  );

  const stats = useMemo(
    () => ({
      ...meStats(books, reads, sessions, Date.now(), deviceTimeZone()),
      reading: pileOf(shelved, 'reading').length,
    }),
    [books, shelved, reads, sessions],
  );

  const stops: WheelStop[] = useMemo(() => {
    const byId = new Map(books.map(b => [b.id, b]));
    const coverOf = (id: string) => {
      const b = byId.get(id)!;
      return {
        id: b.id,
        binding: b.binding ?? bindingForTitle(b.title),
        title: b.title,
        image: covers[b.id],
      };
    };
    return shelfEntries(lists).map(entry => {
      if (entry.kind === 'pile') {
        const pile = pileOf(shelved, entry.status);
        return {
          key: `pile:${entry.status}`,
          title: PILE_TITLES[entry.status],
          count: pile.length,
          covers: pile.slice(0, 3).map(b => coverOf(b.id)),
        };
      }
      const ids = (members[entry.id] ?? []).filter(id => byId.has(id));
      return {
        key: `list:${entry.id}`,
        title: lists.find(l => l.id === entry.id)?.name ?? '',
        count: ids.length,
        covers: ids.slice(0, 3).map(coverOf),
      };
    });
  }, [books, shelved, covers, lists, members]);

  /** Shelves opened in place under the wheel, in the order they were opened (0.11.0). */
  const reduceMotion = useReducedMotion();
  const [openShelves, setOpenShelves] = useState<string[]>([]);
  /** Where each open shelf's fan was on the wheel when it opened, so its covers start there. */
  const [openedFrom, setOpenedFrom] = useState<Record<string, Rect | null>>({});
  const toggleShelf = (key: string, from: Rect | null = null) => {
    setOpenedFrom(all => ({ ...all, [key]: from }));
    setOpenShelves(open =>
      open.includes(key) ? open.filter(k => k !== key) : [...open, key],
    );
  };
  /** A stop's books, all of them, for its open shelf. */
  function stopBooks(key: string): ShelfBook[] {
    const [kind, id] = key.split(':') as [string, string];
    const byId = new Map(books.map(b => [b.id, b]));
    const chosen =
      kind === 'pile'
        ? pileOf(shelved, id as BookStatus)
        : (members[id] ?? [])
            .map(bookId => byId.get(bookId))
            .filter((b): b is NonNullable<typeof b> => !!b);
    return chosen.map(b => ({
      id: b.id,
      title: b.title,
      binding: b.binding ?? bindingForTitle(b.title),
      image: covers[b.id],
    }));
  }
  function openBook(id: string) {
    navigation.getParent()?.navigate('Log', nested('Book', { id }));
  }

  function openStop(key: string) {
    const [kind, id] = key.split(':') as [string, string];
    navigation
      .getParent()
      ?.navigate(
        'Log',
        nested(
          'Pile',
          kind === 'pile' ? { status: id as BookStatus } : { listId: id },
        ),
      );
  }

  function saveName() {
    const text = draft;
    setDraft(null);
    if (text === null || text.trim() === (name ?? '')) return;
    changeMyName(text)
      .then(saved =>
        setNameError(saved ? null : 'A name can have 1 to 40 characters.'),
      )
      .catch(() => setNameError("Your name didn't save. Try again."));
  }

  const activeProfile = profiles.find(p => p.id === activeId) ?? null;
  const candidateOf = (b: (typeof books)[number]): FavouriteCandidate => ({
    id: b.id,
    title: b.title,
    author: b.author,
    binding: b.binding ?? bindingForTitle(b.title),
    image: covers[b.id],
    finished: b.status === 'finished',
  });
  const candidates = books.map(candidateOf);
  const top = stats.topRated
    .map(id => books.find(b => b.id === id))
    .filter((b): b is NonNullable<typeof b> => !!b);

  return (
    <PageScroll
      onScroll={dialScroll}
      style={styles.scroll}
      contentContainerStyle={[styles.content, { paddingBottom: dialPad }]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <View style={[styles.header, stacked && styles.headerStacked]}>
        <View style={styles.picture}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Change picture"
            onPress={() => navigation.navigate('Picture')}
          >
            <Avatar
              name={name ?? '?'}
              seed={address ?? name ?? ''}
              size={sizes.avatarLarge}
              look={{ symbol, colour }}
            />
          </Pressable>
          <Pressable
            ref={editBadge}
            accessibilityRole="button"
            accessibilityLabel={
              reviewDue > 0
                ? `Edit profile, ${reviewDue} to review in Friends`
                : 'Edit profile'
            }
            accessibilityHint="Your default profile, What others see and Friends."
            onPress={() => {
              measureInWindow(editBadge.current)
                .then(setEditFrom)
                .catch(warn)
                .finally(() => setShowProfiles(true));
            }}
            style={[styles.badge, styles.badgeLeft]}
          >
            <View style={styles.badgeDisc}>
              <PencilIcon color={colors.buckram} size={BADGE * 0.55} />
            </View>
            {reviewDue > 0 && <View style={styles.badgeDot} />}
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Show my code"
            accessibilityHint="Friends scan it to add you or invite you to a circle."
            onPress={() => setShowCode(true)}
            style={[styles.badge, styles.badgeRight]}
          >
            <View style={styles.badgeDisc}>
              <QrCodeIcon color={colors.buckram} size={BADGE * 0.55} />
            </View>
          </Pressable>
        </View>
        <View style={stacked ? styles.wordsStacked : styles.words}>
          <TextInput
            testID="me-name"
            accessibilityLabel="Your name"
            value={draft ?? name ?? ''}
            onChangeText={setDraft}
            onBlur={saveName}
            onSubmitEditing={saveName}
            returnKeyType="done"
            maxLength={40}
            selectionColor={colors.buckram}
            style={styles.name}
          />
          {nameError ? (
            <Text style={styles.error} accessibilityLiveRegion="polite">
              {nameError}
            </Text>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              about === '' ? 'Add an About line' : `About: ${about}`
            }
            onPress={() => navigation.navigate('About')}
            hitSlop={spacing.sm}
          >
            <Text
              testID="me-about"
              style={about === '' ? styles.aboutEmpty : styles.about}
            >
              {about === '' ? 'Add a line about you' : about}
            </Text>
          </Pressable>
        </View>
      </View>
      <Pressable
        ref={bloomTarget.ref}
        onLayout={bloomTarget.onLayout}
        accessibilityRole="button"
        accessibilityLabel={`${bloom} Bloom`}
        accessibilityHint="Shows how you earn Bloom and what you spent it on."
        onPress={() => navigation.navigate('Bloom')}
        hitSlop={(MIN_TAP - CHIP) / 2}
        style={({ pressed }) => [styles.chip, pressed && styles.pressed]}
      >
        <BloomIcon color={colors.bloom} size={CHIP_ICON} />
        <Text style={styles.chipText}>{`${bloom} Bloom`}</Text>
        <ChevronRightIcon color={colors.faint} size={CHIP_ICON} />
      </Pressable>
      <MyCodeSheet visible={showCode} onClose={() => setShowCode(false)} />

      <ProfilesSheet
        visible={showProfiles}
        from={editFrom}
        onClose={() => setShowProfiles(false)}
        onOpen={place => navigation.navigate(place)}
      />

      <View
        testID="me-numbers"
        accessible
        accessibilityLabel={`${stats.total} Books, ${stats.finishedThisYear} Finished this year, ${stats.reading} Reading now`}
        style={[styles.numbers, stacked && styles.numbersStacked]}
      >
        <Figure value={stats.total} label="Books" inLine={stacked} />
        {!stacked && <View style={styles.divider} />}
        <Figure
          value={stats.finishedThisYear}
          label="Finished this year"
          inLine={stacked}
        />
        {!stacked && <View style={styles.divider} />}
        <Figure value={stats.reading} label="Reading now" inLine={stacked} />
      </View>

      <View>
        <ReadingCalendar
          books={books}
          sessions={sessions}
          covers={covers}
          onBook={openBook}
        />
        <GoalsCard />
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: showStats }}
          accessibilityHint="When you read, how long you sit and how fast you go."
          onPress={() => {
            haptics.choose();
            setShowStats(!showStats);
          }}
          style={({ pressed }) => [styles.more, pressed && styles.pressed]}
        >
          <Text style={styles.moreText}>
            {showStats ? 'Show fewer stats' : 'Show more stats'}
          </Text>
          <View style={showStats && styles.turned}>
            <ChevronDownIcon color={colors.buckram} size={18} />
          </View>
        </Pressable>
        {showStats && (
          <Animated.View
            entering={
              reduceMotion ? undefined : FadeIn.duration(DURATION.standard)
            }
          >
            <ReadingStats stats={stats} />
          </Animated.View>
        )}
      </View>

      {/* Everything from here slides down as the stats or a shelf open, and back up after. */}
      <Animated.View
        layout={
          reduceMotion
            ? undefined
            : LinearTransition.duration(DURATION.standard)
        }
      >
        <CurrentReads
          books={shelved}
          sessions={sessions}
          covers={covers}
          onBook={openBook}
        />
      </Animated.View>

      <View style={styles.section}>
        <Text style={styles.heading} accessibilityRole="header">
          Shelves
        </Text>
        {/* An opened shelf takes the wheel's place, and the shelves not opened go below it on the
            wheel (0.11.1, at the user's request). */}
        {openShelves.map(key => {
          const stop = stops.find(st => st.key === key);
          return stop ? (
            <OpenShelf
              key={key}
              title={stop.title}
              books={stopBooks(key)}
              onBook={openBook}
              onSeeAll={() => openStop(key)}
              onClose={() => toggleShelf(key)}
              from={openedFrom[key] ?? null}
            />
          ) : null;
        })}
        <Animated.View
          layout={
            reduceMotion
              ? undefined
              : LinearTransition.duration(DURATION.standard)
          }
        >
          <ListWheel
            stops={stops.filter(st => !openShelves.includes(st.key))}
            onOpen={toggleShelf}
            onNewList={() => setNaming(true)}
          />
        </Animated.View>
      </View>

      {/* Everything under the shelves slides down as one opens, and back up as it closes. */}
      <Animated.View
        style={styles.below}
        layout={
          reduceMotion
            ? undefined
            : LinearTransition.duration(DURATION.standard)
        }
      >
        {mine && circleName && totalPages !== null && (
          <Group header={`Your reading in ${circleName}`}>
            <Row title="Page" value={`${mine.currentPage} of ${totalPages}`} />
            <Row title="This week" value={`${mine.minutesThisWeek} min`} />
            <Row
              title="Streak"
              value={mine.streak === 1 ? '1 day' : `${mine.streak} days`}
            />
            <Row
              title="Speed"
              value={
                mine.speed === null
                  ? 'Not enough yet'
                  : `${Math.round(mine.speed)} pages an hour`
              }
            />
            <Row
              title="Meetups you went to"
              value={attended === null ? 'Nothing here yet' : String(attended)}
            />
          </Group>
        )}

        {suggestion && (
          <View style={styles.suggest}>
            <Text
              style={styles.suggestText}
            >{`Add a profile for ${suggestion}?`}</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                useProfiles
                  .getState()
                  .add(suggestion)
                  .then(id => {
                    if (id) navigation.navigate('ProfileEdit', { id });
                  })
                  .catch(warn);
              }}
              hitSlop={spacing.sm}
            >
              <Text style={styles.suggestAdd}>Add</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Not now"
              onPress={() => dismissSuggestion(suggestion)}
              hitSlop={spacing.sm}
            >
              <Text style={styles.suggestClose}>✕</Text>
            </Pressable>
          </View>
        )}
        <FavouritesBox
          favourites={activeProfile?.favourites ?? []}
          books={candidates}
          suggested={top.map(candidateOf)}
          onChange={favourites => {
            if (activeId)
              useProfiles
                .getState()
                .update(activeId, { favourites })
                .catch(warn);
          }}
        />
      </Animated.View>

      <TextPrompt
        visible={naming}
        heading="New list"
        message="Name a list for your books. It stays on this phone."
        label="Name"
        action="Make list"
        invalid={`Give the list a name, up to ${LIST_NAME_MAX} characters.`}
        parse={cleanListName}
        onCancel={() => setNaming(false)}
        onSave={async listName => {
          await useLists.getState().create(listName);
          setNaming(false);
        }}
      />
    </PageScroll>
  );
}

function Figure({
  value,
  label,
  inLine,
}: {
  value: number;
  label: string;
  /** Its label beside it, for large text. */
  inLine: boolean;
}) {
  const styles = useStyles();
  return (
    <View style={inLine ? styles.numberInLine : styles.number}>
      <Text style={styles.numberValue}>{value}</Text>
      <Text style={[styles.numberLabel, inLine && styles.numberLabelInLine]}>
        {label}
      </Text>
    </View>
  );
}

const useStyles = makeStyles((colors, type, fonts) => ({
  suggest: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginHorizontal: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.buckramSoft,
  },
  suggestText: { ...type.subhead, color: colors.ink, flex: 1 },
  suggestAdd: { ...type.headline, color: colors.buckram },
  suggestClose: { ...type.body, color: colors.faded },
  scroll: { flex: 1, backgroundColor: colors.paper },
  content: {
    paddingVertical: spacing.md,
    gap: spacing.lg,
    alignItems: 'stretch',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
  },
  headerStacked: { flexDirection: 'column', alignItems: 'stretch' },
  picture: { alignSelf: 'flex-start' },
  words: { flex: 1 },
  wordsStacked: { paddingTop: spacing.sm },
  // The disc is small beside a 72 pt picture; the tap area round it is not.
  badge: {
    position: 'absolute',
    bottom: (BADGE - MIN_TAP) / 2 - BADGE / 4,
    width: MIN_TAP,
    height: MIN_TAP,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeLeft: { left: -spacing.md },
  badgeRight: { right: -spacing.md },
  badgeDisc: {
    width: BADGE,
    height: BADGE,
    borderRadius: BADGE / 2,
    backgroundColor: colors.leaf,
    borderWidth: 2,
    borderColor: colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeDot: {
    position: 'absolute',
    top: (MIN_TAP - BADGE) / 2,
    right: (MIN_TAP - BADGE) / 2,
    width: DOT,
    height: DOT,
    borderRadius: DOT / 2,
    backgroundColor: colors.buckram,
  },
  name: { ...type.title1, color: colors.ink, padding: 0 },
  error: { ...type.footnote, color: colors.danger },
  about: { ...type.subhead, color: colors.faded },
  aboutEmpty: { ...type.subhead, color: colors.faint },
  chip: {
    alignSelf: 'flex-start',
    marginLeft: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: CHIP,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.rule,
    backgroundColor: colors.leaf,
  },
  chipText: {
    ...type.footnote,
    color: colors.bloom,
    fontFamily: fonts.semiBold,
  },
  pressed: { backgroundColor: colors.pressed },
  numbers: {
    flexDirection: 'row',
    marginHorizontal: spacing.md,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.leaf,
  },
  numbersStacked: {
    flexDirection: 'column',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  more: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: MIN_TAP,
    paddingHorizontal: spacing.md,
  },
  moreText: {
    ...type.subhead,
    flexShrink: 1,
    color: colors.buckram,
    fontFamily: fonts.semiBold,
  },
  turned: { transform: [{ rotate: '180deg' }] },
  number: { flex: 1, alignItems: 'center', gap: 2 },
  numberInLine: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.sm,
  },
  numberValue: { ...type.title2, color: colors.ink },
  numberLabel: { ...type.caption, color: colors.faded, textAlign: 'center' },
  numberLabelInLine: { flexShrink: 1, textAlign: 'left' },
  divider: { width: 1, backgroundColor: colors.rule },
  section: { gap: spacing.sm },
  below: { gap: spacing.lg },
  heading: {
    ...type.headline,
    color: colors.ink,
    paddingHorizontal: spacing.md,
  },
}));
