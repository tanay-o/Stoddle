// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The Messages tab (1.0.0; the People tab since 0.10.0, "make it look like iMessage"). A search
 * field, filter chips (All, Unread, Direct, Circles), the friends bar (`FriendsBar`: a ring round
 * each face says what they wait for, F28), "Waiting for you" (under All: news, and what isn't one
 * person's), then every conversation, unread ones first and newest first within each, circles in
 * their cloth (`InboxRow`). The pencil in
 * the bar and the dial's New message gem open New message. A long press on a conversation offers
 * Delete Conversation and, for a person, Block; both ask first. Everything stays on this phone.
 */
import React, {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Text, TextInput, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import type { InboxRow as Row } from '../../data/direct';
import { shortAddress } from '../../domain/docs';
import { knownName } from '../../domain/people';
import { useDirect } from '../../stores/direct';
import { friendState } from '../../domain/friends';
import { nobodysNotices, waitingByPerson } from '../../domain/friendsBar';
import { useFriends } from '../../stores/friends';
import { useNoticeState, useNotices } from '../../stores/notices';
import { useIdentity } from '../../stores/identity';
import { useNearby } from '../../stores/nearby';
import { usePeople } from '../../stores/people';
import { OfflineProtocolBadge } from '../../ui/OfflineProtocolBadge';
import { PageScroll } from '../../ui/PageScroll';
import { SyncLine } from '../SyncLine';
import { ActionSheet } from '../../ui/ActionSheet';
import type { SheetAction } from '../../ui/ActionSheet';
import { useDialInset } from '../../ui/dialInset';
import { HeaderButton } from '../../ui/HeaderButton';
import { useConfirm } from '../../ui/useConfirm';
import type { Confirmation } from '../../ui/useConfirm';
import { blockConfirmation } from '../people/blockConfirmation';
import { reportConfirmation } from '../people/reportPerson';
import { EmptyState } from '../../ui/EmptyState';
import { FilterChips } from '../../ui/FilterChips';
import {
  BlockIcon,
  ChatIcon,
  CircleIcon,
  FlagIcon,
  PencilIcon,
  PersonAddIcon,
  PersonIcon,
  TrashIcon,
} from '../../ui/icons';
import { makeStyles, radius, spacing, useColors } from '../../ui/theme';
import { tabGems } from '../tabGems';
import { useDialPageGems, useDialScroll } from '../dialPageGems';
import { useWalkthroughVisit } from '../walkthrough/useWalkthroughVisit';
import { AddFriendSheet } from '../me/AddFriendSheet';
import { NoticeRow } from '../notices/NoticeRow';
import { useTabBadges } from '../useTabBadges';
import { openCircleFrom } from '../log/bookCircles';
import { FriendsBar } from './FriendsBar';
import { InboxRow } from './InboxRow';
import { useCircles } from '../../stores/circles';
import type { MessagesParams } from './MessagesNavigator';
import { circleTop, personTop } from '../menuTop';

type Props = NativeStackScreenProps<MessagesParams, 'MessagesHome'>;

type Filter = 'all' | 'unread' | 'direct' | 'circles';
const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'unread', label: 'Unread' },
  { value: 'direct', label: 'Direct' },
  { value: 'circles', label: 'Circles' },
];
const EMPTY: Record<Exclude<Filter, 'all'>, string> = {
  unread: 'Nothing unread.',
  direct: 'No conversations yet.',
  circles: "You're not in a circle yet.",
};
const inFilter = (row: Row, filter: Filter) =>
  filter === 'unread'
    ? row.unread > 0
    : filter === 'direct'
    ? row.kind === 'direct'
    : filter === 'circles'
    ? row.kind === 'circle'
    : true;

/** The pencil in the bar: New message, where iMessage keeps it. */
function ComposeButton({ onPress }: { onPress: () => void }) {
  return (
    <HeaderButton label="New message" icon={PencilIcon} onPress={onPress} />
  );
}

const matches = (query: string, ...fields: string[]) => {
  const q = query.trim().toLocaleLowerCase();
  return q === '' || fields.some(f => f.toLocaleLowerCase().includes(q));
};

