// SPDX-License-Identifier: AGPL-3.0-or-later
/** The tab the app opens on, chosen in Settings → General. */
import { GEMS } from './gems';
import type { Gem } from './gems';

export type StartTab = Gem['route'];

export const parseStartTab = (saved: string | null): StartTab =>
  GEMS.find(gem => gem.route === saved)?.route ?? 'Log';

/** The saved tab while it is on the dial; otherwise Log, as the app always opened. */
export function startTab(saved: StartTab, onDial: StartTab[]): StartTab {
  return onDial.includes(saved) ? saved : 'Log';
}
