// SPDX-License-Identifier: AGPL-3.0-or-later
import type { BindingName } from './bindings';
import { toIsbn13 } from './isbn';
import { MAX_SESSION_MINUTES } from './minuteOptions';
import type { PaintingPlace } from './paintingPlace';
import type { CircleEvent } from './types';
import { localDate } from './week';

const FAST_PAGES_PER_HOUR = 150;

type Failure<E> = { ok: false; errors: E[] };

export type SessionError =
  | 'END_NOT_AFTER_START'
  | 'PAGE_OUT_OF_RANGE'
  | 'MINUTES_OUT_OF_RANGE';
export type SessionResult =
  | { ok: true; confirmFast: boolean }
  | Failure<SessionError>;

export function validateSession(
  input: { startPage: number; endPage: number; minutes: number },
  totalPages: number,
): SessionResult {
  const { startPage, endPage, minutes } = input;
  const inBook = (page: number) =>
    Number.isInteger(page) && page >= 0 && page <= totalPages;
  const errors: SessionError[] = [];
  if (!inBook(startPage) || !inBook(endPage)) errors.push('PAGE_OUT_OF_RANGE');
  if (endPage <= startPage) errors.push('END_NOT_AFTER_START');
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > MAX_SESSION_MINUTES)
    errors.push('MINUTES_OUT_OF_RANGE');
  if (errors.length > 0) return { ok: false, errors };
  return {
    ok: true,
    confirmFast: (endPage - startPage) / (minutes / 60) > FAST_PAGES_PER_HOUR,
  };
}

function result<E>(errors: E[]): { ok: true } | Failure<E> {
  return errors.length > 0 ? { ok: false, errors } : { ok: true };
}

export type BookError = 'PAGES_NOT_POSITIVE' | 'FINISH_BEFORE_START';

export type EventError =
  | 'TITLE_REQUIRED'
  | 'END_NOT_AFTER_START'
  | 'CAPACITY_NOT_POSITIVE'
  | 'INTERVAL_NOT_POSITIVE'
  | 'UNTIL_BEFORE_START'
  | 'HOST_REQUIRED';

export function validateEvent(
  event: CircleEvent,
  timeZone: string,
): { ok: true } | Failure<EventError> {
  const errors: EventError[] = [];
  if (event.title.trim() === '') errors.push('TITLE_REQUIRED');
  if (event.endsAt <= event.startsAt) errors.push('END_NOT_AFTER_START');
  if (
    event.capacity !== undefined &&
    !(Number.isInteger(event.capacity) && event.capacity >= 1)
  ) {
    errors.push('CAPACITY_NOT_POSITIVE');
  }
  if (event.recurrence) {
    if (
      !(
        Number.isInteger(event.recurrence.everyDays) &&
        event.recurrence.everyDays >= 1
      )
    ) {
      errors.push('INTERVAL_NOT_POSITIVE');
    }
    if (event.recurrence.until < localDate(event.startsAt, timeZone))
      errors.push('UNTIL_BEFORE_START');
  }
  if (event.hostAddress.trim() === '') errors.push('HOST_REQUIRED');
  return result(errors);
}

export type CircleInputError =
  | 'NAME_REQUIRED'
  | 'TITLE_REQUIRED'
  | 'AUTHOR_REQUIRED'
  | 'PAGES_NOT_POSITIVE'
  | 'DATE_INVALID'
  | 'FINISH_BEFORE_START'
  | 'ISBN_INVALID'
  | 'PAGES_BELOW_LOGGED';

export interface CircleInput {
  name: string;
  title: string;
  author: string;
  /** ISBN-10 or 13, optional. */
  isbn?: string;
  totalPages: number;
  startDate: string;
  targetFinish: string;
  /**
   * Your own library book this is (1.1): its id links it, null always makes a new one. It stays
   * on the phone. Left out, a new circle uses a shelf copy that surely matches, and a book added
   * to a circle links nothing.
   */
  libraryBookId?: string | null;
  /** The library book is only linked, and stays on its pile (1.1). */
  keepPile?: true;
  /** The binding the admin picked. Left out, the circle wears its title's own. */
  binding?: BindingName;
  /**
   * A circle for chat and meetups only, with no book yet (0.11.0): the book and schedule fields
   * are ignored, and a book can be added later.
   */
  noBook?: true;
  /** One of the bundled paintings, by number (`domain/circleBackground`). */
  background?: number;
  /** Where that painting sits in each view (0.11.1); centred when left out. */
  backgroundPlace?: PaintingPlace;
}

function isLocalDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

/**
 * A circle and its book. An ISBN, when given, must be a real ISBN-10 or 13, and the book can't be
 * shorter than the furthest page already logged in it (`highestPage`).
 */
export function validateCircleInput(
  input: CircleInput,
  highestPage = 0,
): CircleInputError[] {
  const errors: CircleInputError[] = [];
  if (input.name.trim() === '') errors.push('NAME_REQUIRED');
  if (input.noBook) return errors;
  if (input.title.trim() === '') errors.push('TITLE_REQUIRED');
  if (input.author.trim() === '') errors.push('AUTHOR_REQUIRED');
  if (!Number.isInteger(input.totalPages) || input.totalPages <= 0)
    errors.push('PAGES_NOT_POSITIVE');
  if (!isLocalDate(input.startDate) || !isLocalDate(input.targetFinish))
    errors.push('DATE_INVALID');
  else if (input.targetFinish < input.startDate)
    errors.push('FINISH_BEFORE_START');
  if (input.isbn !== undefined && toIsbn13(input.isbn) === null)
    errors.push('ISBN_INVALID');
  if (
    !errors.includes('PAGES_NOT_POSITIVE') &&
    input.totalPages < highestPage
  )
    errors.push('PAGES_BELOW_LOGGED');
  return errors;
}

/** A book an admin adds to a circle: the book and its schedule, without the circle's name. */
export type CircleBookInput = Omit<CircleInput, 'name'>;

export type CircleBookError = CircleInputError;

/**
 * A circle book an admin adds or edits. Its ISBN, when given, must be a real ISBN-10 or 13, and
 * an edit can't make the book shorter than the furthest page anyone has logged (`highestPage`).
 */
export function validateCircleBook(
  input: CircleBookInput,
  highestPage = 0,
): CircleBookError[] {
  return validateCircleInput({ ...input, name: 'circle' }, highestPage);
}

export function validateDisplayName(name: string): boolean {
  const length = name.trim().length;
  return length >= 2 && length <= 32;
}
