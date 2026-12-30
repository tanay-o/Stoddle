// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * One notice (0.12.0): who or what in a ring of its kind's colour, and one line. Every row is the
 * same height (2026-12-28). One you answer has a cross and a tick, and answers to a swipe too: right
 * accepts, left declines. A tap opens what it is about.
 */
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { kindOf } from '../../domain/friendsBar';
import type { Notice } from '../../domain/notices';
import { acceptNotice, declineNotice } from '../../stores/notices';
import { AnswerSwipe } from '../../ui/AnswerSwipe';
import { haptics } from '../../ui/haptics';
import {
  BloomIcon,
  ChatIcon,
  CheckIcon,
  ChevronRightIcon,
  CircleIcon,
  CrossIcon,
  EventsIcon,
  LockIcon,
} from '../../ui/icons';
import type { IconProps } from '../../ui/icons';
import { makeStyles, radius, sizes, spacing, useColors } from '../../ui/theme';
import { WaitingRing, ringSize } from '../../ui/WaitingRing';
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
  'book_suggestion',
];

export function NoticeRow({
  notice,
  onOpen,
}: {
  notice: Notice;
  /** Before a tap goes to what it is about: a sheet it is on closes. */
  onOpen?: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const [busy, setBusy] = useState<'accept' | 'decline' | null>(null);
  const Icon = iconFor(notice);
  const ref = notice.ref;
  const address =
    ref.type === 'person'
      ? ref.address
      : ref.type === 'join' || ref.type === 'suggestion'
      ? ref.from
      : ref.type === 'conversation' && ref.kind === 'direct'
      ? ref.id
      : null;

  async function answer(which: 'accept' | 'decline') {
    haptics.choose();
    setBusy(which);
    if (which === 'accept') ensureNearby({ queued: true }).catch(() => {});
    await (which === 'accept' ? acceptNotice : declineNotice)(notice).catch(
      warn,
    );
    setBusy(null);
  }

  function open() {
    onOpen?.();
    openNotice(notice);
  }

  const answers = ANSWERS.includes(notice.kind);
  // A suggested book is added; people are accepted.
  const yesWord = notice.kind === 'book_suggestion' ? 'Add' : 'Accept';
  const row = (
    <View style={styles.row} testID={`notice-${notice.kind}`}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${notice.title}, ${notice.line}`}
        onPress={open}
        style={({ pressed }) => [styles.main, pressed && styles.pressed]}
      >
        <WaitingRing
          picture={sizes.noticeFace}
          kinds={[kindOf(notice.kind)]}
          nearby={false}
        >
          {address ? (
            <PersonAvatar
              address={address}
              name={notice.title}
              size={sizes.noticeFace}
            />
          ) : Icon ? (
            <Icon color={colors.buckram} size={sizes.searchIcon} />
          ) : null}
        </WaitingRing>
        <View style={styles.text}>
          <Text style={styles.title} numberOfLines={1}>
            {notice.title}
          </Text>
          <Text style={styles.line} numberOfLines={1}>
            {notice.line}
          </Text>
        </View>
        {notice.kind === 'friend_review' ? (
          <ChevronRightIcon color={colors.faint} size={sizes.searchIcon} />
        ) : null}
      </Pressable>
      {answers ? (
        <View style={styles.actions}>
          <Answer
            word="Decline"
            yes={false}
            title={notice.title}
            disabled={busy !== null}
            onPress={() => answer('decline')}
          />
          <Answer
            word={yesWord}
            yes
            title={notice.title}
            disabled={busy !== null}
            onPress={() => answer('accept')}
          />
        </View>
      ) : null}
    </View>
  );
  if (!answers) return row;
  return (
    <AnswerSwipe
      yes={yesWord}
      no="Decline"
      disabled={busy !== null}
      onAnswer={yes => answer(yes ? 'accept' : 'decline')}
    >
      {row}
    </AnswerSwipe>
  );
}

/** A round tick or cross. Its name says the answer, and whose. */
function Answer({
  word,
  yes,
  title,
  disabled,
  onPress,
}: {
  word: string;
  yes: boolean;
  title: string;
  disabled: boolean;
  onPress: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const Mark = yes ? CheckIcon : CrossIcon;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${word}, ${title}`}
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={spacing.xs}
      onPress={onPress}
      style={({ pressed }) => [
        styles.answer,
        yes ? styles.yes : styles.no,
        (pressed || disabled) && styles.pressed,
      ]}
    >
      <Mark
        color={yes ? colors.onAccent : colors.ink}
        size={sizes.searchIcon}
      />
    </Pressable>
  );
}

const useStyles = makeStyles((colors, type) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: sizes.noticeRow,
    backgroundColor: colors.leaf,
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    gap: spacing.sm,
  },
  main: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: ringSize(sizes.noticeFace),
    gap: spacing.sm,
  },
  pressed: { opacity: 0.6 },
  text: { flex: 1 },
  title: { ...type.headline, color: colors.ink },
  line: { ...type.subhead, color: colors.faded },
  actions: { flexDirection: 'row', gap: spacing.sm },
  answer: {
    width: sizes.noticeAnswer,
    height: sizes.noticeAnswer,
    borderRadius: sizes.noticeAnswer / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  yes: { backgroundColor: colors.buckram },
  no: { backgroundColor: colors.rule },
}));
