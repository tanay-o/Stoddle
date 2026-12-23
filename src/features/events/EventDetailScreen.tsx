// SPDX-License-Identifier: AGPL-3.0-or-later
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { rsvpKey } from '../../domain/docs';
import {
  checkInStatus,
  checkedIn,
  inEventMode,
  isCheckInOpen,
  listOccurrences,
  rsvpCounts,
} from '../../domain/events';
import { hostNearAt } from '../../domain/presence';
import type { Rsvp } from '../../domain/types';
import { useEvents } from '../../stores/events';
import { useIdentity } from '../../stores/identity';
import { useNearby } from '../../stores/nearby';
import { deviceTimeZone } from '../../stores/stats';
import { PageScroll } from '../../ui/PageScroll';
import { formatDate, formatMeetupTime } from '../../ui/format';
import { EmptyState } from '../../ui/EmptyState';
import { Group, Row } from '../../ui/Group';
import { EventsIcon, PencilIcon } from '../../ui/icons';
import { useDialPageGems, useDialScroll } from '../dialPageGems';
import { SegmentedControl } from '../../ui/SegmentedControl';
import { makeStyles, spacing } from '../../ui/theme';
import { CheckInSection } from './CheckInSection';
import { eventErrorText } from './eventErrorText';
import type { EventsParams } from './EventsNavigator';
import { useMeetupsSeen } from './useMeetupsSeen';
import { useDialInset } from '../../ui/dialInset';
import { useConfirm } from '../../ui/useConfirm';
import { ensureNearby } from '../nearbyGate';

type Props = NativeStackScreenProps<EventsParams, 'EventDetail'>;

const ANSWERS: { value: Rsvp; label: string }[] = [
  { value: 'going', label: 'Going' },
  { value: 'maybe', label: 'Maybe' },
  { value: 'no', label: 'No' },
];

