// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Where a circle's painting sits in each place it shows (0.11.1, the user's decision): behind
 * Reading now on Log, on the circle's card in Circles, and behind the circle chat's header. The
 * admin drags it into place in each; the whole circle sees it. A place is the point of the painting
 * that sits in the middle of the view, from 0 to 1 across and down. It travels in the circle's
 * `meta` under `background_place` as whole percents, "50,40;50,50;50,30", so it stays tiny.
 */
import type { DataValue } from './types';

export const PLACE_KEY = 'background_place';

export type PaintingView = 'reading' | 'card' | 'chat';

/** In the order the picker's preview shows them, and the order they are written. */
export const PAINTING_VIEWS: readonly PaintingView[] = [
  'reading',
  'card',
  'chat',
];

export const PAINTING_VIEW_LABELS: Record<PaintingView, string> = {
  reading: 'Reading now',
  card: 'Card',
  chat: 'Chat',
};

export interface Focus {
  x: number;
  y: number;
}

export type PaintingPlace = Record<PaintingView, Focus>;

export const CENTRE: Focus = { x: 0.5, y: 0.5 };

export const DEFAULT_PLACE: PaintingPlace = {
  reading: CENTRE,
  card: CENTRE,
  chat: CENTRE,
};

export interface Size {
  width: number;
  height: number;
}

export interface Placed {
  left: number;
  top: number;
  width: number;
  height: number;
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/**
 * The painting drawn so it covers the view with no gap, like `resizeMode="cover"`, but with the
 * focus point in the middle where it can be; at an edge the painting stops at that edge.
 */
export function coverRect(view: Size, image: Size, focus: Focus): Placed {
  if (
    view.width <= 0 ||
    view.height <= 0 ||
    image.width <= 0 ||
    image.height <= 0
  )
    return {
      left: 0,
      top: 0,
      width: Math.max(0, view.width),
      height: Math.max(0, view.height),
    };
  const scale = Math.max(view.width / image.width, view.height / image.height);
  const width = image.width * scale;
  const height = image.height * scale;
  const along = (span: number, drawn: number, at: number) =>
    Math.min(0, Math.max(span - drawn, span / 2 - clamp01(at) * drawn));
  return {
    left: along(view.width, width, focus.x),
    top: along(view.height, height, focus.y),
    width,
    height,
  };
}

/**
 * The focus after a drag of (dx, dy) points that started at `from`: the painting follows the
 * finger, and stops where an edge of it would come into the view.
 */
export function dragFocus(
  from: Focus,
  dx: number,
  dy: number,
  view: Size,
  image: Size,
): Focus {
  const start = coverRect(view, image, from);
  if (start.width <= 0 || start.height <= 0) return from;
  const left = Math.min(0, Math.max(view.width - start.width, start.left + dx));
  const top = Math.min(0, Math.max(view.height - start.height, start.top + dy));
  return {
    x: clamp01((view.width / 2 - left) / start.width),
    y: clamp01((view.height / 2 - top) / start.height),
  };
}

/** The place with one view's focus changed. */
export function withFocus(
  place: PaintingPlace,
  view: PaintingView,
  focus: Focus,
): PaintingPlace {
  return { ...place, [view]: focus };
}

const percent = (n: number) => Math.round(clamp01(n) * 100);

/** What goes in `meta.background_place`. */
export function placeValue(place: PaintingPlace): DataValue {
  return {
    kind: 'text',
    value: PAINTING_VIEWS.map(
      view => `${percent(place[view].x)},${percent(place[view].y)}`,
    ).join(';'),
  };
}

/**
 * The place in `meta.background_place`, from `mapGet` (a text value) or `docJson` (a plain
 * string). Any view that can't be read is centred; anything else is the default.
 */
export function placeFromValue(value: unknown): PaintingPlace {
  const text =
    typeof value === 'string'
      ? value
      : typeof value === 'object' &&
        value !== null &&
        (value as { kind?: unknown }).kind === 'text' &&
        typeof (value as { value?: unknown }).value === 'string'
      ? (value as { value: string }).value
      : null;
  if (text === null) return DEFAULT_PLACE;
  const parts = text.split(';');
  const place = { ...DEFAULT_PLACE };
  PAINTING_VIEWS.forEach((view, i) => {
    const match = /^(\d{1,3}),(\d{1,3})$/.exec(parts[i]?.trim() ?? '');
    if (!match) return;
    const x = Number(match[1]);
    const y = Number(match[2]);
    if (x > 100 || y > 100) return;
    place[view] = { x: x / 100, y: y / 100 };
  });
  return place;
}

/** Whether every view is centred: nothing to write. */
export function isDefaultPlace(place: PaintingPlace): boolean {
  return PAINTING_VIEWS.every(
    view => percent(place[view].x) === 50 && percent(place[view].y) === 50,
  );
}
