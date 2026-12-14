// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { Text, View } from 'react-native';

import type { CheckInStatus } from '../../domain/events';
import { PersonAvatar } from '../PersonAvatar';
import { openProfile } from '../people/openProfile';
import { Button } from '../../ui/Button';
import { formatTime } from '../../ui/format';
import { Card, Group, Row } from '../../ui/Group';
import { Stamp } from '../../ui/Stamp';
import { insets, makeStyles, sizes, spacing } from '../../ui/theme';
import { checkInText } from './eventErrorText';

export interface CheckedInMember {
  address: string;
  name: string;
  at: number;
}

interface Props {
  status: CheckInStatus;
  isHost: boolean;
  hostName: string;
  startsAt: number;
  /** Whether the host has check-in open right now. */
  open: boolean;
  /** Whether the meetup is in event mode, the only time the host can open check-in. */
  canOpen: boolean;
  checkedIn: CheckedInMember[];
  /** When this member checked in, for the stamp. */
  checkedInAt?: number | null;
  busy: boolean;
  error: string | null;
  onCheckIn: () => void;
  onOpen: () => void;
  onClose: () => void;
}

/** Check-in for one occurrence: the member's button, or the host's switch and live list. */
export function CheckInSection(props: Props) {
  const styles = useStyles();
  const { status, isHost, hostName, startsAt, open, canOpen, busy, error } =
    props;

  if (!isHost) {
    return (
      <View style={styles.group}>
        <Text style={styles.header} accessibilityRole="header">
          Check in
        </Text>
        {status === 'checked_in' ? (
          // On success the button turns into a stamp.
          <Card style={styles.stamped}>
            <Stamp
              title="Checked in"
              detail={
                props.checkedInAt != null
                  ? formatTime(props.checkedInAt)
                  : undefined
              }
            />
          </Card>
        ) : (
          <Button
            title="Check in"
            disabled={status !== 'ready'}
            busy={busy}
            onPress={props.onCheckIn}
          />
        )}
        <Text
          style={[
            styles.footer,
            error
              ? styles.danger
              : status === 'checked_in'
              ? styles.success
              : null,
          ]}
        >
          {error ?? checkInText(status, hostName, startsAt)}
        </Text>
      </View>
    );
  }

  const hostNote = open
    ? 'Members near your phone can check in now.'
    : canOpen
    ? 'Open check-in when the meetup starts. Members near your phone can then check in.'
    : 'You can open check-in from 30 minutes before the meetup.';

  return (
    <>
      <View style={styles.group}>
        <Text style={styles.header} accessibilityRole="header">
          Check in
        </Text>
        {open ? (
          <Button
            title="Close check-in"
            variant="plain"
            busy={busy}
            onPress={props.onClose}
          />
        ) : (
          <Button
            title="Open check-in"
            disabled={!canOpen}
            busy={busy}
            onPress={props.onOpen}
          />
        )}
        <Text style={[styles.footer, error ? styles.danger : null]}>
          {error ?? hostNote}
        </Text>
      </View>
      <Group
        header={`Checked in (${props.checkedIn.length})`}
        footer={props.checkedIn.length === 0 ? 'Nobody yet.' : null}
        inset={insets.avatarSmall}
      >
        {props.checkedIn.map(member => (
          <Row
            key={member.address}
            title={member.name}
            value={formatTime(member.at)}
            onPress={() => openProfile(member.address, null)}
            left={
              <PersonAvatar
                name={member.name}
                address={member.address}
                size={sizes.avatarSmall}
              />
            }
          />
        ))}
      </Group>
    </>
  );
}

const useStyles = makeStyles((colors, type) => ({
  group: { gap: 6 },
  header: {
    ...type.footnote,
    color: colors.faded,
    paddingHorizontal: spacing.md,
  },
  footer: {
    ...type.footnote,
    color: colors.faded,
    paddingHorizontal: spacing.md,
  },
  danger: { color: colors.danger },
  success: { color: colors.success },
  stamped: { alignItems: 'center', paddingVertical: spacing.lg },
}));
