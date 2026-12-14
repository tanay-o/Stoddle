// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The message field under a conversation, as in Messages: a rounded field that grows to five lines
 * and a round send arrow, with the message being answered over it, and a Spoiler switch. A circle
 * chat also has its Chapter field (`chapter`). Shared by circle chats and direct messages (0.10.0).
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
  /** A + left of the field, as in Messages: Lend a book, in a friend's chat (2026-12-02). */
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
      style={[
        styles.composer,
        { paddingBottom: Math.max(insets.bottom, spacing.sm) },
      ]}
    >
      {error && <Text style={styles.error}>{error}</Text>}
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
      <View style={styles.chapterRow}>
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
          accessibilityHint="Hides the message until each reader taps it"
          accessibilityState={{ checked: spoiler }}
          hitSlop={8}
          onPress={() => setSpoiler(on => !on)}
          style={[styles.spoiler, spoiler && styles.spoilerOn]}
        >
          <Text style={[styles.spoilerText, spoiler && styles.spoilerTextOn]}>
            Spoiler
          </Text>
        </Pressable>
      </View>
      <View style={styles.sendRow}>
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
        <TextInput
          accessibilityLabel="Message"
          multiline
          onChangeText={setText}
          placeholder={placeholder}
          placeholderTextColor={colors.faint}
          style={styles.input}
          value={text}
        />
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
  );
}

const SEND = 32;

const useStyles = makeStyles((colors, type, fonts) => ({
  composer: {
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    backgroundColor: colors.leaf,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.rule,
  },
  flex: { flex: 1 },
  plus: {
    width: SEND,
    height: SEND,
    borderRadius: SEND / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.paper,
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
    paddingHorizontal: spacing.xs,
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
  chapterRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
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
    paddingHorizontal: spacing.row,
    paddingVertical: 0,
  },
  sendRow: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  input: {
    ...type.body,
    flex: 1,
    minHeight: sizes.buttonCompact,
    maxHeight: 120,
    color: colors.ink,
    backgroundColor: colors.paper,
    borderRadius: radius.bubble,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.rule,
    paddingHorizontal: 14,
    paddingTop: 7,
    paddingBottom: 7,
  },
  send: {
    width: SEND,
    height: SEND,
    borderRadius: SEND / 2,
    marginBottom: 2,
    backgroundColor: colors.buckram,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendDisabled: { backgroundColor: colors.rule },
}));
