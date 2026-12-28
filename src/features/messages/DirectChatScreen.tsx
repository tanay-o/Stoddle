// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A conversation with one person (0.10.0), as in Messages: their picture and name at the top (a tap
 * opens their profile), bubbles grouped by run with a tail on the last, time lines after pauses,
 * your newest message's status under it, and the composer. Long-press a bubble to reply; one that
 * hasn't left this phone has Take back beside its status. Messages
 * go over the mesh to them when they are nearby, end-to-end encrypted, and wait until then.
 */
import React, { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { useHeaderHeight } from '@react-navigation/elements';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import type { DirectMessage } from '../../data/direct';
import type { StoredMessage } from '../../data/messages';
import { shortAddress } from '../../domain/docs';
import { threadLayout } from '../../domain/thread';
import { knownName } from '../../domain/people';
import { friendState } from '../../domain/friends';
import { useDirect } from '../../stores/direct';
import { useFriends } from '../../stores/friends';
import { useIdentity } from '../../stores/identity';
import { useNearby } from '../../stores/nearby';
import { usePeople } from '../../stores/people';
import { makeStyles, sizes, spacing } from '../../ui/theme';
import { ChatMessage } from '../chat/ChatMessage';
import { Composer } from '../chat/Composer';
import { LoanRequests } from '../loans/LoanViews';
import { TimeLine } from '../chat/TimeLine';
import { meshErrorText } from '../meshErrorText';
import { PersonAvatar } from '../PersonAvatar';
import { ensureNearby } from '../nearbyGate';
import { SyncLine } from '../SyncLine';
import type { MessagesParams } from './MessagesNavigator';
import { useTakeBack } from './TakeBackSheet';

type Props = NativeStackScreenProps<MessagesParams, 'Direct'>;

/** A direct message drawn by the circle chat's bubble: no page, chapter or book. */
const asStored = (m: DirectMessage): StoredMessage => ({
  id: m.id,
  circleId: '',
  sender: m.sender,
  text: m.text,
  page: 0,
  chapter: null,
  replyTo: m.replyTo,
  quote: m.quote,
  ts: m.ts,
  status: m.status,
  bookId: null,
  spoiler: m.spoiler,
});

/** Likely still on this phone: held for them, or given to the mesh with them out of reach. */
const notGone = (status: StoredMessage['status'], near: boolean) =>
  status === 'waiting' || (status === 'sent' && !near);

export function DirectChatScreen({ route, navigation }: Props) {
  const { address } = route.params;
  const styles = useStyles();
  const headerHeight = useHeaderHeight();
  const insets = useSafeAreaInsets();
  const me = useIdentity(state => state.address);
  const person = usePeople(state =>
    state.people.find(p => p.address === address),
  );
  const near = useNearby(state => state.present.includes(address));
  const messages = useDirect(state =>
    state.peer === address ? state.messages : [],
  );
  const loaded = useDirect(state => state.peer === address && state.loaded);
  const blocked = useDirect(state => state.blocked.includes(address));
  const [replyTo, setReplyTo] = useState<DirectMessage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const name = knownName(person) ?? shortAddress(address);
  const takeBack = useTakeBack(address, name);

  useEffect(() => {
    useDirect
      .getState()
      .open(address)
      .catch(() => {});
    return () => useDirect.getState().close();
  }, [address]);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerTitle: () => (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${name}, ${
            near ? 'nearby' : 'not nearby'
          }. Show profile`}
          onPress={() => navigation.navigate('Person', { address })}
          style={styles.title}
        >
          <PersonAvatar name={name} address={address} size={sizes.avatarTiny} />
          <View>
            <Text style={styles.titleName} numberOfLines={1}>
              {name}
            </Text>
            <Text style={styles.titleNear}>
              {near ? 'Nearby' : 'Not nearby'}
            </Text>
          </View>
        </Pressable>
      ),
    });
  }, [navigation, name, near, address, styles]);

  const newestFirst = useMemo(
    () => [...messages].reverse().map(asStored),
    [messages],
  );
  const slots = useMemo(
    () => new Map(threadLayout(messages, me ?? '').map(s => [s.id, s])),
    [messages, me],
  );

  async function submit(body: string, spoiler: boolean) {
    const reply = replyTo;
    setReplyTo(null);
    setError(null);
    // The message waits and goes later; the dialog only says why it may wait.
    ensureNearby({ queued: true }).catch(() => {});
    try {
      await useDirect
        .getState()
        .send(body, { replyTo: reply ?? undefined, spoiler });
    } catch (e) {
      setError(meshErrorText(e));
    }
  }

  const isFriend = useFriends(state =>
    state.friends.some(
      f => f.address === address && friendState(f, Date.now()) === 'active',
    ),
  );
  const nameOf = (sender: string) => (sender === me ? 'You' : name);

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior="padding"
      keyboardVerticalOffset={headerHeight - insets.bottom}
    >
      <SyncLine />
      <View style={styles.requests}>
        <LoanRequests address={address} />
      </View>
      <FlatList
        inverted
        testID="direct-thread"
        style={styles.list}
        contentContainerStyle={styles.content}
        data={newestFirst}
        keyExtractor={m => m.id}
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
        ListFooterComponent={
          loaded && messages.length === 0 ? (
            <View style={styles.intro}>
              <PersonAvatar
                name={name}
                address={address}
                size={sizes.avatarLarge}
              />
              <Text style={styles.introName}>{name}</Text>
              <Text style={styles.introText}>
                {near
                  ? "They're nearby. Your messages go straight to their phone, and only the two of you can read them."
                  : "They're not nearby. What you write waits on your phone and goes when you're near each other again."}
              </Text>
            </View>
          ) : undefined
        }
        renderItem={({ item }) => {
          const slot = slots.get(item.id)!;
          const original = messages.find(m => m.id === item.id)!;
          return (
            <View>
              {slot.timeBreak && <TimeLine at={item.ts} />}
              <ChatMessage
                message={item}
                mine={item.sender === me}
                senderName={name}
                showSender={false}
                slot={slot}
                quoteSenderName={item.quote ? nameOf(item.quote.sender) : null}
                readerPage={0}
                onReply={() => setReplyTo(original)}
                onTakeBack={
                  item.sender === me && notGone(item.status, near)
                    ? () => takeBack.ask(item)
                    : undefined
                }
              />
            </View>
          );
        }}
      />
      {blocked ? (
        <Text style={styles.blocked}>
          You blocked {name}. Unblock them on their profile to message them.
        </Text>
      ) : (
        <Composer
          replying={
            replyTo
              ? { name: nameOf(replyTo.sender), text: replyTo.text }
              : null
          }
          onCancelReply={() => setReplyTo(null)}
          error={error}
          placeholder={`Message ${name}`}
          plus={
            isFriend
              ? {
                  label: `Lend ${name} a book`,
                  onPress: () =>
                    navigation.navigate('Lend', { friend: address }),
                }
              : undefined
          }
          onSend={(body, spoiler) => {
            submit(body, spoiler).catch(() => {});
          }}
        />
      )}
      {takeBack.sheet}
    </KeyboardAvoidingView>
  );
}

const useStyles = makeStyles((colors, type, fonts) => ({
  container: { flex: 1, backgroundColor: colors.leaf },
  list: { flex: 1 },
  requests: { paddingHorizontal: spacing.row, paddingTop: spacing.sm },
  content: {
    paddingHorizontal: spacing.row,
    paddingVertical: spacing.md,
    gap: 2,
  },
  title: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  titleName: { ...type.navTitle, color: colors.ink, maxWidth: 200 },
  titleNear: { ...type.caption, color: colors.faded },
  intro: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.xl,
  },
  introName: { ...type.title2, color: colors.ink, fontFamily: fonts.semiBold },
  introText: { ...type.subhead, color: colors.faded, textAlign: 'center' },
  blocked: {
    ...type.footnote,
    color: colors.faded,
    textAlign: 'center',
    padding: spacing.md,
    backgroundColor: colors.leaf,
  },
}));
