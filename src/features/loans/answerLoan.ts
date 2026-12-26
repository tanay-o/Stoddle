// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Answering a friend about a book, the same from its card and from their page (F28): yes takes an
 * offered book, or says yours is back and shows what came with it; no declines, or says not yet.
 */
import type { Loan } from '../../domain/loans';
import { useLoans } from '../../stores/loans';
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
  } else await (yes ? loans.accept(loan.id) : loans.decline(loan.id));
}
