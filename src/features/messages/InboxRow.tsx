// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * One conversation in the Messages inbox (0.10.0), as in Messages: the picture (a person's, or the
 * circle's cover colour with its initials), the name in bold with a blue dot while unread, the
 * newest message in two lines (yours start "You: "; a spoiler only says "Spoiler"), and its time.
 * A tap opens it; a long press offers Delete and Block.
 */
import React from 'react';
import { Pressable, Text, useColorScheme, View } from 'react-native';

import type { InboxRow as Row } from '../../data/direct';
import type { BindingName } from '../../domain/bindings';
import { shortAddress } from '../../domain/docs';
import { inboxTime } from '../../domain/thread';
import { deviceTimeZone } from '../../stores/stats';
import { Avatar } from '../../ui/Avatar';
import {
  clothTone,
  makeStyles,
  radius,
  sizes,
  spacing,
  tabular,
  useColors,
} from '../../ui/theme';
import { PersonAvatar } from '../PersonAvatar';

/**
 * The preview line: "No messages yet" for an empty circle, "Spoiler" for one hidden, "You: …" for
 * your own, and in a circle the sender's name first ("Ravi: chapter 4!").
 */
export function inboxPreview(
  row: Row,
  me: string | null,
  nameOf: (address: string) => string,
): string {
  if (row.last === null) return 'No messages yet';
  if (row.spoiler) return 'Spoiler';
  if (row.lastSender === me) return `You: ${row.last}`;
  if (row.kind === 'circle' && row.lastSender !== null)
    return `${nameOf(row.lastSender)}: ${row.last}`;
  return row.last;
}

export function InboxRow({
  row,
  me,
  nameOf,
  now,
  onPress,
  onLongPress,
  binding,
}: {
  row: Row;
  /** A circle's cloth: its picture, title and count wear it. */
  binding?: BindingName;
  me: string | null;
  nameOf: (address: string) => string;
  now: number;
  onPress: () => void;
  onLongPress?: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const cloth = binding ? clothTone(binding, scheme) : null;
  const title = row.title ?? shortAddress(row.id);
  const unread = row.unread > 0;
  const preview = inboxPreview(row, me, nameOf);
  return (
    <Pressable
      testID={`inbox-${row.id}`}
      accessibilityRole="button"
      accessibilityLabel={`${title}${row.kind === 'circle' ? ', circle' : ''}${
        unread ? `, ${row.unread} unread` : ''
      }. ${preview}.${
        row.ts === null ? '' : ` ${inboxTime(row.ts, now, deviceTimeZone())}`
      }`}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={400}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      {row.kind === 'direct' ? (
        <PersonAvatar name={title} address={row.id} size={sizes.avatarInbox} />
      ) : (
        <Avatar
          name={title}
          seed={row.id}
          size={sizes.avatarInbox}
          shape="rounded"
          look={binding ? { symbol: null, colour: binding } : undefined}
        />
      )}
      <View style={styles.body}>
        <View style={styles.top}>
          <Text
            style={[
              styles.title,
              unread && styles.titleUnread,
              cloth !== null && { color: cloth },
            ]}
            numberOfLines={1}
          >
            {title}
          </Text>
          <Text style={styles.time}>
            {inboxTime(row.ts, now, deviceTimeZone())}
          </Text>
        </View>
        <View style={styles.bottom}>
          <Text
            style={[
              styles.preview,
              (row.spoiler || row.last === null) && styles.spoiler,
            ]}
            numberOfLines={2}
          >
            {preview}
          </Text>
          {unread ? (
            <View
              testID="unread-count"
              style={[
                styles.count,
                { backgroundColor: cloth ?? colors.buckram },
              ]}
            >
              <Text style={styles.countText}>{row.unread}</Text>
            </View>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

const useStyles = makeStyles((colors, type, fonts) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.row,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  pressed: { backgroundColor: colors.pressed },
  bottom: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  count: {
    minWidth: 20,
    height: 20,
    borderRadius: radius.chip,
    paddingHorizontal: spacing.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countText: { ...type.caption, ...tabular, color: colors.onAccent },
  body: {
    flex: 1,
    gap: 2,
    paddingBottom: spacing.sm,
    borderBottomWidth: 0.5,
    borderBottomColor: colors.rule,
  },
  top: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  title: { ...type.body, color: colors.ink, flex: 1 },
  titleUnread: { fontFamily: fonts.semiBold },
  time: { ...type.footnote, color: colors.faded },
  preview: { ...type.subhead, color: colors.faded, flex: 1 },
  spoiler: { fontStyle: 'italic' },
}));
