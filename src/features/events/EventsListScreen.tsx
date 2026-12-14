// SPDX-License-Identifier: AGPL-3.0-or-later
import React, { useMemo } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { rsvpKey } from '../../domain/docs';
import type { UpcomingItem } from '../../domain/events';
import { activeMeetups, upcoming, useEvents } from '../../stores/events';
import { useCircles } from '../../stores/circles';
import { PageScroll } from '../../ui/PageScroll';
import { DateTile } from '../../ui/DateTile';
import { EmptyState } from '../../ui/EmptyState';
import { useIdentity } from '../../stores/identity';
import { Button } from '../../ui/Button';
import { dayLabel, formatTime } from '../../ui/format';
import { Group, Row } from '../../ui/Group';
import { EventsIcon, PlusIcon } from '../../ui/icons';
import { insets, makeStyles, radius, spacing } from '../../ui/theme';
import type { EventsParams } from './EventsNavigator';
import { useMeetupsSeen } from './useMeetupsSeen';
import { useDialInset } from '../../ui/dialInset';
import { useDialPageGems, useDialScroll } from '../dialPageGems';
import { useWalkthroughTarget } from '../walkthrough/targets';
import { useWalkthroughVisit } from '../walkthrough/useWalkthroughVisit';

type Props = NativeStackScreenProps<EventsParams, 'EventsList'>;

const ANSWER_LABEL: Record<string, string> = {
  going: 'Going',
  maybe: 'Maybe',
  no: 'Not going',
};

export function EventsListScreen({ navigation }: Props) {
  const styles = useStyles();
  // The dial floats over the screen: the content ends above it.
  const dialPad = useDialInset();
  const byCircle = useEvents(state => state.byCircle);
  const now = useEvents(state => state.now);
  const circles = useCircles(state => state.circles);
  const me = useIdentity(state => state.address);

  const items = useMemo(() => upcoming({ byCircle, now }), [byCircle, now]);
  const active = useMemo(
    () => activeMeetups({ byCircle, now }),
    [byCircle, now],
  );
  const isAdminSomewhere = Object.values(byCircle).some(
    r => r.myRole === 'admin',
  );

  // Plan a meetup is the screen's gem for admins (0.12.0).
  const dialScroll = useDialScroll();
  useWalkthroughVisit('EventsList');
  useMeetupsSeen(navigation);
  const listTarget = useWalkthroughTarget('events.list');
  useDialPageGems(
    navigation,
    isAdminSomewhere
      ? [
          {
            key: 'plan',
            label: 'Plan a meetup',
            Icon: PlusIcon,
            onPress: () => navigation.navigate('EventForm', {}),
          },
        ]
      : [],
  );

  const open = (item: UpcomingItem) =>
    navigation.navigate('EventDetail', {
      circleId: item.circleId,
      eventId: item.event.id,
      n: item.occurrence.n,
    });

  if (items.length === 0) {
    return (
      <View
        ref={listTarget.ref}
        onLayout={listTarget.onLayout}
        collapsable={false}
        style={styles.fill}
      >
        <EmptyState
          icon={EventsIcon}
          title="No meetups planned"
          text="When an admin plans one, it shows up here."
        >
          {isAdminSomewhere ? (
            <Button
              title="Plan a meetup"
              onPress={() => navigation.navigate('EventForm', {})}
            />
          ) : null}
        </EmptyState>
      </View>
    );
  }

  const happening = items.filter(
    i => i.occurrence.startsAt <= now && !i.event.cancelled,
  );
  const later = items.filter(i => !happening.includes(i));
  const days: { label: string; items: UpcomingItem[] }[] = [];
  for (const item of later) {
    const label = dayLabel(item.occurrence.startsAt, now);
    const last = days[days.length - 1];
    if (last?.label === label) last.items.push(item);
    else days.push({ label, items: [item] });
  }

  const row = (item: UpcomingItem) => {
    const circle = byCircle[item.circleId];
    const answer = me
      ? circle?.responses[rsvpKey(item.event.id, item.occurrence.n, me)]
      : undefined;
    return (
      <Row
        key={`${item.circleId}/${item.event.id}/${item.occurrence.n}`}
        title={item.event.title}
        subtitle={[
          `${circle?.circleName ?? 'Circle'}, ${formatTime(
            item.occurrence.startsAt,
          )}`,
          item.event.cancelled ? 'Cancelled' : item.event.place,
        ]}
        struck={item.event.cancelled}
        tag={
          !item.event.cancelled && typeof answer === 'string'
            ? ANSWER_LABEL[answer]
            : null
        }
        left={
          <DateTile
            at={item.occurrence.startsAt}
            binding={
              circles.find(r => r.id === item.circleId)?.binding ?? 'buckram'
            }
          />
        }
        onPress={() => open(item)}
      />
    );
  };

  return (
    <PageScroll
      // A ScrollView measures like a View.
      ref={listTarget.ref as never}
      onLayout={listTarget.onLayout}
      onScroll={dialScroll}
      style={styles.scroll}
      contentContainerStyle={[styles.content, { paddingBottom: dialPad }]}
    >
      {active.map(meetup => (
        <Pressable
          key={`banner/${meetup.event.id}/${meetup.occurrence.n}`}
          accessibilityRole="button"
          onPress={() => open(meetup)}
          style={styles.banner}
        >
          <Text style={styles.bannerTitle}>
            {meetup.checkInOpen
              ? `Check-in is open: ${meetup.event.title}`
              : 'Keep the app open during the meetup'}
          </Text>
          <Text style={styles.bannerText}>
            {meetup.checkInOpen
              ? 'Keep the app open during the meetup. Tap to check in near the host.'
              : `${meetup.event.title}, ${formatTime(
                  meetup.occurrence.startsAt,
                )}. Phones at the meetup sync with each other.`}
          </Text>
        </Pressable>
      ))}
      {happening.length > 0 && (
        <Group header="Happening now" inset={insets.dateTile}>
          {happening.map(row)}
        </Group>
      )}
      {days.map(day => (
        <Group key={day.label} header={day.label} inset={insets.dateTile}>
          {day.items.map(row)}
        </Group>
      ))}
    </PageScroll>
  );
}

const useStyles = makeStyles((colors, type, fonts) => ({
  scroll: { flex: 1, backgroundColor: colors.paper },
  fill: { flex: 1 },
  content: { padding: spacing.md, gap: spacing.lg, paddingBottom: spacing.xl },
  banner: {
    backgroundColor: colors.buckram,
    borderRadius: radius.md,
    paddingVertical: spacing.row,
    paddingHorizontal: spacing.md,
    gap: 2,
  },
  bannerTitle: {
    ...type.subhead,
    fontFamily: fonts.semiBold,
    color: colors.onAccent,
  },
  bannerText: { ...type.footnote, color: colors.onAccent },
}));
