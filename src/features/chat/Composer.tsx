// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The message bar under a conversation: one rounded card. The message being answered is at its top,
 * then the field, which grows to five lines, then a row with a friend's + or a circle's Chapter
 * field (`chapter`), the Spoiler switch and the send arrow. Shared by circle chats and direct
 * messages.
 */
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { haptics } from '../../ui/haptics';
import { ArrowUpIcon, PlusIcon } from '../../ui/icons';
import { makeStyles, radius, sizes, spacing, useColors } from '../../ui/theme';

export interface Replying {
  name: string;
  text: string;
}

export function Composer({
  replying,
  onCancelReply,
  chapter,
  error,
  placeholder = 'Message',
  onSend,
  plus,
}: {
  replying: Replying | null;
  onCancelReply: () => void;
  /** A circle chat's Chapter field; left out in a direct message. */
  chapter?: { value: string; onChange: (text: string) => void };
  error: string | null;
  placeholder?: string;
  /** Sends; the field clears at once, as in Messages. */
  onSend: (text: string, spoiler: boolean) => void;
  /** A + at the start of the card's bottom row: Lend a book, in a friend's chat (2026-12-02). */
  plus?: { label: string; onPress: () => void };
}) {
  const colors = useColors();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('');
  const [spoiler, setSpoiler] = useState(false);
  const canSend = text.trim() !== '';

  function submit() {
    if (!canSend) return;
    const body = text;
    const flagged = spoiler;
    setText('');
    setSpoiler(false);
    haptics.swipe();
    onSend(body, flagged);
  }

  return (
    <View
      testID="message-bar"
      // The keyboard covers the inset, so the gap goes over it, never instead of it.
      style={[styles.composer, { paddingBottom: insets.bottom + GAP }]}
    >
      {error && <Text style={styles.error}>{error}</Text>}
      <View style={styles.card}>
        {replying && (
          <View style={styles.replying}>
            <View style={styles.replyBar} />
            <View style={styles.replyBody}>
              <Text style={styles.replyName}>Replying to {replying.name}</Text>
              <Text style={styles.replyText} numberOfLines={1}>
                {replying.text}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              hitSlop={10}
              onPress={onCancelReply}
            >
              <Text style={styles.cancel}>Cancel</Text>
            </Pressable>
          </View>
        )}
        <TextInput
          accessibilityLabel="Message"
          multiline
          onChangeText={setText}
          placeholder={placeholder}
          placeholderTextColor={colors.faint}
          style={styles.input}
          value={text}
        />
        <View style={styles.tools}>
          {plus && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={plus.label}
              hitSlop={6}
              onPress={plus.onPress}
              style={styles.plus}
            >
              <PlusIcon color={colors.buckram} size={20} strokeWidth={2} />
            </Pressable>
          )}
          {chapter ? (
            <TextInput
              accessibilityLabel="Chapter"
              onChangeText={chapter.onChange}
              placeholder="Chapter (optional)"
              placeholderTextColor={colors.faint}
              style={styles.chapter}
              value={chapter.value}
            />
          ) : (
            <View style={styles.flex} />
          )}
          <Pressable
            accessibilityRole="switch"
            accessibilityLabel="Spoiler"
            accessibilityHint="Hides the message until a reader taps it"
            accessibilityState={{ checked: spoiler }}
            hitSlop={8}
            onPress={() => setSpoiler(on => !on)}
            style={[styles.spoiler, spoiler && styles.spoilerOn]}
          >
            <Text style={[styles.spoilerText, spoiler && styles.spoilerTextOn]}>
              Spoiler
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Send"
            accessibilityState={{ disabled: !canSend }}
            disabled={!canSend}
            hitSlop={6}
            onPress={submit}
            style={[styles.send, !canSend && styles.sendDisabled]}
          >
            <ArrowUpIcon color={colors.onAccent} size={18} strokeWidth={2.2} />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const SEND = 32;
/** Over and under the card, the keyboard's top edge included. */
const GAP = spacing.sm;
/** Inside the card's edge, so the send arrow sits evenly in its corner. */
const EDGE = radius.chip - SEND / 2;

const useStyles = makeStyles((colors, type, fonts) => ({
  composer: {
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingTop: GAP,
    backgroundColor: colors.leaf,
  },
  card: {
    padding: EDGE,
    backgroundColor: colors.paper,
    borderRadius: radius.chip,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.rule,
  },
  flex: { flex: 1 },
  plus: {
    width: SEND,
    height: SEND,
    borderRadius: SEND / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.leaf,
  },
  error: {
    ...type.footnote,
    color: colors.danger,
    paddingHorizontal: spacing.row,
  },
  replying: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  replyBar: {
    width: 3,
    alignSelf: 'stretch',
    backgroundColor: colors.gilt,
  },
  replyBody: { flex: 1 },
  replyName: { ...type.caption, fontFamily: fonts.semiBold, color: colors.ink },
  replyText: { ...type.footnote, color: colors.faded },
  cancel: {
    ...type.subhead,
    fontFamily: fonts.semiBold,
    color: colors.buckram,
  },
  tools: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  spoiler: {
    paddingHorizontal: spacing.row,
    paddingVertical: 4,
    borderRadius: radius.bubble,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.rule,
  },
  spoilerOn: { backgroundColor: colors.buckram, borderColor: colors.buckram },
  spoilerText: {
    ...type.caption,
    fontFamily: fonts.semiBold,
    color: colors.faded,
  },
  spoilerTextOn: { color: colors.onAccent },
  chapter: {
    ...type.chapter,
    flex: 1,
    minHeight: sizes.buttonCompact,
    color: colors.ink,
    paddingHorizontal: spacing.sm,
    paddingVertical: 0,
  },
  input: {
    ...type.body,
    minHeight: sizes.buttonCompact,
    maxHeight: 120,
    color: colors.ink,
    paddingHorizontal: spacing.sm,
    paddingTop: spacing.xs,
    paddingBottom: spacing.xs,
  },
  send: {
    width: SEND,
    height: SEND,
    borderRadius: SEND / 2,
    backgroundColor: colors.buckram,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendDisabled: { backgroundColor: colors.rule },
}));
