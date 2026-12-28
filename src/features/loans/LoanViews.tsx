// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Lending on screen (2026-12-02). `LoanCard` is one loan with what this side can do next;
 * `BookLoans` sits in the book view (the open loan, what came back with the book, and past loans);
 * `LoanRequests` lists what waits for an answer, in a friend's chat. On Messages it is on their page
 * (`messages/WaitingScreen`), which answers through the same `answerLoan`.
 */
import React, { useMemo, useState } from 'react';
import { Alert, Text, View } from 'react-native';

import {
  dueLabel,
  historyLine,
  isOpen,
  lentSinceLabel,
  loanLineText,
  returnByFrom,
  waitsForMe,
} from '../../domain/loans';
import { movedLabel } from '../../domain/loanTransfer';
import { inQuotes } from '../../domain/quotes';
import { pagesOnTheWay, waitingFor } from '../../domain/loanFiles';
import type { Loan, LoanExtras } from '../../domain/loans';
import { useOwnPages } from '../../stores/bookPages';
import { useLibrary } from '../../stores/library';
import { useLoanFiles, useTransfer } from '../../stores/loanFiles';
import { showTransfer } from '../../stores/transferPage';
import { useLoans } from '../../stores/loans';
import type { GiveBackPick } from '../../stores/loans';
import { deviceTimeZone } from '../../stores/stats';
import { useBookQuotes } from '../../stores/quotes';
import { useBookWords } from '../../stores/words';
import { ActionSheet } from '../../ui/ActionSheet';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Group';
import { SwitchRow } from '../../ui/FormRows';
import { ProgressBar } from '../../ui/ProgressBar';
import { makeStyles, spacing, useColors } from '../../ui/theme';
import { GiveBackSheet } from './GiveBackSheet';
import { comesWith } from './OfferSheet';
import { answerLoan } from './answerLoan';
import { showCameBack } from './WhatCameBack';
import { ensureNearby } from '../nearbyGate';
import { EventsIcon, NoDateIcon } from '../../ui/icons';
import { bookTop } from '../menuTop';

const warn = (e: unknown) => console.warn('[loans]', e);
const act = (work: Promise<unknown>) => {
  work.catch(warn);
};

/** Which kinds of the reader's own writing a book has, for the Give back sheet. */
function useHas(bookId: string): GiveBackPick {
  const book = useLibrary(s => s.books.find(b => b.id === bookId));
  const sessions = useLibrary(s => s.sessions);
  const words = useBookWords(bookId);
  const quotes = useBookQuotes(bookId);
  const notes = sessions.filter(s => s.bookId === bookId).map(s => s.notes);
  return {
    rating: book?.rating != null,
    review: Boolean(book?.review),
    quotes: quotes.length > 0 || notes.some(n => n.quote),
    notes: notes.some(n => n.note),
    words: words.length > 0,
  };
}

