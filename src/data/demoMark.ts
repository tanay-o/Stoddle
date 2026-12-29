// SPDX-License-Identifier: AGPL-3.0-or-later
/** The demo's record in `kv`: what `stores/demo.ts` made. Here so that Bloom can leave its books out. */
import { kvGet } from './kv';
import type { Db } from './schema';

export const KV_DEMO_MADE = 'demo_made';

/** The books the demo on this phone made; none without a demo. */
export async function demoBookIds(db: Db): Promise<string[]> {
  const raw = await kvGet(db, KV_DEMO_MADE);
  if (raw === null) return [];
  return (JSON.parse(raw) as { books?: string[] }).books ?? [];
}
