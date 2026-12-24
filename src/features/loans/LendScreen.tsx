// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Lend a book (2026-12-02). It starts with a list of the books you own (the camera never opens
 * on arrival); a book on it goes straight on. "Not here? Scan the book" scans the copy in hand, so
 * the exact edition is lent: a book you own goes straight on; one on your shelf without that ISBN,
 * or not marked owned, asks first; another edition, or a new book, is added as your own owned
 * copy. Then the friend
 * (skipped from their chat), then Return by, then Send. If the friendship would end before the
 * book is due back, it offers to extend it.
 */
import React, { useMemo, useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';

import { friendState, lapseLabel } from '../../domain/friends';
import {
  lendStep,
  lendableBooks,
  matchScan,
  needsFriendshipExtension,
  returnByFrom,
} from '../../domain/loans';
import type { LendStep, ReturnByChoice } from '../../domain/loans';
import { useFriends } from '../../stores/friends';
import { useLibrary } from '../../stores/library';
import { adoptScan, useLoans } from '../../stores/loans';
import type { LendError } from '../../stores/loans';
import { deviceTimeZone } from '../../stores/stats';
import { stackedButtons } from '../../ui/alerts';
import { Button } from '../../ui/Button';
import { useDialInset } from '../../ui/dialInset';
import { DateRow } from '../../ui/FormRows';
import { isoFromDate } from '../../ui/format';
import { Group, Row } from '../../ui/Group';
import { useMistScroll } from '../../ui/mistScroll';
import { SegmentedControl } from '../../ui/SegmentedControl';
import { makeStyles, spacing } from '../../ui/theme';
import { PickBook } from './PickBook';
import { ScanBook } from '../log/ScanBookScreen';
import type { BookDraft } from '../log/LogNavigator';
import { DAY_MS } from '../../domain/friends';
import { localTime } from '../../domain/week';
import { ensureNearby } from '../nearbyGate';

export interface LendParams {
  /** The book the Lend gem was on; the scanned copy decides in the end. */
  bookId?: string;
  /** The friend whose chat the + was in. */
  friend?: string;
}

type Choice = 'none' | '1m' | '3m' | '6m' | 'pick';
const CHOICES: { value: Choice; label: string }[] = [
  { value: 'none', label: 'No date' },
  { value: '1m', label: '1 month' },
  { value: '3m', label: '3 months' },
  { value: '6m', label: '6 months' },
  { value: 'pick', label: 'Pick' },
];

const ERRORS: Record<LendError, string> = {
  NO_PAGES: 'Add its page count first, in Edit book.',
  NOT_FRIEND: 'You can lend to friends. Renew this friendship first.',
  NOT_OWNED: 'You can lend a copy you own. Mark this one as owned first.',
  NO_ISBN: 'Scan the copy to lend it.',
  ALREADY_LENT: 'This copy is already lent.',
  NO_BOOK: 'This book is no longer on your shelf.',
};

type Stage =
  | { kind: 'pick' }
  | { kind: 'scan' }
  | { kind: 'decide'; draft: BookDraft; step: LendStep; bookId: string | null }
  | { kind: 'send'; bookId: string; coverId: number | null };

export function LendScreen({
  params,
  onDone,
  onAddFirst,
}: {
  params: LendParams;
  onDone: () => void;
  /** Opens the add form with the scan; left out where there is none (a chat). */
  onAddFirst?: (draft: BookDraft) => void;
}) {
  const styles = useStyles();
  const books = useLibrary(s => s.books);
  const loans = useLoans(l => l.loans);
  const [stage, setStage] = useState<Stage>(() => {
    // The Lend gem on a book that is ready to lend skips the list.
    const hint = lendableBooks(books, loans).find(
      r => r.book.id === params.bookId && r.state === 'ready',
    );
    return hint
      ? { kind: 'send', bookId: hint.book.id, coverId: null }
      : { kind: 'pick' };
  });

  function scanned(draft: BookDraft) {
    if (!draft.isbn) return;
    const match = matchScan(books, draft.isbn, draft.title, draft.author);
    const complete = Boolean(draft.title && draft.author && draft.totalPages);
    const step = lendStep(match, complete);
    const bookId = 'book' in match ? match.book.id : null;
    if (step === 'ready' && bookId)
      setStage({ kind: 'send', bookId, coverId: draft.coverId ?? null });
    else setStage({ kind: 'decide', draft, step, bookId });
  }

  if (stage.kind === 'pick')
    return (
      <PickBook
        onPick={bookId => setStage({ kind: 'send', bookId, coverId: null })}
        onScan={() => setStage({ kind: 'scan' })}
      />
    );
  if (stage.kind === 'scan') return <ScanBook onDraft={scanned} />;
  if (stage.kind === 'decide')
    return (
      <Decide
        stage={stage}
        onAddFirst={onAddFirst}
        onBook={bookId =>
          setStage({
            kind: 'send',
            bookId,
            coverId: stage.draft.coverId ?? null,
          })
        }
        onCancel={onDone}
      />
    );
  return (
    <View style={styles.fill}>
      <SendForm
        bookId={stage.bookId}
        coverId={stage.coverId}
        friend={params.friend}
        onDone={onDone}
      />
    </View>
  );
}

function Decide({
  stage,
  onBook,
  onAddFirst,
  onCancel,
}: {
  stage: Extract<Stage, { kind: 'decide' }>;
  onBook: (bookId: string) => void;
  onAddFirst?: (draft: BookDraft) => void;
  onCancel: () => void;
}) {
  const styles = useStyles();
  const dialPad = useDialInset();
  const mistScroll = useMistScroll();
  const { draft, step, bookId } = stage;
  const book = useLibrary(s => s.books.find(b => b.id === bookId));
  const [busy, setBusy] = useState(false);

  async function run(work: () => Promise<string | null>) {
    setBusy(true);
    try {
      const id = await work();
      if (id) onBook(id);
    } finally {
      setBusy(false);
    }
  }

  async function addOwnCopy(): Promise<string | null> {
    const added = await useLibrary.getState().addBook({
      title: draft.title ?? '',
      author: draft.author ?? '',
      totalPages: draft.totalPages ?? 0,
      isbn: draft.isbn,
      ...(draft.cover ? { cover: draft.cover } : {}),
      status: 'want',
    });
    return added.ok ? added.id : null;
  }

  const adopt = async () => {
    if (!bookId || !draft.isbn) return null;
    await adoptScan(bookId, draft.isbn);
    return bookId;
  };

  let title = '';
  let body = '';
  let action: { label: string; run: () => Promise<string | null> } | null =
    null;
  switch (step) {
    case 'confirmOwned':
      title = `Lend your copy of ${book?.title ?? 'this book'}?`;
      body = "It'll be marked as owned.";
      action = { label: 'Lend it', run: adopt };
      break;
    case 'confirmSame':
      title = `Is this ${book?.title ?? 'the book'} on your shelf?`;
      body =
        'It takes the ISBN you scanned and is marked as owned. Your reading stays as it is.';
      action = { label: "Yes, that's it", run: adopt };
      break;
    case 'otherEdition':
      title = 'This is a different edition from the one on your shelf.';
      body = "Lend this one? It's added as a copy of its own.";
      action = { label: 'Lend this one', run: addOwnCopy };
      break;
    case 'addNow':
      title = `Add ${draft.title} to your shelf to lend it?`;
      body = 'It goes on Want to read, as a copy you own.';
      action = { label: 'Add and lend', run: addOwnCopy };
      break;
    case 'addFirst':
      title = 'Add this book first';
      body = onAddFirst
        ? 'Fill in its details, add it, then lend it from the book.'
        : 'Scan it on Shelf to add it, then lend it from the book or from here.';
      break;
    default:
      break;
  }

  return (
    <ScrollView
      {...mistScroll}
      contentContainerStyle={[styles.content, { paddingBottom: dialPad }]}
      contentInsetAdjustmentBehavior="automatic"
    >
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.body}>{body}</Text>
      {draft.note ? <Text style={styles.note}>{draft.note}</Text> : null}
      <View style={styles.actions}>
        {action ? (
          <Button
            title={action.label}
            busy={busy}
            onPress={() => run(action.run)}
          />
        ) : onAddFirst ? (
          <Button title="Add book" onPress={() => onAddFirst(draft)} />
        ) : null}
        <Button title="Cancel" variant="plain" onPress={onCancel} />
      </View>
    </ScrollView>
  );
}