export function LoanCard({
  loan,
  since = false,
  onOpenCopy,
  onBack = showCameBack,
  onTransfer = showTransfer,
}: {
  loan: Loan;
  /** Opens the borrowed book to its pages; left out where there is no way there (a chat). */
  onOpenCopy?: () => void;
  /** The book is back: shows what came with it. A sheet closes first. */
  onBack?: (loanId: string) => void;
  /** Opens the waiting screen, over the tabs. A sheet closes first. */
  onTransfer?: (loanId: string) => void;
  /** Also say when it was lent (the Lent shelf's loan sheet). */
  since?: boolean;
}) {
  const styles = useStyles();
  const colors = useColors();
  const timeZone = deviceTimeZone();
  const now = Date.now();
  const loans = useLoans.getState();
  const progress = useLoans(s => s.coverProgress[loan.id]);
  const needsAfter = useLoans(s =>
    s.needsAfterReturn().some(l => l.id === loan.id),
  );
  const has = useHas(loan.bookId);
  const lent = useLibrary(s => s.books.find(b => b.id === loan.bookId));
  const allPages = useOwnPages(loan.bookId);
  const pages = useMemo(
    () => (loan.peerFiles ? allPages.filter(p => !p.leftBy && !p.draft) : []),
    [allPages, loan.peerFiles],
  );
  const files = useLoanFiles(s => s.files[loan.id]);
  const transfer = useTransfer(loan);
  const late = pagesOnTheWay(loan, files ?? [], now);
  const [givingBack, setGivingBack] = useState(false);
  const [changingDate, setChangingDate] = useState(false);
  const name = loan.peer.name || 'your friend';
  const due = isOpen(loan) ? dueLabel(loan.returnBy, now, timeZone) : null;

  const buttons: { title: string; plain?: boolean; onPress: () => void }[] = [];
  if (loan.restored) {
    if (isOpen(loan) && loan.role === 'lender')
      buttons.push({
        title: 'Mark as returned',
        onPress: () => act(loans.markReturned(loan.id)),
      });
  } else if (loan.role === 'lender') {
    if (loan.state === 'offered')
      buttons.push({
        title: 'Take back the offer',
        plain: true,
        onPress: () => act(loans.withdraw(loan.id)),
      });
    if (loan.state === 'active') {
      buttons.push(
        {
          title: 'Due back…',
          plain: true,
          onPress: () => setChangingDate(true),
        },
        {
          title: 'Mark as returned',
          onPress: () =>
            Alert.alert(
              `Is ${loan.edition.title} back with you?`,
              `It closes on ${name}'s phone. What they read stays with them.`,
              [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Mark as returned',
                  isPreferred: true,
                  onPress: () => act(loans.markReturned(loan.id)),
                },
              ],
            ),
        },
      );
    }
    if (loan.state === 'giving_back')
      buttons.push(
        {
          title: 'I have it back',
          onPress: () => act(answerLoan(loan, true, onBack)),
        },
        {
          title: 'Not yet',
          plain: true,
          onPress: () => act(answerLoan(loan, false)),
        },
      );
  } else {
    if (loan.state === 'offered')
      buttons.push(
        { title: 'Accept', onPress: () => act(answerLoan(loan, true)) },
        {
          title: 'Decline',
          plain: true,
          onPress: () => act(answerLoan(loan, false)),
        },
      );
    if (loan.state === 'active')
      buttons.push({ title: 'Give back', onPress: () => setGivingBack(true) });
    if (onOpenCopy && (loan.state === 'active' || loan.state === 'giving_back'))
      buttons.push({
        title: `Open ${name}'s copy`,
        plain: true,
        onPress: onOpenCopy,
      });
    if (needsAfter)
      buttons.push(
        {
          title: 'Finished',
          onPress: () => act(loans.afterReturn(loan.id, 'finished')),
        },
        {
          title: "Didn't finish",
          plain: true,
          onPress: () => act(loans.afterReturn(loan.id, 'dnf')),
        },
        {
          title: 'Leave it where it is',
          plain: true,
          onPress: () => act(loans.afterReturn(loan.id, 'keep')),
        },
      );
  }

  const crosses =
    transfer !== null &&
    loan.state !== 'offered' &&
    loan.state !== 'returned' &&
    (transfer.parts.length > 0 || !transfer.there);
  if (crosses)
    buttons.push({
      title: transfer.there ? 'What went with it' : 'See how far it is',
      plain: true,
      onPress: () => onTransfer(loan.id),
    });
  const offer =
    loan.role === 'borrower' && loan.state === 'offered'
      ? comesWith(loan)
      : null;
  const lentOut =
    loan.role === 'lender' &&
    (loan.state === 'active' || loan.state === 'giving_back');

  return (
    <Card style={styles.card}>
      <Text style={styles.line}>{loanLineText(loan, now, timeZone)}</Text>
      {since ? (
        <Text style={styles.sub}>{lentSinceLabel(loan, timeZone)}</Text>
      ) : null}
      {due ? <Text style={styles.sub}>{due}</Text> : null}
      {loan.restored ? (
        <Text style={styles.sub}>Restored from an export</Text>
      ) : null}
      {needsAfter ? (
        <Text style={styles.sub}>
          You hadn't finished it. Where does it go on your shelf?
        </Text>
      ) : null}
      {offer ? <Text style={styles.sub}>{offer}</Text> : null}
      {lentOut && !loan.peerFiles && (files ?? []).length > 0 ? (
        <Text style={styles.sub}>
          Only the cover goes until {name} updates Stoddle.
        </Text>
      ) : transfer && crosses && !transfer.there && !transfer.back ? (
        <Text style={styles.sub}>
          {`${movedLabel(
            transfer.moved,
            transfer.bytes,
          )} across. Keep both phones close.`}
        </Text>
      ) : null}
      {late ? (
        <Text style={styles.sub}>
          {loan.role === 'lender'
            ? `${late.there} of ${late.all} pages from ${name} are here. Keep both phones close.`
            : `${late.there} of ${late.all} pages sent. Keep both phones close.`}
        </Text>
      ) : null}
      {progress !== undefined && progress < 100 ? (
        <View style={styles.progress}>
          <Text style={styles.sub}>Sending cover… {Math.round(progress)}%</Text>
          <ProgressBar value={progress / 100} thin />
        </View>
      ) : null}
      {loan.role === 'borrower' && loan.state === 'active' && !loan.restored ? (
        <View style={styles.switch}>
          <SwitchRow
            title="Show the page I'm on"
            detail={
              loan.pageHidden
                ? `${name} can't see how far you are`
                : `${name} sees how far you are`
            }
            value={!loan.pageHidden}
            onChange={shown => act(loans.showPage(loan.id, shown))}
            trackOn={colors.buckram}
          />
        </View>
      ) : null}
      {buttons.length > 0 ? (
        <View style={styles.buttons}>
          {buttons.map(b => (
            <Button
              key={b.title}
              title={b.title}
              compact
              variant={b.plain ? 'plain' : 'primary'}
              onPress={b.onPress}
            />
          ))}
        </View>
      ) : null}
      <GiveBackSheet
        visible={givingBack}
        name={name}
        has={has}
        pages={pages}
        toLater={loan.peerFiles === true}
        onCancel={() => setGivingBack(false)}
        onSend={(pick, more) => {
          setGivingBack(false);
          ensureNearby({ queued: true }).catch(() => {});
          act(
            loans.giveBack(loan.id, pick, more).then(() => {
              if (more && more.pages.length > 0) onTransfer(loan.id);
            }),
          );
        }}
      />
      <ActionSheet
        visible={changingDate}
        title="Due back"
        top={
          lent
            ? bookTop(
                lent,
                loan.role === 'lender' ? `Lent to ${name}` : `From ${name}`,
              )
            : undefined
        }
        actions={(['none', '1m', '3m', '6m'] as const).map(choice => ({
          title: {
            none: 'No date',
            '1m': 'In 1 month',
            '3m': 'In 3 months',
            '6m': 'In 6 months',
          }[choice],
          Icon: choice === 'none' ? NoDateIcon : EventsIcon,
          chosen: choice === 'none' && loan.returnBy === null,
          onPress: () => {
            setChangingDate(false);
            act(
              loans.setReturnBy(
                loan.id,
                returnByFrom(choice, Date.now(), timeZone),
              ),
            );
          },
        }))}
        onClose={() => setChangingDate(false)}
      />
    </Card>
  );
}

