// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Notifications (0.12.0), opened from the bell gem on Log: everything waiting for you in one list,
 * newest first under Today and Earlier, with what needs an answer at the top. Leaving the screen
 * marks what you saw as seen; requests stay until you answer them. The same people and circle
 * notices show in People's "Waiting for you".
 */
import React, { useEffect, useRef } from 'react';
import { Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import type { Notice } from '../../domain/notices';
import { useNoticeState, useNotices } from '../../stores/notices';
import { PageScroll } from '../../ui/PageScroll';
import { useDialInset } from '../../ui/dialInset';
import { EmptyState } from '../../ui/EmptyState';
import { BellIcon } from '../../ui/icons';
import { makeStyles, spacing } from '../../ui/theme';
import type { LogParams } from '../log/LogNavigator';
import { NoticeRow } from './NoticeRow';

type Props = NativeStackScreenProps<LogParams, 'Notifications'>;

const warn = (error: unknown) => console.warn('[notices]', error);

/** Splits notices into what needs you, Today and Earlier. */
export function noticeSections(
  notices: Notice[],
  now: number,
): { title: string; notices: Notice[] }[] {
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const today = startOfToday.getTime();
  const sections = [
    { title: 'Needs you', notices: notices.filter(n => n.actionable) },
    {
      title: 'Today',
      notices: notices.filter(n => !n.actionable && (n.at ?? now) >= today),
    },
    {
      title: 'Earlier',
      notices: notices.filter(n => !n.actionable && (n.at ?? now) < today),
    },
  ];
  return sections.filter(s => s.notices.length > 0);
}

export function NotificationsScreen({ navigation }: Props) {
  const styles = useStyles();
  const dialPad = useDialInset();
  const notices = useNotices();
  // What was on screen, to mark as seen on leaving: marking at once would empty the list.
  const shown = useRef<Notice[]>([]);
  shown.current = notices;

  useEffect(
    () =>
      navigation.addListener('blur', () => {
        useNoticeState.getState().markSeen(shown.current).catch(warn);
      }),
    [navigation],
  );
  useEffect(
    () => () => {
      useNoticeState.getState().markSeen(shown.current).catch(warn);
    },
    [],
  );

  return (
    <PageScroll
      style={styles.scroll}
      contentContainerStyle={[styles.content, { paddingBottom: dialPad }]}
    >
      {notices.length === 0 ? (
        <EmptyState
          icon={BellIcon}
          title="Nothing waiting"
          text="Friend requests, circle invites, meetups, messages and Bloom show here. Everything stays on this phone."
        />
      ) : (
        noticeSections(notices, Date.now()).map(section => (
          <View key={section.title} style={styles.section}>
            <Text style={styles.header} accessibilityRole="header">
              {section.title}
            </Text>
            {section.notices.map(n => (
              <NoticeRow key={n.id} notice={n} />
            ))}
          </View>
        ))
      )}
    </PageScroll>
  );
}

const useStyles = makeStyles((colors, type) => ({
  scroll: { flex: 1, backgroundColor: colors.paper },
  content: { padding: spacing.md, gap: spacing.lg },
  section: { gap: spacing.sm },
  header: { ...type.footnote, color: colors.faded },
}));
