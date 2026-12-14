// SPDX-License-Identifier: AGPL-3.0-or-later
export type MeshErrorCode =
  | 'NOT_ADMIN'
  | 'CIRCLE_FULL'
  | 'SESSION_NOT_READY'
  | 'DOC_TOO_LARGE'
  | 'BLUETOOTH_DENIED'
  | 'UNKNOWN';

export class MeshError extends Error {
  code: MeshErrorCode;

  constructor(code: MeshErrorCode, message: string) {
    super(message);
    this.name = 'MeshError';
    this.code = code;
  }
}

const PATTERNS: [RegExp, MeshErrorCode][] = [
  [/not.?(an?.?)?admin|sender_not_admin/i, 'NOT_ADMIN'],
  [/group.?full|room.?full|max.*members/i, 'CIRCLE_FULL'],
  [/session.?not.?ready|no.?session/i, 'SESSION_NOT_READY'],
  [/too.?large|doc.*size|unsyncable/i, 'DOC_TOO_LARGE'],
];

/** Turns anything the SDK throws into a MeshError, using its `code` and message. */
export function toMeshError(error: unknown): MeshError {
  if (error instanceof MeshError) return error;
  const { code, message } = (error ?? {}) as { code?: unknown; message?: unknown };
  const text = typeof message === 'string' ? message : String(error);
  const haystack = `${typeof code === 'string' ? code : ''} ${text}`;
  const match = PATTERNS.find(([pattern]) => pattern.test(haystack));
  return new MeshError(match ? match[1] : 'UNKNOWN', text);
}
