// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Answering a friend about a book, the same from its card and from their page (F28): yes takes an
 * offered book and opens the waiting screen, or says yours is back and shows what came with it; no declines, or says not yet.
 */
import type { Loan } from '../../domain/loans';
import { useLoans } from '../../stores/loans';
import { showTransfer } from '../../stores/transferPage';
import { showCameBack } from './WhatCameBack';

export async function answerLoan(
  loan: Pick<Loan, 'id' | 'state'>,
  yes: boolean,
  onBack: (loanId: string) => void = showCameBack,
): Promise<void> {
  const loans = useLoans.getState();
  if (loan.state === 'giving_back') {
    await loans.confirmGiveBack(loan.id, yes);
    if (yes) onBack(loan.id);
    return;
  }
  if (!yes) {
    await loans.decline(loan.id);
    return;
  }
  await loans.accept(loan.id);
  // Both stay near while it comes: the waiting screen says so. A phone on 1.1 doesn't say what comes.
  const taken = useLoans.getState().loans.find(l => l.id === loan.id);
  if (taken?.state === 'active' && taken.coming) showTransfer(loan.id);
}
