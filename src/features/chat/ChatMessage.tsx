// SPDX-License-Identifier: AGPL-3.0-or-later
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, Pattern, Rect } from 'react-native-svg';

import type { StoredMessage } from '../../data/messages';
import { hidesMessage } from '../../domain/docs';
import { joinList } from '../../ui/format';
import { UndoIcon } from '../../ui/icons';
import {
  makeStyles,
  radius,
  sizes,
  spacing,
  tabular,
  useColors,
} from '../../ui/theme';
import { PersonAvatar } from '../PersonAvatar';
import { ReaderBadges } from './ReaderBadges';
import type { BadgeBook } from './ReaderBadges';

const STATUS_TEXT: Record<StoredMessage['status'], string> = {
  pending: 'Sending',
  waiting: "Goes when they're nearby",
  sent: 'Sent',
  delivered: 'Delivered',
  failed: "Didn't arrive",
};

interface Props {
  message: StoredMessage;
  mine: boolean;
  senderName: string;
  /** False when the message above is from the same person, so the name isn't repeated. */
  showSender?: boolean;
  quoteSenderName: string | null;
  readerPage: number;
  onReply: (message: StoredMessage) => void;
  /** In the circle's chat: the circle's books the sender reads, in book order. */
  senderBooks?: BadgeBook[];
  /** In a book chat: the sender's page in the book, or 'not-reading'. */
  senderPage?: number | 'not-reading' | null;
  /** Opens the sender's profile; the name and picture are tappable when given. */
  onOpenSender?: (address: string) => void;
  /**
   * Its place in the thread (0.10.0, as in Messages): with it, the bubble has its tail only at the
   * end of a run, the status shows only under your newest message, times move to the thread's
   * time lines, and Reply is a long press (or the screen reader's Reply action).
   */
  slot?: { tail: boolean; status: boolean };
  /** Your message hasn't left this phone: Take back stands beside its status. */
  onTakeBack?: () => void;
}

const HATCH_GAP = 9;
const HATCH_LINE = 2;

/** Diagonal rule-coloured lines behind a hidden message, like a page that has been crossed through. */
function Hatch() {
  const colors = useColors();
  return (
    <Svg style={StyleSheet.absoluteFill}>
      <Defs>
        <Pattern
          id="spoiler-hatch"
          width={HATCH_GAP}
          height={HATCH_GAP}
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <Rect width={HATCH_LINE} height={HATCH_GAP} fill={colors.rule} />
        </Pattern>
      </Defs>
      <Rect width="100%" height="100%" fill="url(#spoiler-hatch)" />
    </Svg>
  );
}

