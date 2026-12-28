// SPDX-License-Identifier: AGPL-3.0-or-later
/** The waiting screen for what goes across with a lent book (1.2): which loan it shows, if any. */
import { create } from 'zustand';

interface TransferPageState {
  loanId: string | null;
  show(loanId: string): void;
  close(): void;
}

export const useTransferPage = create<TransferPageState>()(set => ({
  loanId: null,
  show: loanId => set({ loanId }),
  close: () => set({ loanId: null }),
}));

export const showTransfer = (loanId: string): void =>
  useTransferPage.getState().show(loanId);
