// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The end of setup (1.2, user's design 2026-12-26): a small card, the logo, "You're in.", the logo
 * zooming away, and the books coming in along their shelves. It plays over the whole app, so Shelf is
 * already drawn behind it when the logo opens onto it.
 */
import { create } from 'zustand';

import type { BindingName } from '../domain/bindings';
import type { ProfileSymbol } from '../domain/profile';

export interface EndingCard {
  name: string;
  handle: string;
  symbol: ProfileSymbol | null;
  colour: BindingName | null;
}

interface EndingState {
  card: EndingCard | null;
  /** `cover`: the page hides the app. `open`: the logo is opening onto it, and the books come in. */
  stage: 'off' | 'cover' | 'open';
  play(card: EndingCard): void;
  open(): void;
  finish(): void;
}

export const useEnding = create<EndingState>()(set => ({
  card: null,
  stage: 'off',
  play: card => set({ card, stage: 'cover' }),
  open: () => set({ stage: 'open' }),
  finish: () => set({ card: null, stage: 'off' }),
}));
