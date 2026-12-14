// SPDX-License-Identifier: AGPL-3.0-or-later
import { GEMS } from '../domain/gems';
import { startTab } from '../domain/startTab';
import type { StartTab } from '../domain/startTab';
import { useAppearance } from '../stores/appearance';
import { useDialGems } from '../stores/gems';

/** The tabs on your dial, in its order. */
export function useDialTabs(): StartTab[] {
  return useDialGems().map(
    id => GEMS.find(gem => gem.id === id)?.route ?? 'Log',
  );
}

/** The tab the app opens on. */
export function useStartTab(): StartTab {
  const saved = useAppearance(state => state.openingTab);
  return startTab(saved, useDialTabs());
}