/** What came back with the book: read only, kept apart from the reader's own. */
function FromPeer({
  name,
  extras,
  later,
}: {
  name: string;
  extras: LoanExtras;
  /** They let later readers see it. */
  later: boolean;
}) {
  const styles = useStyles();
  const lines: string[] = [];
  if (extras.rating != null) lines.push(`Rating: ${extras.rating} of 5`);
  if (extras.review) lines.push(extras.review);
  for (const q of extras.quotes ?? [])
    lines.push(`${inQuotes(q.text)}${q.page ? ` p. ${q.page}` : ''}`);
  for (const n of extras.notes ?? []) lines.push(n);
  for (const w of extras.words ?? [])
    lines.push(`${w.word}${w.meaning ? `: ${w.meaning}` : ''}`);
  if (lines.length === 0) return null;
  return (
    <Card style={styles.card}>
      <Text style={styles.line}>From {name}</Text>
      {lines.map((l, i) => (
        <Text key={i} style={styles.body}>
          {l}
        </Text>
      ))}
      {later ? (
        <Text style={styles.sub}>Later readers may see this too.</Text>
      ) : null}
    </Card>
  );
}

/** The book's loans: the open one (or one waiting on a choice), what came back, and the history. */
export function BookLoans({
  bookId,
  onOpenCopy,
}: {
  bookId: string;
  /** Opens the borrowed copy of a loan, or with none, the pages the reader added to one. */
  onOpenCopy?: (loanId: string | null) => void;
}) {
  const styles = useStyles();
  const all = useLoans(s => s.loans);
  // Subscribed to what the choice depends on; the list itself is made fresh each time.
  useLoans(s => s.afterDone);
  useLibrary(s => s.books);
  const after = useLoans.getState().needsAfterReturn();
  const mine = all.filter(l => l.bookId === bookId);
  const timeZone = deviceTimeZone();
  const files = useLoanFiles(s => s.files);
  // One that is back stays here while the borrower's pages are still on their way.
  const current = mine.filter(
    l =>
      isOpen(l) ||
      after.some(a => a.id === l.id) ||
      pagesOnTheWay(l, files[l.id] ?? [], Date.now()) !== null,
  );
  const history = mine
    .map(l => historyLine(l, timeZone))
    .filter((l): l is string => l !== null);
  const extras = mine.filter(
    l => l.role === 'lender' && l.extras && !l.extras.ask,
  );
  /** What came back and hasn't been answered for. */
  const waiting = mine.flatMap(l => {
    const count = waitingFor(l, files[l.id] ?? []);
    return count > 0 ? [{ loan: l, count }] : [];
  });
  // Pages added to a book that has gone back stay the reader's, and can still be opened.
  const owned = useLibrary(s => s.books.find(b => b.id === bookId)?.owned);
  const pages = useOwnPages(bookId);
  const keepsPages =
    !owned &&
    pages.length > 0 &&
    !current.some(
      l => l.role === 'borrower' && l.state !== 'offered' && isOpen(l),
    );
  if (
    current.length === 0 &&
    history.length === 0 &&
    extras.length === 0 &&
    waiting.length === 0 &&
    !keepsPages
  )
    return null;
  return (
    <View style={styles.stack}>
      {waiting.map(({ loan, count }) => (
        <Card key={loan.id} style={styles.card}>
          <Text style={styles.line}>
            {`${loan.peer.name || 'Your friend'} left ${
              count === 1 ? 'something' : `${count} things`
            } in it`}
          </Text>
          <Text style={styles.sub}>
            Nothing is in the book until you say so.
          </Text>
          <View style={styles.buttons}>
            <Button
              title="See what came back"
              compact
              onPress={() => showCameBack(loan.id)}
            />
          </View>
        </Card>
      ))}
      {current.map(l => (
        <LoanCard
          key={l.id}
          loan={l}
          onOpenCopy={onOpenCopy && (() => onOpenCopy(l.id))}
        />
      ))}
      {keepsPages && onOpenCopy ? (
        <Button
          title="Open your pages"
          variant="plain"
          onPress={() => onOpenCopy(null)}
        />
      ) : null}
      {extras.map(l => (
        <FromPeer
          key={l.id}
          name={l.peer.name || 'your friend'}
          extras={l.extras!}
          later={l.pass?.later === true}
        />
      ))}
      {history.map((h, i) => (
        <Text key={i} style={styles.sub}>
          {h}
        </Text>
      ))}
    </View>
  );
}

/**
 * What waits for this phone's answer: offers to me, and books being given back to me. With an
 * address, only that friend's.
 */
export function LoanRequests({ address }: { address?: string }) {
  const styles = useStyles();
  const all = useLoans(s => s.loans);
  const waiting = all.filter(
    l => waitsForMe(l) && (address === undefined || l.peer.address === address),
  );
  if (waiting.length === 0) return null;
  return (
    <View style={styles.stack}>
      {waiting.map(l => (
        <LoanCard key={l.id} loan={l} />
      ))}
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  stack: { gap: spacing.sm },
  card: { gap: spacing.xs, padding: spacing.md },
  line: { ...type.headline, color: colors.ink },
  sub: { ...type.footnote, color: colors.faded },
  body: { ...type.subhead, color: colors.ink },
  progress: { gap: spacing.xs },
  // The row brings its own room at the sides.
  switch: { marginHorizontal: -spacing.md },
  buttons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
}));
