// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Profiles and friends (0.10.0). Up to five profiles, each with the details it may share
 * (`details`, JSON) and which of them it shares (`shares`, JSON). `profile_versions` keeps old
 * names and colours. `friends` holds each friendship's term. A circle sees one profile
 * (`rooms.profile_id`); none means the first.
 */
export const migration015: string[] = [
  `CREATE TABLE profiles (
     id TEXT PRIMARY KEY,
     label TEXT NOT NULL,
     name TEXT NOT NULL,
     handle TEXT NOT NULL,
     about TEXT NOT NULL DEFAULT '',
     picture TEXT NOT NULL DEFAULT 'initials',
     symbol TEXT,
     colour TEXT NOT NULL,
     photo TEXT,
     details TEXT NOT NULL DEFAULT '{}',
     shares TEXT NOT NULL DEFAULT '{}',
     position INTEGER NOT NULL,
     created_at INTEGER NOT NULL
   )`,
  `CREATE TABLE profile_versions (
     profile_id TEXT NOT NULL,
     name TEXT NOT NULL,
     colour TEXT NOT NULL,
     until INTEGER NOT NULL,
     shown INTEGER NOT NULL DEFAULT 0
   )`,
  `CREATE TABLE friends (
     address TEXT PRIMARY KEY,
     profile_id TEXT NOT NULL,
     days INTEGER NOT NULL,
     since INTEGER NOT NULL,
     lapses_at INTEGER NOT NULL,
     last_reviewed INTEGER NOT NULL,
     state TEXT NOT NULL,
     card TEXT
   )`,
  'ALTER TABLE rooms ADD COLUMN profile_id TEXT',
];
