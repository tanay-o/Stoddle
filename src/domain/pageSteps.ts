// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The steps of making a page (1.2, F24; the user's design, 2026-12-26): write, draw, add things, then
 * the whole page. Only one is done at a time, so a finger that draws never moves a note.
 */
export type PageStep = 'write' | 'draw' | 'add' | 'whole';

/** A page of words opens to be written on. A photo already has what it was taken for. */
export const firstStep = (photo: boolean): PageStep =>
  photo ? 'add' : 'write';

/** What the tick, Skip and Done lead to. */
export const nextStep = (step: PageStep): PageStep =>
  step === 'add' || step === 'whole' ? 'whole' : 'add';

/** Where Back goes; null leaves the page. */
export function backFrom(step: PageStep, photo: boolean): PageStep | null {
  if (step === firstStep(photo)) return null;
  if (step === 'whole') return 'add';
  return firstStep(photo);
}
