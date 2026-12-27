# src/features/loans

Lending (2026-12-02): a reader lends a scanned, owned book to a friend. Decisions under
"Lending" in `docs/DEVIATIONS.md`.

- `LendScreen.tsx`: opens on `PickBook.tsx`, the list of books you own (`lendableBooks`, drawn by `log/ShelfList.tsx`; search; lent
  and no-ISBN books greyed with the reason). A ready book goes to the friend step; "Not here? Scan the
  book" scans the copy (`ScanBook` from `log/ScanBookScreen.tsx`), decide what the scan
  means (`lendStep`), pick the friend, Return by, then lend. Offers to extend a friendship that ends
  first. Registered as `Lend` in both the Log and Messages stacks; opened from the book's Lend gem and
  the + in a friend's chat.
- `LoanViews.tsx`: `LoanCard` (one loan and this side's next steps), `BookLoans` (in the book view),
  `LoanRequests` (in a chat).
- `answerLoan.ts`: yes or no to an offer or a book coming back, for the card and for a friend's page on Messages.
- `OfferSheet.tsx`: an offer with its date and size, opened from that page. Closing it answers nothing.
- `TransferPage.tsx`: the waiting screen while files go across, either way (`stores/transferPage` opens it; its words are in
  `transferWords.ts`). `TransferSign.tsx`: the small ring over other pages, and for a circle catching up
  (`stores/catchingUp`). Both are mounted in `MainTabs`. How far it is comes from `domain/loanTransfer.ts`.
- `BorrowedShelf.tsx`: the Borrowed shelf just above Lent, the books borrowed now (`borrowedNow`).
- `WhatCameBack.tsx`: what a friend left in a book, to put in it or delete (`stores/cameBack` opens it).
- `LentShelf.tsx`: the Lent shelf at the bottom of Log, the books lent out now (`lentOut`: accepted, not yet back), each
  with who has it; a tap opens the loan in a sheet, not the book. Hidden when nothing is lent.
  Borrowed books get no shelf (user, 2026-12-02).
- `GiveBackSheet.tsx`: what the borrower sends with the book; all off.

Rules live in `domain/loans.ts`, the state in `stores/loans.ts`, the table in `data/loans.ts`.