export function EventDetailScreen({ navigation, route }: Props) {
  const styles = useStyles();
  const { ask, sheet } = useConfirm();
  // The dial floats over the screen: the content ends above it.
  const dialPad = useDialInset();
  const { circleId, eventId, n } = route.params;
  const circle = useEvents(state => state.byCircle[circleId]);
  const now = useEvents(state => state.now);
  const store = useEvents.getState();
  const nearby = useNearby();
  const me = useIdentity(state => state.address);
  const [busy, setBusy] = useState(false);
  const [answerError, setAnswerError] = useState<string | null>(null);
  const [checkInError, setCheckInError] = useState<string | null>(null);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const event = circle?.events.find(e => e.id === eventId);
  const isAdmin = circle?.myRole === 'admin';

  useMeetupsSeen(navigation, { circleId, eventId });

  // Edit is the meetup's gem for its admins (0.12.0).
  const dialScroll = useDialScroll();
  useDialPageGems(
    navigation,
    isAdmin && event && !event.cancelled
      ? [
          {
            key: 'edit',
            label: 'Edit meetup',
            Icon: PencilIcon,
            onPress: () =>
              navigation.navigate('EventForm', { circleId, eventId }),
          },
        ]
      : [],
  );

  const occurrence = event
    ? listOccurrences(event, deviceTimeZone()).find(o => o.n === n)
    : undefined;

  if (!circle || !event || !occurrence || !me) {
    return (
      <EmptyState
        icon={EventsIcon}
        title="This meetup isn't on your phone"
        text="It may have moved, or not reached your phone yet. It comes when you're near someone in the circle."
      />
    );
  }

  const nameOf = (address: string) =>
    circle.members.find(m => m.address === address)?.name ?? 'the host';
  const hostName = nameOf(event.hostAddress);
  const isHost = event.hostAddress === me;
  const counts = rsvpCounts(circle.responses, eventId, n);
  const answer = circle.responses[rsvpKey(eventId, n, me)];
  const open = isCheckInOpen(circle.responses, event, n);
  const status = checkInStatus(
    event,
    n,
    {
      now: Date.now(),
      hostNearAt: hostNearAt(nearby, event.hostAddress, Date.now()),
      responses: circle.responses,
      me,
    },
    deviceTimeZone(),
  );
  const showCheckIn =
    !event.cancelled &&
    (inEventMode(occurrence, now) || status === 'checked_in');
  const full =
    event.capacity !== undefined &&
    counts.going >= event.capacity &&
    answer !== 'going';

  async function run(
    action: () => Promise<void>,
    onError: (text: string | null) => void,
  ) {
    setBusy(true);
    onError(null);
    try {
      await action();
    } catch (error) {
      onError(eventErrorText(error));
    } finally {
      setBusy(false);
    }
  }

  function confirmCancel() {
    ask({
      message: `Everyone in ${circle.circleName} will see that it's off.`,
      cancelTitle: 'Keep it',
      action: {
        title: 'Cancel meetup',
        destructive: true,
        onPress: () => {
          run(() => store.cancelEvent(circleId, eventId), setCancelError);
        },
      },
    });
  }

  const myCheckIn = checkedIn(circle.responses, eventId, n).find(
    c => c.address === me,
  );
  const hosting = [
    `Hosted by ${isHost ? 'you' : hostName}`,
    event.capacity !== undefined ? `Up to ${event.capacity} people` : null,
  ]
    .filter(Boolean)
    .join(', ');
  const details = [
    hosting,
    event.recurrence
      ? `Repeats every ${event.recurrence.everyDays} ${
          event.recurrence.everyDays === 1 ? 'day' : 'days'
        } until ${formatDate(event.recurrence.until, false)}`
      : null,
  ].filter((line): line is string => line !== null);

  return (
    <PageScroll
      onScroll={dialScroll}
      style={styles.scroll}
      contentContainerStyle={[styles.content, { paddingBottom: dialPad }]}
    >
      <View style={styles.heading}>
        <Text style={styles.title} accessibilityRole="header">
          {event.title}
        </Text>
        <Text style={styles.detail}>{circle.circleName}</Text>
        <Text style={[styles.when, styles.whenFirst]}>
          {formatMeetupTime(occurrence.startsAt, occurrence.endsAt)}
        </Text>
        {event.place ? <Text style={styles.when}>{event.place}</Text> : null}
        {details.map(line => (
          <Text key={line} style={styles.detail}>
            {line}
          </Text>
        ))}
        {event.cancelled && (
          <Text style={styles.cancelled}>This meetup was cancelled.</Text>
        )}
      </View>

      {!event.cancelled && (
        <Group
          header="Your answer"
          footer={
            answerError ??
            (full
              ? 'This meetup is full.'
              : `${counts.going} going, ${counts.maybe} maybe, ${counts.no} not going`)
          }
          footerTone={answerError ? 'danger' : 'muted'}
        >
          <View style={styles.answers} key="answers">
            <SegmentedControl<Rsvp | ''>
              options={ANSWERS}
              value={typeof answer === 'string' ? (answer as Rsvp) : ''}
              onChange={value => {
                if (value === '' || value === answer || busy) return;
                run(
                  () => store.rsvp(circleId, eventId, n, value),
                  setAnswerError,
                );
              }}
            />
          </View>
        </Group>
      )}

      {showCheckIn && (
        <CheckInSection
          status={status}
          isHost={isHost}
          hostName={hostName}
          startsAt={occurrence.startsAt}
          open={open}
          canOpen={inEventMode(occurrence, now)}
          checkedIn={checkedIn(circle.responses, eventId, n).map(c => ({
            ...c,
            name: c.address === me ? `${nameOf(me)} (you)` : nameOf(c.address),
          }))}
          checkedInAt={myCheckIn?.at ?? null}
          busy={busy}
          error={checkInError}
          onCheckIn={() =>
            run(async () => {
              // Checking in needs the host's phone nearby.
              if (await ensureNearby())
                await store.checkIn(circleId, eventId, n);
            }, setCheckInError)
          }
          onOpen={() =>
            run(() => store.openCheckIn(circleId, eventId, n), setCheckInError)
          }
          onClose={() =>
            run(() => store.closeCheckIn(circleId, eventId, n), setCheckInError)
          }
        />
      )}

      {isAdmin && !event.cancelled && (
        <Group footer={cancelError} footerTone="danger">
          <Row
            title="Cancel meetup"
            tone="danger"
            centered
            disabled={busy}
            onPress={confirmCancel}
          />
        </Group>
      )}
      {sheet}
    </PageScroll>
  );
}

const useStyles = makeStyles((colors, type, fonts) => ({
  scroll: { flex: 1, backgroundColor: colors.paper },
  content: { padding: spacing.md, gap: spacing.lg, paddingBottom: spacing.xl },
  heading: { gap: spacing.xs },
  title: { ...type.title1, color: colors.ink },
  when: { ...type.body, color: colors.ink },
  whenFirst: { marginTop: spacing.sm },
  detail: { ...type.subhead, color: colors.faded },
  cancelled: {
    ...type.subhead,
    fontFamily: fonts.semiBold,
    color: colors.danger,
    marginTop: spacing.xs,
  },
  answers: { padding: spacing.row },
}));
