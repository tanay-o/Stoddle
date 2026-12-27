// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * One notice (0.12.0), the same in the bell's list and People's "Waiting for you": who or what,
 * one line, and Accept / Decline or Review when it needs you. A tap opens what it is about. A row
 * with Accept and Decline answers to a swipe too (2026-12-28): right accepts, left declines.
 */
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import type { Notice } from '../../domain/notices';
import { acceptNotice, declineNotice } from '../../stores/notices';
import { AnswerSwipe } from '../../ui/AnswerSwipe';
import { Button } from '../../ui/Button';
import { haptics } from '../../ui/haptics';
import {
  BloomIcon,
  ChatIcon,
  CircleIcon,
  EventsIcon,
  LockIcon,
} from '../../ui/icons';
import type { IconProps } from '../../ui/icons';
import { makeStyles, radius, sizes, spacing, useColors } from '../../ui/theme';
import { PersonAvatar } from '../PersonAvatar';
import { openNotice } from './openNotice';
import { ensureNearby } from '../nearbyGate';

const warn = (error: unknown) => console.warn('[notices]', error);

function iconFor(
  notice: Notice,
): ((p: IconProps) => React.ReactElement) | null {
  switch (notice.kind) {
    case 'circle_invite':
      return CircleIcon;
    case 'meetup_new':
    case 'meetup_changed':
    case 'meetup_cancelled':
      return EventsIcon;
    case 'unread':
      return ChatIcon;
    case 'bloom':
      return BloomIcon;
    case 'unlock':
      return LockIcon;
    default:
      return null;
  }
}

const ANSWERS: Notice['kind'][] = [
  'friend_request',
  'circle_invite',
  'join_request',
];

export function NoticeRow({ notice }: { notice: Notice }) {
  const styles = useStyles();
  const colors = useColors();
  const [busy, setBusy] = useState<'accept' | 'decline' | null>(null);
  const Icon = iconFor(notice);
  const ref = notice.ref;
  const address =
    ref.type === 'person' ? ref.address : ref.type === 'join' ? ref.from : null;

  async function answer(which: 'accept' | 'decline') {
    haptics.choose();
    setBusy(which);
    if (which === 'accept') ensureNearby({ queued: true }).catch(() => {});
    await (which === 'accept' ? acceptNotice : declineNotice)(notice).catch(
      warn,
    );
    setBusy(null);
  }

  const row = (
    <View style={styles.row} testID={`notice-${notice.kind}`}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${notice.title}, ${notice.line}`}
        onPress={() => openNotice(notice)}
        style={({ pressed }) => [styles.main, pressed && styles.pressed]}
      >
        <View style={styles.left}>
          {address ? (
            <PersonAvatar
              address={address}
              name={notice.title}
              size={sizes.avatar}
            />
          ) : Icon ? (
            <Icon color={colors.buckram} size={sizes.rowIcon} />
          ) : null}
        </View>
        <View style={styles.text}>
          <Text style={styles.title} numberOfLines={1}>
            {notice.title}
          </Text>
          <Text style={styles.line} numberOfLines={2}>
            {notice.line}
          </Text>
        </View>
      </Pressable>
      {ANSWERS.includes(notice.kind) ? (
        <View style={styles.actions}>
          <Button
            compact
            variant="plain"
            title="Decline"
            busy={busy === 'decline'}
            disabled={busy !== null}
            onPress={() => answer('decline')}
          />
          <Button
            compact
            title="Accept"
            busy={busy === 'accept'}
            disabled={busy !== null}
            onPress={() => answer('accept')}
          />
        </View>
      ) : notice.kind === 'friend_review' ? (
        <View style={styles.actions}>
          <Button compact title="Review" onPress={() => openNotice(notice)} />
        </View>
      ) : null}
    </View>
  );
  if (!ANSWERS.includes(notice.kind)) return row;
  return (
    <AnswerSwipe
      yes="Accept"
      no="Decline"
      disabled={busy !== null}
      onAnswer={yes => answer(yes ? 'accept' : 'decline')}
    >
      {row}
    </AnswerSwipe>
  );
}

const useStyles = makeStyles((colors, type) => ({
  row: {
    backgroundColor: colors.leaf,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
  },
  main: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  pressed: { opacity: 0.6 },
  left: {
    width: sizes.avatar,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1, gap: 2 },
  title: { ...type.headline, color: colors.ink },
  line: { ...type.subhead, color: colors.faded },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.sm,
  },
}));
