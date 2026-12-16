// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A book's own Open Library work ID (2026-12-16, user's decision), `OL…W`: from the Stoddle
 * picks, from the first lookup that finds the work, or typed in Edit book. Lookups find the work
 * by it before the ISBN or the title. Null until one of those gives it.
 */
export const migration027: string[] = ['ALTER TABLE books ADD COLUMN ol_work TEXT'];
