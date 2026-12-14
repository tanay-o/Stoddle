// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A circle's background (0.11.0, the user's decision): one of the paintings bundled with the app,
 * chosen by an admin. Only its number travels, in the circle's `meta` under `background`; every
 * phone already has the pictures, so no image ever goes over the mesh. Numbers are never reused:
 * a painting added in a later version takes the next one, and a phone that doesn't know a number
 * yet shows the circle's cloth until it updates. Photos people take are never backgrounds.
 */
import type { DataValue } from './types';

export const BACKGROUND_KEY = 'background';

export interface CircleBackgroundInfo {
  id: number;
  title: string;
  artist: string;
  year: string;
}

/** The bundled paintings, public domain, in the order the picker shows them. */
export const CIRCLE_BACKGROUNDS: readonly CircleBackgroundInfo[] = [
  {
    id: 1,
    title: 'Two Men Contemplating the Moon',
    artist: 'Caspar David Friedrich',
    year: 'ca. 1825–30',
  },
  {
    id: 2,
    title: 'Approaching Thunder Storm',
    artist: 'Martin Johnson Heade',
    year: '1859',
  },
  {
    id: 3,
    title: 'Wheat Fields',
    artist: 'Jacob van Ruisdael',
    year: 'ca. 1670',
  },
  { id: 4, title: 'Delaware Water Gap', artist: 'George Inness', year: '1861' },
  {
    id: 5,
    title: 'The Parthenon',
    artist: 'Frederic Edwin Church',
    year: '1871',
  },
  {
    id: 6,
    title: 'At the Seaside',
    artist: 'William Merritt Chase',
    year: 'ca. 1892',
  },
  { id: 7, title: 'Piazza San Marco', artist: 'Canaletto', year: 'late 1720s' },
  {
    id: 8,
    title: "The Rocky Mountains, Lander's Peak",
    artist: 'Albert Bierstadt',
    year: '1863',
  },
];

/** The painting with this number, or null when this version doesn't have it. */
export function backgroundById(id: number | null): CircleBackgroundInfo | null {
  return CIRCLE_BACKGROUNDS.find(b => b.id === id) ?? null;
}

/** What goes in `meta.background`: the number only. */
export function backgroundValue(id: number): DataValue {
  return { kind: 'int', value: id };
}

/**
 * The number in `meta.background`, from `mapGet` (an int value) or `docJson` (a plain number); a
 * number this phone doesn't know is kept. Anything that isn't a positive whole number is none.
 */
export function backgroundFromValue(value: unknown): number | null {
  const n =
    typeof value === 'number'
      ? value
      : typeof value === 'object' &&
        value !== null &&
        (value as { kind?: unknown }).kind === 'int'
      ? (value as { value: unknown }).value
      : null;
  return typeof n === 'number' && Number.isInteger(n) && n > 0 ? n : null;
}
