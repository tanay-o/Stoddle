// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Circle covers over the mesh (2026-12-05): each circle cover's SDK attachment hash, so this
 * phone can say it holds it and hand its bytes to a member who asks.
 */
export const migration024: string[] = [
  'ALTER TABLE circle_covers ADD COLUMN hash TEXT',
];
