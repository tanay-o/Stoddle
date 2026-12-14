// SPDX-License-Identifier: AGPL-3.0-or-later
import { create } from 'zustand';

import { storageSummary } from '../data/storage';
import type { StorageSummary } from '../data/storage';
import { services } from './services';

interface StorageState {
  summary: StorageSummary | null;
  refresh(): Promise<void>;
}

export const useStorage = create<StorageState>()(set => ({
  summary: null,
  async refresh() {
    set({ summary: await storageSummary(await services().db) });
  },
}));
