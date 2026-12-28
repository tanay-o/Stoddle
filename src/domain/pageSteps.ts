// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The steps of making a page (1.2, F24; the user's design, 2026-12-27): write, draw, add stickers, see
 * the whole page, then say where it goes. It is the same walk for a blank page, a scanned one and a
 * photo, which has no words to write and starts at drawing. Only one step is done at a time, so a
 * finger that draws never moves a note.
 */
export const PAGE_STEPS = ['write', 'draw', 'add', 'whole', 'place'] as const;
export type PageStep = (typeof PAGE_STEPS)[number];

export const STEP_TITLES: Record<PageStep, string> = {
  write: 'Write',
  draw: 'Draw',
  add: 'Stickers',
  whole: 'Your page',
  place: 'Where does it go?',
};

export const firstStep = (photo: boolean): PageStep =>
  photo ? 'draw' : 'write';

/** What the tick, Skip, Done and Next lead to. */
export const nextStep = (step: PageStep): PageStep =>
  PAGE_STEPS[Math.min(PAGE_STEPS.indexOf(step) + 1, PAGE_STEPS.length - 1)]!;

/** Where Back goes; null leaves the page. */
export const backFrom = (step: PageStep, photo: boolean): PageStep | null =>
  step === firstStep(photo)
    ? null
    : PAGE_STEPS[PAGE_STEPS.indexOf(step) - 1] ?? null;
