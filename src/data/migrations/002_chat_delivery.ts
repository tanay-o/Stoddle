// SPDX-License-Identifier: AGPL-3.0-or-later
export const migration002: string[] = [
  'ALTER TABLE outbound_ids ADD COLUMN failed INTEGER NOT NULL DEFAULT 0',
  'ALTER TABLE messages ADD COLUMN quote_sender TEXT',
  'ALTER TABLE messages ADD COLUMN quote_text TEXT',
];
