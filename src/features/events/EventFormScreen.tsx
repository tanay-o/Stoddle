// SPDX-License-Identifier: AGPL-3.0-or-later
import React, { useMemo, useState } from 'react';
import { Switch, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { isSeriesChange } from '../../domain/events';
import type { CircleEvent } from '../../domain/types';
import type { EventError } from '../../domain/validate';
import { addDays, localDate, localMinutes, localTime } from '../../domain/week';
import { EventInvalidError, useEvents } from '../../stores/events';
import type { EventDraft } from '../../stores/events';
import { useIdentity } from '../../stores/identity';
import { deviceTimeZone } from '../../stores/stats';
import { PersonAvatar } from '../PersonAvatar';
import { Button } from '../../ui/Button';
import { DateRow, TextRow, TimeRow } from '../../ui/FormRows';
import { isoFromDate } from '../../ui/format';
import { EmptyState } from '../../ui/EmptyState';
import { Group, Row } from '../../ui/Group';
import { CheckIcon, EventsIcon } from '../../ui/icons';
import { insets, makeStyles, sizes, spacing, useColors } from '../../ui/theme';
import { EVENT_ERROR_TEXT, eventErrorText } from './eventErrorText';
import type { EventsParams } from './EventsNavigator';
import { useDialInset } from '../../ui/dialInset';
import { useMistScroll } from '../../ui/mistScroll';

type Props = NativeStackScreenProps<EventsParams, 'EventForm'>;

type Section = 'details' | 'when' | 'capacity' | 'repeat' | 'host';

const SECTION: Record<EventError, Section> = {
  TITLE_REQUIRED: 'details',
  END_NOT_AFTER_START: 'when',
  CAPACITY_NOT_POSITIVE: 'capacity',
  INTERVAL_NOT_POSITIVE: 'repeat',
  UNTIL_BEFORE_START: 'repeat',
  HOST_REQUIRED: 'host',
};

type OpenPicker = 'date' | 'start' | 'end' | 'until' | null;

const DEFAULT_START = 19 * 60;
const DEFAULT_LENGTH = 120;

export function EventFormScreen({ navigation, route }: Props) {
  const colors = useColors();
  const styles = useStyles();
  // The dial floats over the screen: the content ends above it.
  const dialPad = useDialInset();
  const mistScroll = useMistScroll();
  const timeZone = deviceTimeZone();
  const byCircle = useEvents(state => state.byCircle);
  const store = useEvents.getState();
  const me = useIdentity(state => state.address);
  const adminCircles = Object.values(byCircle).filter(
    r => r.myRole === 'admin',
  );

  const editing: CircleEvent | undefined =
    route.params.circleId && route.params.eventId
      ? byCircle[route.params.circleId]?.events.find(
          e => e.id === route.params.eventId,
        )
      : undefined;

  const today = useMemo(() => isoFromDate(new Date()), []);
  const [chosenCircleId, setCircleId] = useState<string | null>(
    route.params.circleId ?? null,
  );
  // Circles load after the screen can open, so a lone admin circle is picked on every render.
  const circleId =
    chosenCircleId ??
    (adminCircles.length === 1 ? adminCircles[0].circleId : null);
  const [title, setTitle] = useState(editing?.title ?? '');
  const [place, setPlace] = useState(editing?.place ?? '');
  const [date, setDate] = useState(
    editing ? localDate(editing.startsAt, timeZone) : today,
  );
  const [start, setStart] = useState(
    editing ? localMinutes(editing.startsAt, timeZone) : DEFAULT_START,
  );
  const [end, setEnd] = useState(
    editing
      ? localMinutes(editing.endsAt, timeZone)
      : DEFAULT_START + DEFAULT_LENGTH,
  );
  const [capacity, setCapacity] = useState(
    editing?.capacity !== undefined ? String(editing.capacity) : '',
  );
  const [repeat, setRepeat] = useState(editing?.recurrence !== undefined);
  const [everyDays, setEveryDays] = useState(
    String(editing?.recurrence?.everyDays ?? 7),
  );
  const [until, setUntil] = useState(
    editing?.recurrence?.until ?? addDays(today, 8 * 7),
  );
  const [chosenHost, setHost] = useState(editing?.hostAddress ?? '');
  // The address can arrive after the screen opens; the host defaults to whoever plans it.
  const host = chosenHost || me || '';
  const [picker, setPicker] = useState<OpenPicker>(null);
  const [errors, setErrors] = useState<EventError[]>([]);
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const circle = circleId ? byCircle[circleId] : undefined;

  if (
    adminCircles.length === 0 ||
    (editing === undefined && route.params.eventId)
  ) {
    return (
      <EmptyState
        icon={EventsIcon}
        title={
          route.params.eventId
            ? "This meetup isn't on your phone"
            : 'Only an admin can plan a meetup'
        }
        text={
          route.params.eventId
            ? "It may have moved, or not reached your phone yet. It comes when you're near someone in the circle."
            : 'Ask an admin of your circle to plan one.'
        }
      />
    );
  }

  function draft(): EventDraft {
    const startsAt = localTime(date, start, timeZone);
    const endsAt = localTime(date, end, timeZone);
    const result: EventDraft = {
      title: title.trim(),
      place: place.trim(),
      startsAt,
      endsAt,
      hostAddress: host,
    };
    if (capacity !== '') result.capacity = Number(capacity);
    if (repeat) result.recurrence = { everyDays: Number(everyDays), until };
    return result;
  }

  const movesSeries =
    editing !== undefined &&
    isSeriesChange(editing, { ...draft(), id: editing.id });

  const footerFor = (section: Section) =>
    errors
      .filter(e => SECTION[e] === section)
      .map(e => EVENT_ERROR_TEXT[e])
      .join('\n') || null;

  const toggle = (which: Exclude<OpenPicker, null>) =>
    setPicker(current => (current === which ? null : which));

  async function save() {
    if (!circleId) {
      setFailure('Choose a circle for the meetup.');
      return;
    }
    setBusy(true);
    setErrors([]);
    setFailure(null);
    setPicker(null);
    try {
      if (editing) {
        const id = await store.updateEvent(circleId, editing.id, draft());
        if (id === editing.id) navigation.goBack();
        // A moved series has a new id; show its first meetup.
        else
          navigation.navigate({
            name: 'EventDetail',
            params: { circleId, eventId: id, n: 0 },
            merge: true,
          });
      } else {
        await store.createEvent(circleId, draft());
        navigation.goBack();
      }
    } catch (error) {
      if (error instanceof EventInvalidError) setErrors(error.errors);
      else setFailure(eventErrorText(error));
    } finally {
      setBusy(false);
    }
  }

  const whenError = footerFor('when');
  const repeatError = footerFor('repeat');

  return (
    <KeyboardAwareScrollView
      {...mistScroll}
      style={styles.scroll}
      contentContainerStyle={[styles.content, { paddingBottom: dialPad }]}
      keyboardShouldPersistTaps="handled"
      bottomOffset={spacing.lg}
    >
      {!editing && (adminCircles.length > 1 || !circleId) && (
        <Group
          header="Circle"
          footer={circleId ? null : failure}
          footerTone="danger"
        >
          {adminCircles.map(r => (
            <Row
              key={r.circleId}
              title={r.circleName}
              right={
                r.circleId === circleId ? (
                  <CheckIcon color={colors.buckram} size={20} />
                ) : undefined
              }
              onPress={() => {
                setCircleId(r.circleId);
                setHost('');
              }}
            />
          ))}
        </Group>
      )}

      <Group footer={footerFor('details')} footerTone="danger">
        <TextRow
          label="Title"
          placeholder="Chapter 3 meetup"
          value={title}
          onChangeText={setTitle}
          returnKeyType="next"
        />
        <TextRow
          label="Place"
          placeholder="The library"
          value={place}
          onChangeText={setPlace}
          returnKeyType="done"
        />
      </Group>

      <Group
        header="When"
        footer={
          whenError ??
          (movesSeries
            ? 'A new time starts a new series. Past meetups keep their check-ins.'
            : null)
        }
        footerTone={whenError ? 'danger' : 'muted'}
      >
        <DateRow
          label="Date"
          value={date}
          onChange={setDate}
          fallback={today}
          open={picker === 'date'}
          onToggle={() => toggle('date')}
        />
        <TimeRow
          label="Starts"
          value={start}
          onChange={value => {
            setEnd(current => current + (value - start));
            setStart(value);
          }}
          open={picker === 'start'}
          onToggle={() => toggle('start')}
        />
        <TimeRow
          label="Ends"
          value={end}
          onChange={setEnd}
          open={picker === 'end'}
          onToggle={() => toggle('end')}
        />
      </Group>

      <Group
        footer={footerFor('capacity') ?? 'Leave empty for no limit.'}
        footerTone={footerFor('capacity') ? 'danger' : 'muted'}
      >
        <TextRow
          label="Room for"
          placeholder="No limit"
          value={capacity}
          onChangeText={text => setCapacity(text.replace(/[^0-9]/g, ''))}
          keyboardType="number-pad"
        />
      </Group>

      <Group footer={repeatError} footerTone="danger">
        <Row
          title="Repeat"
          right={
            <Switch
              value={repeat}
              onValueChange={setRepeat}
              trackColor={{ true: colors.buckram, false: colors.rule }}
              thumbColor={colors.onBinding}
              ios_backgroundColor={colors.rule}
              accessibilityLabel="Repeat"
            />
          }
        />
        {repeat && (
          <TextRow
            label="Every (days)"
            placeholder="7"
            value={everyDays}
            onChangeText={text => setEveryDays(text.replace(/[^0-9]/g, ''))}
            keyboardType="number-pad"
          />
        )}
        {repeat && (
          <DateRow
            label="Until"
            value={until}
            onChange={setUntil}
            minimumDate={date}
            fallback={date}
            open={picker === 'until'}
            onToggle={() => toggle('until')}
          />
        )}
      </Group>

      {circle && (
        <Group
          header="Host"
          footer={
            footerFor('host') ??
            (circleId ? failure : null) ??
            "Members check in near the host's phone."
          }
          footerTone={
            footerFor('host') || (circleId && failure) ? 'danger' : 'muted'
          }
          inset={insets.avatarSmall}
        >
          {circle.members.map(member => (
            <Row
              key={member.address}
              title={
                member.address === me ? `${member.name} (you)` : member.name
              }
              left={
                <PersonAvatar
                  name={member.name}
                  address={member.address}
                  size={sizes.avatarSmall}
                />
              }
              right={
                member.address === host ? (
                  <CheckIcon color={colors.buckram} size={20} />
                ) : undefined
              }
              onPress={() => setHost(member.address)}
            />
          ))}
        </Group>
      )}

      <View style={styles.submit}>
        <Button
          title={editing ? 'Save meetup' : 'Plan meetup'}
          disabled={!circleId}
          busy={busy}
          onPress={save}
        />
      </View>
    </KeyboardAwareScrollView>
  );
}

const useStyles = makeStyles(colors => ({
  scroll: { flex: 1, backgroundColor: colors.paper },
  content: { padding: spacing.md, gap: spacing.lg, paddingBottom: spacing.xl },
  submit: { marginTop: spacing.sm, minHeight: sizes.minTap },
}));