function SendForm({
  bookId,
  coverId,
  friend: given,
  onDone,
}: {
  bookId: string;
  coverId: number | null;
  friend?: string;
  onDone: () => void;
}) {
  const styles = useStyles();
  const dialPad = useDialInset();
  const mistScroll = useMistScroll();
  const book = useLibrary(s => s.books.find(b => b.id === bookId));
  const friends = useFriends(s => s.friends);
  const now = Date.now();
  const timeZone = deviceTimeZone();
  const active = useMemo(
    () => friends.filter(f => friendState(f, now) === 'active'),
    // `now` moves every render; the list only changes with the friends.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [friends],
  );
  const [friend, setFriend] = useState<string | null>(given ?? null);
  const [choice, setChoice] = useState<Choice>('none');
  const [picked, setPicked] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const tomorrow = isoFromDate(new Date(now + DAY_MS));

  const returnBy = (): number | null => {
    if (choice === 'pick')
      return picked ? localTime(picked, 24 * 60 - 1, timeZone) : null;
    return returnByFrom(choice as ReturnByChoice, now, timeZone);
  };

  const chosen = active.find(f => f.address === friend);
  const nameOf = (address: string) =>
    friends.find(f => f.address === address)?.card?.name || 'your friend';

  async function lend() {
    if (!friend) return;
    // The offer waits for the friend; the dialog only says why it may wait.
    ensureNearby({ queued: true }).catch(() => {});
    setBusy(true);
    try {
      const result = await useLoans
        .getState()
        .lend({ bookId, friend, returnBy: returnBy(), coverId });
      if (result.ok) onDone();
      else Alert.alert("That book can't be lent yet", ERRORS[result.error]);
    } finally {
      setBusy(false);
    }
  }

  function send() {
    if (!chosen) return;
    const due = returnBy();
    if (!needsFriendshipExtension(chosen.lapsesAt, due)) {
      lend();
      return;
    }
    // Long enough to cover the loan, with a week to spare; a year at most.
    const days =
      due === null
        ? 182
        : Math.min(365, Math.ceil((due - Date.now()) / DAY_MS) + 7);
    Alert.alert(
      `Your friendship with ${nameOf(chosen.address)} ${lapseLabel(
        chosen.lapsesAt,
        Date.now(),
        timeZone,
      ).toLowerCase()}.`,
      'Would you like to extend it to cover the loan?',
      stackedButtons(
        {
          text: 'Extend',
          isPreferred: true,
          onPress: () => {
            useFriends
              .getState()
              .renew(chosen.address, days)
              .then(lend)
              .catch(() => lend());
          },
        },
        { text: 'Not now', onPress: () => lend() },
        { text: 'Cancel', style: 'cancel' },
      ),
    );
  }

  return (
    <ScrollView
      {...mistScroll}
      contentContainerStyle={[styles.content, { paddingBottom: dialPad }]}
      contentInsetAdjustmentBehavior="automatic"
    >
      <Text style={styles.title}>{book?.title ?? ''}</Text>
      <Text style={styles.body}>{book?.author ?? ''}</Text>
      {given ? null : (
        <Group
          header="Lend to"
          footer={
            active.length === 0
              ? 'Add a friend first. Lending is just for friends.'
              : null
          }
        >
          {active.map(f => (
            <Row
              key={f.address}
              title={f.card?.name || 'Friend'}
              selected={friend === f.address}
              onPress={() => setFriend(f.address)}
            />
          ))}
        </Group>
      )}
      <Group header="Due back">
        <View style={styles.segment}>
          <SegmentedControl
            options={CHOICES}
            value={choice}
            onChange={setChoice}
          />
        </View>
        {choice === 'pick' ? (
          <DateRow
            label="Date"
            value={picked}
            onChange={setPicked}
            minimumDate={tomorrow}
            fallback={tomorrow}
            open={pickerOpen}
            onToggle={() => setPickerOpen(o => !o)}
          />
        ) : null}
      </Group>
      <View style={styles.actions}>
        <Button
          title={friend ? `Lend to ${nameOf(friend)}` : 'Lend'}
          busy={busy}
          disabled={!chosen || (choice === 'pick' && !picked)}
          onPress={send}
        />
      </View>
    </ScrollView>
  );
}

const useStyles = makeStyles((colors, type) => ({
  fill: { flex: 1, backgroundColor: colors.paper },
  content: { padding: spacing.lg, gap: spacing.md },
  title: { ...type.title3, color: colors.ink },
  body: { ...type.subhead, color: colors.faded },
  note: { ...type.footnote, color: colors.faded },
  segment: { padding: spacing.sm },
  actions: { gap: spacing.sm, marginTop: spacing.md },
}));
