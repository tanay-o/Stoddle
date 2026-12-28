// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A circle catching up with another phone (1.2): its docs change several times in a few seconds. The
 * SDK never says how much is left, so this is only a sign that something moves, never an amount. A
 * single change, such as your own or one session, shows nothing.
 */
import { create } from 'zustand';

import { services } from './services';

const ENOUGH = 3;
const WITHIN_MS = 5000;
/** Quiet for this long, it is done. */
export const QUIET_MS = 3000;

export const useCatchingUp = create<{ circleId: string | null }>()(() => ({
  circleId: null,
}));

const changes = new Map<string, number[]>();
let quiet: ReturnType<typeof setTimeout> | undefined;

/** Call once for each mesh, before it starts. */
export function attachCatchingUp(): void {
  services().mesh.on('doc_changed', ({ circle }) => {
    const now = Date.now();
    const recent = [...(changes.get(circle) ?? []), now].filter(
      at => now - at < WITHIN_MS,
    );
    changes.set(circle, recent);
    const { circleId } = useCatchingUp.getState();
    if (recent.length < ENOUGH && circleId !== circle) return;
    if (circleId !== circle) useCatchingUp.setState({ circleId: circle });
    clearTimeout(quiet);
    quiet = setTimeout(() => {
      changes.clear();
      useCatchingUp.setState({ circleId: null });
    }, QUIET_MS);
    // Under Jest a timer would hold the run open.
    (quiet as { unref?: () => void }).unref?.();
  });
}