export function MessagesScreen({ navigation }: Props) {
  const styles = useStyles();
  const { ask, sheet } = useConfirm();
  /** After a held row's menu has faded: iOS shows one modal at a time. */
  const askAfterMenu = (confirmation: Confirmation) =>
    setTimeout(() => ask(confirmation), 350);
  const colors = useColors();
  const dialPad = useDialInset();
  const me = useIdentity(state => state.address);
  const rows = useDirect(state => state.inbox);
  const blocked = useDirect(state => state.blocked);
  const present = useNearby(state => state.present);
  const people = usePeople(state => state.people);
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [held, setHeld] = useState<Row | null>(null);
  const [heldPerson, setHeldPerson] = useState<string | null>(null);
  const [befriend, setBefriend] = useState<{ address: string | null } | null>(
    null,
  );
  const friends = useFriends(state => state.friends);
  const notices = useNotices();
  const byPerson = useMemo(
    () => waitingByPerson(notices, blocked),
    [notices, blocked],
  );
  // What a person waits for is on their ring; this list keeps the rest (F28).
  const waiting = nobodysNotices(notices);
  const barName = (address: string) =>
    people.some(p => p.address === address && knownName(p))
      ? nameOf(address)
      : byPerson.get(address)?.name || nameOf(address);
  // What "Waiting for you" showed, marked seen on leaving (requests stay until answered).
  const shownWaiting = useRef(waiting);
  shownWaiting.current = waiting;
  useEffect(
    () =>
      navigation.addListener('blur', () => {
        useNoticeState
          .getState()
          .markSeen(shownWaiting.current)
          .catch(() => {});
      }),
    [navigation],
  );
  const now = Date.now();

  const circles = useCircles(state => state.circles);
  const bindingOf = useMemo(
    () => new Map(circles.map(c => [c.id, c.binding])),
    [circles],
  );

  const nameOf = useMemo(() => {
    const names = new Map(people.map(p => [p.address, knownName(p)]));
    return (address: string) => names.get(address) ?? shortAddress(address);
  }, [people]);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <ComposeButton onPress={() => navigation.navigate('NewMessage')} />
      ),
    });
  }, [navigation]);

  const openDirect = (address: string) =>
    navigation.navigate('Direct', { address });

  const nearby = present.filter(a => a !== me && !blocked.includes(a));
  const activeFriends = friends
    .filter(
      f => friendState(f, now) === 'active' && !blocked.includes(f.address),
    )
    .map(f => f.address);

  const dialScroll = useDialScroll();

  useWalkthroughVisit('MessagesHome');
  const badge = useTabBadges().Messages;
  useDialPageGems(
    navigation,
    tabGems(
      'Messages',
      {
        compose: () => navigation.navigate('NewMessage'),
        friend: () => setBefriend({ address: null }),
        scan: () => navigation.navigate('ScanCode'),
      },
      badge,
    ),
  );

  const heldFriend = friends.find(f => f.address === heldPerson);
  const heldIsFriend =
    heldFriend !== undefined &&
    (friendState(heldFriend, now) === 'active' ||
      heldFriend.state === 'pending_out');
  const personActions: SheetAction[] = heldPerson
    ? [
        {
          title: 'Message',
          Icon: ChatIcon,
          onPress: () => openDirect(heldPerson),
        },
        ...(heldIsFriend
          ? []
          : [
              {
                title: 'Add friend',
                Icon: PersonAddIcon,
                onPress: () => setBefriend({ address: heldPerson }),
              },
            ]),
        {
          title: 'View',
          Icon: PersonIcon,
          onPress: () => navigation.navigate('Person', { address: heldPerson }),
        },
      ]
    : [];
  const shown = rows.filter(
    r =>
      inFilter(r, filter) &&
      matches(
        query,
        r.title ?? shortAddress(r.id),
        r.spoiler ? '' : r.last ?? '',
      ),
  );

  const heldName = held ? held.title ?? shortAddress(held.id) : '';
  const heldActions: SheetAction[] = held
    ? [
        ...(held.kind === 'direct'
          ? [
              {
                title: 'Delete conversation',
                Icon: TrashIcon,
                destructive: true,
                onPress: () =>
                  askAfterMenu({
                    message:
                      "This conversation will be deleted from this phone. You can't undo this.",
                    action: {
                      title: 'Delete conversation',
                      destructive: true,
                      onPress: () => {
                        useDirect
                          .getState()
                          .remove(held.id)
                          .catch(() => {});
                      },
                    },
                  }),
              },
              {
                title: 'Block',
                Icon: BlockIcon,
                destructive: true,
                onPress: () =>
                  askAfterMenu(
                    blockConfirmation(
                      held.title ?? shortAddress(held.id),
                      () => {
                        useDirect
                          .getState()
                          .block(held.id)
                          .catch(() => {});
                      },
                    ),
                  ),
              },
              {
                title: 'Report',
                Icon: FlagIcon,
                destructive: true,
                onPress: () =>
                  askAfterMenu(
                    reportConfirmation(
                      held.id,
                      held.title ?? shortAddress(held.id),
                      useDirect.getState().blocked.includes(held.id),
                    ),
                  ),
              },
            ]
          : [
              {
                title: 'Open circle',
                Icon: CircleIcon,
                onPress: () => openCircleFrom(navigation, held.id),
              },
            ]),
      ]
    : [];

  return (
    <PageScroll
      onScroll={dialScroll}
      style={styles.scroll}
      contentContainerStyle={[styles.content, { paddingBottom: dialPad }]}
      keyboardShouldPersistTaps="handled"
    >
      <>
        <Text style={styles.title} accessibilityRole="header">
          Messages
        </Text>
        <SyncLine />
        <View style={styles.pad}>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search"
            placeholderTextColor={colors.faint}
            selectionColor={colors.buckram}
            accessibilityLabel="Search messages"
            clearButtonMode="while-editing"
            autoCorrect={false}
            style={styles.search}
          />
        </View>

        <FilterChips
          options={FILTERS}
          value={filter}
          onChange={setFilter}
          accessibilityLabel="Show"
        />

        {filter !== 'circles' && (
          <FriendsBar
            waiting={byPerson}
            nearby={nearby}
            friends={activeFriends}
            nameOf={barName}
            onChat={openDirect}
            onPage={address => navigation.navigate('Waiting', { address })}
            onHold={setHeldPerson}
            onAddFriend={() => setBefriend({ address: null })}
            onSeeAll={() =>
              navigation.navigate('NewMessage', { show: 'nearby' })
            }
          />
        )}

        {filter === 'all' && waiting.length > 0 && (
          <View style={styles.waiting} testID="waiting">
            <Text style={styles.waitingTitle} accessibilityRole="header">
              Waiting for you
            </Text>
            <View style={styles.waitingList}>
              {waiting.map(n => (
                <NoticeRow key={n.id} notice={n} />
              ))}
            </View>
          </View>
        )}

        {filter !== 'all' && shown.length === 0 && query.trim() === '' ? (
          <Text style={styles.none}>{EMPTY[filter]}</Text>
        ) : rows.length === 0 ? (
          <EmptyState
            icon={ChatIcon}
            title="No messages yet"
            text="Write to someone nearby, or to your circles. Messages go from phone to phone when you're near each other. Only you and the people you write to can read them."
          />
        ) : shown.length === 0 ? (
          <Text style={styles.none}>Nothing matches.</Text>
        ) : (
          <View testID="inbox">
            {shown.map(row => (
              <InboxRow
                key={`${row.kind}:${row.id}`}
                row={row}
                me={me}
                nameOf={nameOf}
                binding={
                  row.kind === 'circle' ? bindingOf.get(row.id) : undefined
                }
                now={now}
                onPress={() =>
                  row.kind === 'direct'
                    ? openDirect(row.id)
                    : openCircleFrom(navigation, row.id)
                }
                onLongPress={() => setHeld(row)}
              />
            ))}
          </View>
        )}
      </>

      <OfflineProtocolBadge style={styles.builtWith} />
      {sheet}
      <ActionSheet
        visible={heldPerson !== null}
        title={heldPerson ? nameOf(heldPerson) : undefined}
        top={
          heldPerson
            ? personTop(
                heldPerson,
                nameOf(heldPerson),
                nearby.includes(heldPerson) ? 'Nearby now' : undefined,
              )
            : undefined
        }
        actions={personActions}
        onClose={() => setHeldPerson(null)}
      />
      <AddFriendSheet
        visible={befriend !== null}
        address={befriend?.address ?? null}
        onClose={() => setBefriend(null)}
      />
      <ActionSheet
        visible={held !== null}
        title={held ? heldName : undefined}
        top={
          held
            ? held.kind === 'direct'
              ? personTop(held.id, heldName)
              : circleTop(held.id, heldName, bindingOf.get(held.id))
            : undefined
        }
        actions={heldActions}
        onClose={() => setHeld(null)}
      />
    </PageScroll>
  );
}

const useStyles = makeStyles((colors, type) => ({
  scroll: { flex: 1, backgroundColor: colors.paper },
  content: { paddingTop: spacing.xs, gap: spacing.md, flexGrow: 1 },
  /** At the very bottom, however short the inbox. */
  builtWith: { marginTop: 'auto' },
  title: { ...type.display, color: colors.ink, paddingHorizontal: spacing.md },
  pad: { paddingHorizontal: spacing.md },
  search: {
    ...type.body,
    color: colors.ink,
    backgroundColor: colors.leaf,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  waitingTitle: {
    ...type.footnote,
    color: colors.faded,
    paddingHorizontal: spacing.md,
  },
  waiting: { gap: spacing.sm },
  waitingList: { paddingHorizontal: spacing.md, gap: spacing.sm },
  none: {
    ...type.subhead,
    color: colors.faded,
    textAlign: 'center',
    padding: spacing.lg,
  },
}));
