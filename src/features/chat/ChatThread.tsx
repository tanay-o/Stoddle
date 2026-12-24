// SPDX-License-Identifier: AGPL-3.0-or-later
import React, { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { FlatList, Text, View } from 'react-native';
import { useHeaderHeight } from '@react-navigation/elements';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { StoredMessage } from '../../data/messages';
import { threadLayout } from '../../domain/thread';
import { useChat } from '../../stores/chat';
import { useIdentity } from '../../stores/identity';
import { useCircle } from '../../stores/circle';
import { Skeleton } from '../../ui/Skeleton';
import { makeStyles, radius, spacing } from '../../ui/theme';
import { meshErrorText, shortAddress } from '../meshErrorText';
import { ensureNearby } from '../nearbyGate';
import { ChatMessage } from './ChatMessage';
import { Composer } from './Composer';
import { TimeLine } from './TimeLine';
import { openProfile } from '../people/openProfile';

/**
 * A circle's conversation, as in Messages or WhatsApp: the messages, newest at the bottom, and the
 * composer under them. `bookId` picks a book's own chat; null is the circle chat. `header` sits
 * over the messages, inside the keyboard's lift, for the circle's books and progress.
 */
export function ChatThread({
  circleId,
  bookId,
  header,
  floating = false,
}: {
  circleId: string | null;
  bookId: string | null;
  header?: ReactNode;
  /** The screen's header floats over it, so the thread starts at the top of the screen. */
  floating?: boolean;
}) {
  const styles = useStyles();
  const bookTitle = useCircle(
    state => state.books.find(b => b.id === bookId)?.book.title ?? null,
  );
  const messages = useChat(state => state.messages);
  const loaded = useChat(state => state.loaded);
  const readerPage = useChat(state => state.readerPage);
  const open = useChat(state => state.open);
  const close = useChat(state => state.close);
  const send = useChat(state => state.send);
  const members = useCircle(state => state.members);
  const books = useCircle(state => state.books);
  const covers = useCircle(state => state.covers);
  const reading = useCircle(state => state.reading);
  const me = useIdentity(state => state.address);
  const [chapter, setChapter] = useState('');
  const [replyTo, setReplyTo] = useState<StoredMessage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const headerHeight = useHeaderHeight();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (!circleId) return;
    open(circleId, bookId);
    return close;
  }, [circleId, bookId, open, close]);

  const nameOf = useMemo(() => {
    const names = new Map(members.map(m => [m.address, m.name]));
    return (address: string) => names.get(address) ?? shortAddress(address);
  }, [members]);

  // Another chat drops a reply begun in the last one.
  useEffect(() => setReplyTo(null), [bookId]);

  /** What shows beside a sender's name: badges in the circle chat, a page chip in a book chat. */
  const readerOf = useMemo(() => {
    const badge = new Map(
      books.map(b => [
        b.id,
        {
          id: b.id,
          title: b.book.title,
          cover: covers[b.id] ?? null,
          binding: b.binding,
        },
      ]),
    );
    return (address: string) => {
      const theirs = reading[address];
      if (bookId)
        return {
          senderPage: theirs?.bookIds.includes(bookId)
            ? theirs.pages[bookId]
            : ('not-reading' as const),
        };
      return {
        senderBooks: (theirs?.bookIds ?? []).flatMap(id => {
          const b = badge.get(id);
          return b ? [b] : [];
        }),
      };
    };
  }, [books, covers, reading, bookId]);

  const newestFirst = useMemo(() => [...messages].reverse(), [messages]);
  const slots = useMemo(() => {
    const layout = threadLayout(messages, me ?? '');
    return new Map(layout.map(slot => [slot.id, slot]));
  }, [messages, me]);

  async function submit(body: string, flagged: boolean) {
    const reply = replyTo;
    setReplyTo(null);
    setError(null);
    // The message waits and goes later; the dialog only says why it may wait.
    ensureNearby({ queued: true }).catch(() => {});
    try {
      await send(body, {
        chapter,
        replyTo: reply ?? undefined,
        spoiler: flagged,
      });
    } catch (e) {
      setError(meshErrorText(e));
    }
  }

  return (
    // The composer keeps the home-bar inset itself, so the keyboard lift leaves it out.
    <KeyboardAvoidingView
      style={styles.container}
      behavior="padding"
      keyboardVerticalOffset={(floating ? 0 : headerHeight) - insets.bottom}
    >
      {header}
      <FlatList
        inverted
        style={styles.list}
        contentContainerStyle={styles.content}
        data={newestFirst}
        keyExtractor={message => message.id}
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
        ListFooterComponent={
          !loaded ? (
            <View style={styles.skeleton}>
              <Skeleton width="56%" height={40} style={styles.bubble} />
              <Skeleton
                width="44%"
                height={40}
                style={[styles.bubble, styles.bubbleMine]}
              />
              <Skeleton width="62%" height={62} style={styles.bubble} />
            </View>
          ) : messages.length === 0 ? (
            <Text style={styles.empty}>
              {bookId
                ? `Nobody has said anything yet. What do you think of ${
                    bookTitle ?? 'the book'
                  } so far?`
                : 'Nobody has said anything yet. Say hello.'}
            </Text>
          ) : undefined
        }
        renderItem={({ item }) => {
          const slot = slots.get(item.id)!;
          return (
            <View>
              {slot.timeBreak && <TimeLine at={item.ts} />}
              <ChatMessage
                message={item}
                mine={item.sender === me}
                senderName={nameOf(item.sender)}
                showSender={slot.first}
                slot={slot}
                quoteSenderName={item.quote ? nameOf(item.quote.sender) : null}
                readerPage={readerPage}
                onReply={setReplyTo}
                {...readerOf(item.sender)}
                onOpenSender={address => openProfile(address, circleId)}
              />
            </View>
          );
        }}
      />
      <Composer
        replying={
          replyTo ? { name: nameOf(replyTo.sender), text: replyTo.text } : null
        }
        onCancelReply={() => setReplyTo(null)}
        chapter={{ value: chapter, onChange: setChapter }}
        error={error}
        onSend={(body, flagged) => {
          submit(body, flagged).catch(() => {});
        }}
      />
    </KeyboardAvoidingView>
  );
}

const useStyles = makeStyles((colors, type) => ({
  // Chat sits on leaf, like a page, unlike the paper used elsewhere.
  container: { flex: 1, backgroundColor: colors.leaf },
  list: { flex: 1 },
  content: {
    paddingHorizontal: spacing.row,
    paddingVertical: spacing.md,
    gap: 3,
  },
  skeleton: { gap: spacing.row, paddingVertical: spacing.md },
  bubble: { borderRadius: radius.bubble },
  bubbleMine: { alignSelf: 'flex-end' },
  empty: {
    ...type.subhead,
    color: colors.faded,
    textAlign: 'center',
    paddingVertical: spacing.xl,
  },
}));
