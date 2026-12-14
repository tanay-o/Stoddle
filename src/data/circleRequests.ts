// SPDX-License-Identifier: AGPL-3.0-or-later
/** Circle invites and join requests waiting for an answer, kept across restarts. */
import type { Db } from './schema';

export type CircleRequestRow =
  | { kind: 'invite'; from: string; name: string; circleName: string }
  | {
      kind: 'join';
      from: string;
      name: string;
      circleId: string;
      circleName: string;
    };

const circleIdOf = (r: CircleRequestRow) => (r.kind === 'join' ? r.circleId : '');

export async function saveCircleRequest(
  db: Db,
  request: CircleRequestRow,
  receivedAt: number,
): Promise<void> {
  await db.execute(
    `INSERT OR IGNORE INTO circle_requests
       (from_addr, kind, name, circle_id, circle_name, received_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      request.from,
      request.kind,
      request.name,
      circleIdOf(request),
      request.circleName,
      receivedAt,
    ],
  );
}

/** Drops an answered request. A join request is matched by its circle, an invite by its name. */
export async function deleteCircleRequest(
  db: Db,
  request: CircleRequestRow,
): Promise<void> {
  if (request.kind === 'join')
    await db.execute(
      "DELETE FROM circle_requests WHERE from_addr = ? AND kind = 'join' AND circle_id = ?",
      [request.from, request.circleId],
    );
  else
    await db.execute(
      "DELETE FROM circle_requests WHERE from_addr = ? AND kind = 'invite' AND circle_name = ?",
      [request.from, request.circleName],
    );
}

/** Every waiting request, oldest first. */
export async function listCircleRequests(db: Db): Promise<CircleRequestRow[]> {
  const { rows } = await db.execute(
    'SELECT from_addr, kind, name, circle_id, circle_name FROM circle_requests ORDER BY received_at',
  );
  return rows.map(row =>
    row.kind === 'join'
      ? {
          kind: 'join' as const,
          from: String(row.from_addr),
          name: String(row.name),
          circleId: String(row.circle_id),
          circleName: String(row.circle_name),
        }
      : {
          kind: 'invite' as const,
          from: String(row.from_addr),
          name: String(row.name),
          circleName: String(row.circle_name),
        },
  );
}
