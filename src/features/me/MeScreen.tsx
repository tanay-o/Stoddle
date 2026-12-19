// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Me (0.10.0, at the user's request, after StoryGraph's profile): your page as a reader. The gear
 * at the top right opens Settings (`SettingsScreen`). Your picture sits large in the middle in a
 * circle (initials, a symbol or a photo kept on this phone; a tap changes it, the QR badge shows
 * your code). Under it your name, which you edit right there, your About line and your Bloom. Then
 * three numbers (books, finished this year, reading now), which open Reading stats (1.1), the shelf wheel of your piles and lists
 * (`ListWheel`), your reading in your circle when you have one, and what your reading says: pages
 * this year, average rating, reviews, top rated and your busiest month.
 */
import React, { useMemo, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import Animated, {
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
import { useLibrary } from '../../stores/library';
import { useLists } from '../../stores/lists';
import { useProfiles } from '../../stores/profiles';
import { deviceTimeZone, useStats } from '../../stores/stats';
import { PageScroll } from '../../ui/PageScroll';
import { Avatar } from '../../ui/Avatar';
import { useDialInset } from '../../ui/dialInset';
import { Group, Row } from '../../ui/Group';
import { BloomIcon, ChevronRightIcon, QrCodeIcon } from '../../ui/icons';
import { StarRating } from '../../ui/StarRating';
import { TextPrompt } from '../../ui/TextPrompt';
import {
  MIN_TAP,
  insets,
  makeStyles,
  radius,
  spacing,
  useColors,
} from '../../ui/theme';
import { PILE_TITLES } from '../log/piles';
import { FavouritesBox } from './FavouritesBox';
import type { FavouriteCandidate } from './FavouritesBox';
import { ListWheel } from './ListWheel';
import { OpenShelf } from './OpenShelf';
import type { ShelfBook } from './OpenShelf';
import { ProfileSwitcher } from './ProfileSwitcher';
import { useProfileSuggestion } from './useProfileSuggestion';
import type { WheelStop } from './ListWheel';
import { nested } from '../navigationRef';
import type { MeParams } from './MeNavigator';
import { MyCodeSheet } from './MyCodeSheet';

type Props = NativeStackScreenProps<MeParams, 'MeHome'>;

/** Your picture on Me: large, in the middle. */
export const ME_AVATAR = 120;
const BADGE = 34;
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
  const picture = useIdentity(state => state.picture);
  const symbol = useIdentity(state => state.symbol);
  const colour = useIdentity(state => state.colour);
  const photo = useIdentity(state => state.photo);
  const bloom = useBloom(state => state.balance);
  const books = useLibrary(state => state.books);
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
  const activeLabel = profiles.find(p => p.id === activeId)?.label ?? null;
  const friendCount = useFriends(
    state => state.friends.filter(f => f.state === 'active').length,
  );
  const reviewDue = useFriends(state => state.reviewDue);
  const { suggestion, dismissSuggestion } = useProfileSuggestion();
  const [showCode, setShowCode] = useState(false);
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
    () => meStats(books, reads, sessions, Date.now(), deviceTimeZone()),
    [books, reads, sessions],
  );

  const stops: WheelStop[] = useMemo(() => {
    const byId = new Map(books.map(b => [b.id, b]));
    const coverOf = (id: string) => {
      const b = byId.get(id)!;
      return {
        binding: b.binding ?? bindingForTitle(b.title),
        title: b.title,
        image: covers[b.id],
      };
    };
    return shelfEntries(lists).map(entry => {
      if (entry.kind === 'pile') {
        const pile = pileOf(books, entry.status);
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
  }, [books, covers, lists, members]);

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
        ? pileOf(books, id as BookStatus)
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
        setNameError(saved ? null : 'A name needs 1 to 40 characters.'),
      )
      .catch(() => setNameError('Unable to save your name. Try again.'));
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
    >
      {profiles.length > 0 && (
        <ProfileSwitcher
          profiles={profiles}
          activeId={activeId}
          onSelect={id => useProfiles.getState().setActive(id).catch(warn)}
          onAdd={() => navigation.navigate('Profiles')}
        />
      )}
      <View style={styles.profile}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Change picture"
          onPress={() => navigation.navigate('Picture')}
        >
          <Avatar
            name={name ?? '?'}
            seed={address ?? name ?? ''}
            size={ME_AVATAR}
            look={{ symbol, colour }}
            photo={picture === 'photo' ? photo : null}
          />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Show my code"
          accessibilityHint="Friends scan it to invite you to a circle."
          onPress={() => setShowCode(true)}
          hitSlop={spacing.xs}
          style={styles.badge}
        >
          <QrCodeIcon color={colors.buckram} size={BADGE * 0.55} />
        </Pressable>
      </View>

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
      >
        <Text
          testID="me-about"
          style={about === '' ? styles.aboutEmpty : styles.about}
        >
          {about === '' ? 'Add a line about you' : about}
        </Text>
      </Pressable>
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

      <Group inset={insets.plain}>
        <Row
          title="What others see"
          value={activeLabel}
          chevron
          onPress={() => navigation.navigate('Share')}
        />
        <Row
          title="Friends"
          value={String(friendCount)}
          badge={reviewDue}
          chevron
          onPress={() => navigation.navigate('Friends')}
        />
      </Group>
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

      <Pressable
        testID="me-numbers"
        accessibilityRole="button"
        accessibilityLabel={`${stats.total} Books, ${stats.finishedThisYear} Finished this year, ${stats.reading} Reading now. Reading stats`}
        accessibilityHint="Shows when you read, how long you sit and how fast you go."
        onPress={() => navigation.navigate('ReadingStats')}
        style={({ pressed }) => [styles.numbers, pressed && styles.pressed]}
      >
        <View style={styles.figures}>
          <Figure value={stats.total} label="Books" />
          <View style={styles.divider} />
          <Figure value={stats.finishedThisYear} label="Finished this year" />
          <View style={styles.divider} />
          <Figure value={stats.reading} label="Reading now" />
        </View>
        <View style={styles.more}>
          <Text style={styles.moreText}>Reading stats</Text>
          <ChevronRightIcon color={colors.buckram} size={CHIP_ICON} />
        </View>
      </Pressable>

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
              title="Events attended"
              value={attended === null ? 'Not synced yet' : String(attended)}
            />
          </Group>
        )}

        <View style={styles.section}>
          <Text style={styles.heading} accessibilityRole="header">
            Your reading
          </Text>
          <View style={styles.tiles}>
            <Tile label="Pages this year" value={String(stats.pagesThisYear)} />
            <Tile label="Reviews written" value={String(stats.reviews)} />
            <Tile label="Busiest month" value={stats.busiestMonth ?? '—'} />
            <View style={styles.tile}>
              <Text style={styles.tileLabel}>Average rating</Text>
              {stats.avgRating === null ? (
                <Text style={styles.tileValue}>—</Text>
              ) : (
                <View style={styles.stars}>
                  <Text style={styles.tileValue}>
                    {stats.avgRating.toFixed(1)}
                  </Text>
                  <StarRating
                    value={Math.round(stats.avgRating * 2) / 2}
                    size={14}
                  />
                </View>
              )}
            </View>
          </View>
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
        </View>
      </Animated.View>

      <TextPrompt
        visible={naming}
        heading="New list"
        message="Name a list for your books. It stays on this phone."
        label="Name"
        action="Make list"
        invalid={`A list needs a name of 1 to ${LIST_NAME_MAX} characters.`}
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

function Figure({ value, label }: { value: number; label: string }) {
  const styles = useStyles();
  return (
    <View style={styles.number}>
      <Text style={styles.numberValue}>{value}</Text>
      <Text style={styles.numberLabel}>{label}</Text>
    </View>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  const styles = useStyles();
  return (
    <View
      style={styles.tile}
      accessible
      accessibilityLabel={`${label}: ${value}`}
    >
      <Text style={styles.tileLabel}>{label}</Text>
      <Text style={styles.tileValue}>{value}</Text>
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
    gap: spacing.sm,
    alignItems: 'stretch',
  },
  profile: { alignSelf: 'center', marginTop: spacing.sm },
  badge: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: BADGE,
    height: BADGE,
    borderRadius: BADGE / 2,
    backgroundColor: colors.leaf,
    borderWidth: 2,
    borderColor: colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: {
    ...type.title1,
    color: colors.ink,
    textAlign: 'center',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xs,
  },
  error: { ...type.footnote, color: colors.danger, textAlign: 'center' },
  about: {
    ...type.subhead,
    color: colors.faded,
    textAlign: 'center',
    paddingHorizontal: spacing.xl,
  },
  aboutEmpty: {
    ...type.subhead,
    color: colors.faint,
    textAlign: 'center',
  },
  chip: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: CHIP,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.rule,
    backgroundColor: colors.leaf,
    marginTop: spacing.xs,
  },
  chipText: {
    ...type.footnote,
    color: colors.bloom,
    fontFamily: fonts.semiBold,
  },
  pressed: { backgroundColor: colors.pressed },
  numbers: {
    gap: spacing.row,
    marginHorizontal: spacing.md,
    marginTop: spacing.md,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.leaf,
  },
  figures: { flexDirection: 'row' },
  more: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  moreText: { ...type.subhead, color: colors.buckram },
  number: { flex: 1, alignItems: 'center', gap: 2 },
  numberValue: { ...type.title2, color: colors.ink },
  numberLabel: { ...type.caption, color: colors.faded, textAlign: 'center' },
  divider: { width: 1, backgroundColor: colors.rule },
  section: { gap: spacing.sm, marginTop: spacing.lg },
  below: { gap: spacing.sm },
  heading: {
    ...type.headline,
    color: colors.ink,
    paddingHorizontal: spacing.md,
  },
  tiles: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  tile: {
    flexGrow: 1,
    flexBasis: '45%',
    padding: spacing.row,
    borderRadius: radius.md,
    backgroundColor: colors.leaf,
    gap: 2,
  },
  tileLabel: { ...type.caption, color: colors.faded },
  tileValue: { ...type.title3, color: colors.ink },
  stars: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
}));
