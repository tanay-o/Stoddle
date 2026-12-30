// SPDX-License-Identifier: AGPL-3.0-or-later
/** Writes this phone's own log of one circle book, following the spec's write rules. */
import { chatGuardBook } from '../domain/circleBooks';
import { ownMemberDoc } from '../domain/docs';
import { memberLogFromDoc, planLogWrites } from '../domain/memberDoc';
import type { LogWrite } from '../domain/memberDoc';
import type { MemberLog } from '../domain/stats';
import { MeshError } from '../mesh/MeshError';
import type { MeshService } from '../mesh/MeshService';
import { useChat } from './chat';
import { services } from './services';
import { tidyShared } from './sharedItems';
import { useStats } from './stats';

async function applyWrite(
  mesh: MeshService,
  circle: string,
  doc: string,
  write: LogWrite,
): Promise<void> {
  switch (write.op) {
    case 'set':
      return mesh.mapSet(circle, doc, write.coll, write.key, write.value);
    case 'delete':
      return mesh.mapDelete(circle, doc, write.coll, write.key);
    case 'push':
      for (const item of write.items)
        await mesh.listPush(circle, doc, write.coll, item);
      return;
    case 'replaceList':
      if (write.previousLength > 0)
        await mesh.listDelete(circle, doc, write.coll, 0, write.previousLength);
      for (const item of write.items)
        await mesh.listPush(circle, doc, write.coll, item);
  }
}

/** Own-log updates run one at a time, so two quick saves can't read the same "before". */
let queue: Promise<unknown> = Promise.resolve();

const same = (a: MemberLog, b: MemberLog) =>
  JSON.stringify(a) === JSON.stringify(b);

/**
 * Reads this phone's own log of a circle book, applies a change and writes back only what
 * changed, then flushes. Nothing is written when the change leaves the log as it was.
 */
export function updateOwnCircleLog(
  circle: string,
  bookId: string,
  change: (log: MemberLog) => MemberLog,
): Promise<void> {
  const run = async () => {
    const { mesh } = services();
    const me = mesh.address();
    if (!me)
      throw new MeshError('SESSION_NOT_READY', 'Syncing has not started yet');
    const doc = ownMemberDoc(me, me);
    const before = memberLogFromDoc(
      await mesh.docJson(circle, doc).catch(() => null),
      bookId,
    );
    const after = change(before);
    if (same(before, after)) return;
    for (const write of planLogWrites(before, after, Date.now(), bookId))
      await applyWrite(mesh, circle, doc, write);
    mesh.flush(circle, doc);
    // Reading fills this document too, beside what was shared (step 12b).
    tidyShared(circle).catch(error => console.warn('[circle] tidy', error));
    // The open chat's spoiler guard follows its book's page.
    const chat = useChat.getState();
    if (chat.circleId === circle && chatGuardBook(chat.bookId) === bookId)
      useChat.setState({ readerPage: after.page });
    await useStats.getState().refresh();
  };
  const next = queue.then(run, run);
  queue = next.catch(() => undefined);
  return next;
}

/** This phone's own log of a circle book, as the circle holds it. */
export async function readOwnCircleLog(
  circle: string,
  bookId: string,
): Promise<MemberLog> {
  const { mesh } = services();
  const me = mesh.address();
  if (!me)
    throw new MeshError('SESSION_NOT_READY', 'Syncing has not started yet');
  return memberLogFromDoc(
    await mesh.docJson(circle, ownMemberDoc(me, me)).catch(() => null),
    bookId,
  );
}
