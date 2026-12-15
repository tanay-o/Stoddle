// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Circles show what they hold while the mesh is off (2026-12-15): with Bluetooth off or refused,
 * the SDK's store isn't open, so every read of a circle failed and its books, members and meetups
 * went blank. This wraps the mesh: each read of a circle that works is kept on the phone
 * (`data/circleMirror.ts`), and a read that fails while the mesh isn't running returns that copy.
 * Writes, and reads while the mesh runs, behave as before. Only the dial's mist says sync is off.
 */
import type { Db } from '../data/schema';
import { mirrorGet, mirrorPut } from '../data/circleMirror';
import type { MirrorKind } from '../data/circleMirror';
import type { MeshService } from '../mesh/MeshService';

const warn = (error: unknown) => console.warn('[mirror]', error);

export function mirrored(mesh: MeshService, db: Promise<Db>): MeshService {
  /** What was last written per row, so an unchanged read writes nothing. */
  const written = new Map<string, string>();

  async function read<T>(
    circle: string,
    kind: MirrorKind,
    key: string,
    fetch: () => Promise<T>,
  ): Promise<T> {
    try {
      const value = await fetch();
      const json = JSON.stringify(value ?? null);
      const row = `${circle}\u0000${kind}\u0000${key}`;
      if (written.get(row) !== json) {
        written.set(row, json);
        db.then(d => mirrorPut(d, circle, kind, key, json, Date.now())).catch(
          error => {
            written.delete(row);
            warn(error);
          },
        );
      }
      return value;
    } catch (error) {
      if (await mesh.isRunning().catch(() => false)) throw error;
      const kept = await db
        .then(d => mirrorGet(d, circle, kind, key))
        .catch(() => null);
      if (kept === null) throw error;
      return JSON.parse(kept) as T;
    }
  }

  const reads: Partial<MeshService> = {
    circleInfo: circle => read(circle, 'info', '', () => mesh.circleInfo(circle)),
    roles: circle => read(circle, 'roles', '', () => mesh.roles(circle)),
    listDocs: circle => read(circle, 'docs', '', () => mesh.listDocs(circle)),
    docJson: (circle, doc) =>
      read(circle, 'doc', doc, () => mesh.docJson(circle, doc)),
    mapGet: (circle, doc, coll, key) =>
      read(circle, 'map', JSON.stringify([doc, coll, key]), () =>
        mesh.mapGet(circle, doc, coll, key),
      ),
  };

  return new Proxy(mesh, {
    get(target, prop, receiver) {
      if (typeof prop === 'string' && prop in reads)
        return reads[prop as keyof MeshService];
      const value: unknown = Reflect.get(target, prop, receiver);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
}
