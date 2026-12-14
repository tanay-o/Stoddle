// SPDX-License-Identifier: AGPL-3.0-or-later
import type { CheckInStatus } from '../../domain/events';
import type { EventError } from '../../domain/validate';
import {
  CheckInRefusedError,
  EventFullError,
  EventInvalidError,
} from '../../stores/events';
import { formatTime } from '../../ui/format';
import { meshErrorText } from '../meshErrorText';

export const EVENT_ERROR_TEXT: Record<EventError, string> = {
  TITLE_REQUIRED: 'Give the meetup a title.',
  END_NOT_AFTER_START: 'The end must be after the start.',
  CAPACITY_NOT_POSITIVE: 'Capacity must be 1 or more.',
  INTERVAL_NOT_POSITIVE: 'Repeat every 1 day or more.',
  UNTIL_BEFORE_START: 'The repeat must end on or after the first meetup.',
  HOST_REQUIRED: 'Choose a host.',
};

/** What a member reads under the check-in button. */
export function checkInText(
  status: CheckInStatus,
  hostName: string,
  startsAt: number,
): string {
  switch (status) {
    case 'cancelled':
      return 'This meetup was cancelled.';
    case 'checked_in':
      return "You're checked in.";
    case 'not_started':
      return `Check-in opens at ${formatTime(startsAt)}.`;
    case 'ended':
      return 'This meetup has ended.';
    case 'not_open':
      return `Waiting for ${hostName} to open check-in.`;
    case 'host_away':
      return `Get close to ${hostName}'s phone to check in.`;
    case 'ready':
      return `You're near ${hostName}. Tap to check in.`;
  }
}

export function eventErrorText(error: unknown): string {
  if (error instanceof EventFullError) return 'This meetup is full.';
  if (error instanceof EventInvalidError) {
    return error.errors.map(e => EVENT_ERROR_TEXT[e]).join('\n');
  }
  if (error instanceof CheckInRefusedError) {
    return error.status === 'not_started'
      ? 'Check-in opens 30 minutes before the meetup.'
      : "You can't check in right now.";
  }
  return meshErrorText(error);
}