export function ChatMessage({
  message,
  mine,
  senderName,
  showSender = true,
  quoteSenderName,
  readerPage,
  onReply,
  senderBooks = [],
  senderPage = null,
  onOpenSender,
  slot,
  onTakeBack,
}: Props) {
  const styles = useStyles();
  const colors = useColors();
  const [revealed, setRevealed] = useState(false);
  const hidden = !mine && !revealed && hidesMessage(message, readerPage);
  const tail = slot?.tail ?? true;
  const time = new Date(message.ts).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <View style={[styles.row, mine && styles.rowMine]}>
      {!mine && showSender && (
        <Pressable
          accessibilityRole={onOpenSender ? 'button' : undefined}
          accessibilityLabel={
            senderBooks.length > 0
              ? `${senderName}, reading ${joinList(
                  senderBooks.map(b => b.title),
                )}`
              : senderName
          }
          disabled={!onOpenSender}
          onPress={() => onOpenSender?.(message.sender)}
          style={styles.senderRow}
        >
          <PersonAvatar
            address={message.sender}
            name={senderName}
            size={sizes.avatarTiny}
          />
          <Text style={styles.sender} numberOfLines={1}>
            {senderName}
          </Text>
          <ReaderBadges books={senderBooks} />
          {senderPage !== null && (
            <Text
              style={[
                styles.pageChip,
                senderPage === 'not-reading' && styles.pageChipFaint,
              ]}
            >
              {senderPage === 'not-reading'
                ? 'Not reading'
                : `p. ${senderPage}`}
            </Text>
          )}
        </Pressable>
      )}
      {!hidden && message.chapter ? (
        <Text style={styles.chapter}>{message.chapter}</Text>
      ) : null}
      {hidden ? (
        <Pressable
          accessibilityRole="button"
          style={[styles.bubble, styles.spoiler]}
          onPress={() => setRevealed(true)}
        >
          <Hatch />
          <Text style={styles.spoilerText}>
            {message.spoiler
              ? 'Spoiler. Tap to reveal'
              : `From page ${message.page}. Tap to reveal`}
          </Text>
        </Pressable>
      ) : (
        <Pressable
          accessibilityActions={
            slot
              ? [
                  { name: 'reply', label: 'Reply' },
                  ...(onTakeBack
                    ? [{ name: 'takeBack', label: 'Take back' }]
                    : []),
                ]
              : undefined
          }
          onAccessibilityAction={event => {
            if (event.nativeEvent.actionName === 'reply') onReply(message);
            if (event.nativeEvent.actionName === 'takeBack') onTakeBack?.();
          }}
          onLongPress={slot ? () => onReply(message) : undefined}
          delayLongPress={350}
          style={[
            styles.bubble,
            mine ? styles.bubbleMine : styles.bubbleTheirs,
            slot && tail && (mine ? styles.tailMine : styles.tailTheirs),
          ]}
        >
          {message.quote && (
            <View style={styles.quote}>
              <Text style={[styles.quoteSender, mine && styles.onBuckram]}>
                {quoteSenderName}
              </Text>
              <Text
                style={[styles.quoteText, mine && styles.onBuckram]}
                numberOfLines={2}
              >
                {message.quote.text}
              </Text>
            </View>
          )}
          <Text style={[styles.text, mine && styles.onBuckram]}>
            {message.text}
          </Text>
          {slot && tail ? (
            <View
              style={[
                styles.tail,
                mine ? styles.tailRight : styles.tailLeft,
                { backgroundColor: mine ? colors.buckram : colors.paper },
              ]}
            />
          ) : null}
        </Pressable>
      )}
      {slot && onTakeBack ? (
        <View style={styles.held}>
          <Text style={styles.detail}>{STATUS_TEXT[message.status]}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Take back"
            hitSlop={8}
            onPress={onTakeBack}
            style={({ pressed }) => [styles.take, pressed && styles.takePressed]}
          >
            <UndoIcon size={16} color={colors.buckram} />
            <Text style={styles.takeText}>Take back</Text>
          </Pressable>
        </View>
      ) : slot ? (
        (slot.status && mine) || message.status === 'failed' ? (
          <Text
            style={[
              styles.detail,
              styles.status,
              message.status === 'failed' && styles.failed,
            ]}
          >
            {message.status === 'failed'
              ? "Didn't arrive"
              : STATUS_TEXT[message.status]}
          </Text>
        ) : null
      ) : (
        <View style={[styles.meta, mine && styles.metaMine]}>
          <Text style={styles.detail}>{time}</Text>
          {mine && (
            <Text
              style={[
                styles.detail,
                message.status === 'failed' && styles.failed,
              ]}
            >
              {STATUS_TEXT[message.status]}
            </Text>
          )}
          {!hidden && (
            <Pressable
              accessibilityRole="button"
              hitSlop={10}
              onPress={() => onReply(message)}
            >
              <Text style={styles.reply}>Reply</Text>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}

const useStyles = makeStyles((colors, type, fonts) => ({
  row: { alignItems: 'flex-start', marginTop: spacing.xs, gap: 3 },
  rowMine: { alignItems: 'flex-end' },
  senderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginHorizontal: spacing.row,
    marginTop: spacing.sm,
    maxWidth: '90%',
  },
  sender: { ...type.caption, color: colors.faded, flexShrink: 1 },
  pageChip: {
    ...type.caption,
    ...tabular,
    color: colors.ink,
    paddingHorizontal: spacing.xs,
    borderRadius: radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.rule,
    overflow: 'hidden',
  },
  pageChipFaint: { color: colors.faint },
  chapter: {
    ...type.chapter,
    color: colors.faded,
    marginHorizontal: spacing.row,
  },
  bubble: {
    maxWidth: '78%',
    borderRadius: radius.bubble,
    paddingHorizontal: 13,
    paddingVertical: 9,
    gap: 6,
  },
  bubbleMine: { backgroundColor: colors.buckram },
  /** The end of a run: a tighter corner where the tail sits. */
  tailMine: { borderBottomRightRadius: 4 },
  tailTheirs: { borderBottomLeftRadius: 4 },
  tail: {
    position: 'absolute',
    bottom: 0,
    width: 10,
    height: 10,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
  },
  tailRight: { right: -4, transform: [{ skewX: '-35deg' }] },
  tailLeft: { left: -4, transform: [{ skewX: '35deg' }] },
  status: { marginHorizontal: spacing.row, alignSelf: 'flex-end' },
  held: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  take: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: 30,
    paddingHorizontal: spacing.row,
    borderRadius: radius.capsule,
    backgroundColor: colors.buckramSoft,
  },
  takePressed: { backgroundColor: colors.buckramSoftPressed },
  takeText: {
    ...type.footnote,
    fontFamily: fonts.semiBold,
    color: colors.buckram,
  },
  bubbleTheirs: { backgroundColor: colors.paper },
  text: { ...type.body, color: colors.ink },
  onBuckram: { color: colors.onAccent },
  spoiler: { backgroundColor: colors.paper, overflow: 'hidden' },
  spoilerText: {
    ...type.subhead,
    fontFamily: fonts.semiBold,
    color: colors.ink,
  },
  quote: {
    borderLeftWidth: 3,
    borderLeftColor: colors.gilt,
    paddingLeft: 10,
    paddingVertical: 2,
  },
  quoteSender: {
    ...type.caption,
    fontFamily: fonts.semiBold,
    color: colors.ink,
  },
  quoteText: { ...type.quote, color: colors.ink },
  meta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginHorizontal: spacing.row,
  },
  metaMine: { justifyContent: 'flex-end' },
  detail: { ...type.caption, ...tabular, color: colors.faded },
  failed: { color: colors.danger },
  reply: { ...type.caption, fontFamily: fonts.semiBold, color: colors.buckram },
}));
