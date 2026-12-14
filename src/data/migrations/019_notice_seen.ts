// SPDX-License-Identifier: AGPL-3.0-or-later
/** 0.12.0: the notices (bell and People) already seen on this phone, so they don't come back. */
export const migration019: string[] = [
  `CREATE TABLE notice_seen (
     id TEXT PRIMARY KEY NOT NULL,
     at INTEGER NOT NULL
   )`,
];
