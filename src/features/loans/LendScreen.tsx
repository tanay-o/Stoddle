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
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';

import { inQuotes } from '../../domain/quotes';
import { friendState, lapseLabel } from '../../domain/friends';
import {
  lendStep,
  lendableBooks,
  matchScan,
  needsFriendshipExtension,
  passedOn,
  returnByFrom,
  stillIn,
} from '../../domain/loans';
import type { LendStep, ReturnByChoice } from '../../domain/loans';
import { useOwnPages } from '../../stores/bookPages';
import { usePickables } from '../../stores/bookPicks';
import { useFriends } from '../../stores/friends';
import { useLibrary } from '../../stores/library';
import { adoptScan, useLoans } from '../../stores/loans';
import type { LendError } from '../../stores/loans';
import { weighLoan } from '../../stores/loanFiles';
import type { LendPick, LoanWeight } from '../../stores/loanFiles';
import { showTransfer } from '../../stores/transferPage';
import { sizeLabel, timeLabel } from '../../domain/loanTransfer';
import { deviceTimeZone } from '../../stores/stats';
import { stackedButtons } from '../../ui/alerts';
import { BookCover } from '../../ui/BookCover';
import { Button } from '../../ui/Button';
import { bindingForTitle } from '../../domain/bindings';
import { useDialInset } from '../../ui/dialInset';
import { DateRow, SwitchRow } from '../../ui/FormRows';
import { isoFromDate, joinList } from '../../ui/format';
import { Group, Row } from '../../ui/Group';
import { useMistScroll } from '../../ui/mistScroll';
import { SegmentedControl } from '../../ui/SegmentedControl';
import { makeStyles, spacing, useColors } from '../../ui/theme';
import { PickBook } from './PickBook';
import { dayAndMonth } from './transferWords';
import { PickLines, PickPages } from './PickPage';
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

const NO_REFS = { pages: [], quotes: [], words: [] } as Record<
  'pages' | 'quotes' | 'words',
  string[]
>;
const onPage = (page: number | null) =>
  page === null ? 'No page' : `Page ${page}`;

/** What can go with the book, and what is ticked. All of it starts off. */
function useSendWith(bookId: string) {
  const loans = useLoans(s => s.loans);
  const all = useOwnPages(bookId);
  const { quotes, words } = usePickables(bookId);
  const [refs, setRefs] = useState(NO_REFS);
  const [earlier, setEarlier] = useState(false);
  const own = useMemo(() => all.filter(p => !p.leftBy && !p.draft), [all]);
  const readers = useMemo(() => passedOn(loans, bookId), [loans, bookId]);
  const hasEarlier = readers.some(
    l =>
      Object.values(l.extras ? stillIn(l.extras) : {}).some(Boolean) ||
      all.some(p => p.leftBy?.loanId === l.id),
  );
  const pick: LendPick = {
    pages: refs.pages,
    quotes: quotes
      .filter(q => refs.quotes.includes(q.ref))
      .map(({ text, page }) => ({ text, page })),
    words: words
      .filter(w => refs.words.includes(w.ref))
      .map(({ text, meaning, page }) => ({ word: text, meaning, page })),
    earlier: hasEarlier && earlier,
  };
  /** How large it all is, weighed again as things are ticked. Null until it has been. */
  const [weight, setWeight] = useState<LoanWeight | null>(null);
  const latest = useRef(pick);
  latest.current = pick;
  // By what is in it: the pick is made anew each time.
  const picked = JSON.stringify(pick);
  useEffect(() => {
    let live = true;
    weighLoan(bookId, latest.current, loans)
      .then(now => {
        if (live) setWeight(now);
      })
      .catch(error => console.warn('[loans]', error));
    return () => {
      live = false;
    };
  }, [bookId, picked, loans]);
  return {
    own,
    quotes,
    words,
    refs,
    choose: (what: keyof typeof NO_REFS, to: string[]) =>
      setRefs(now => ({ ...now, [what]: to })),
    hasEarlier,
    earlier,
    setEarlier,
    pick,
    weight,
  };
}

/** "Cover, spine and back", by what is there to send. */
const SIDES = { front: 'cover', spine: 'spine', back: 'back' } as const;
function sidesName(sides: LoanWeight['sides']): string {
  const names = joinList(sides.map(side => SIDES[side]));
  return names ? names[0]!.toUpperCase() + names.slice(1) : 'No cover yet';
}

function SendWith({
  name,
  from,
}: {
  name: string;
  from: ReturnType<typeof useSendWith>;
}) {
  const colors = useColors();
  const [choosing, setChoosing] = useState<keyof typeof NO_REFS | null>(null);
  const { own, quotes, words, refs, choose, hasEarlier, weight } = from;
  const kinds = [
    { what: 'pages', title: 'Pages you added', count: own.length },
    { what: 'quotes', title: 'Quotes', count: quotes.length },
    { what: 'words', title: 'Words', count: words.length },
  ] as const;
  const close = () => setChoosing(null);
  return (
    <>
      <Group header="Goes with the book">
        <Row
          title={weight ? sidesName(weight.sides) : 'Cover'}
          value={weight && weight.copy > 0 ? sizeLabel(weight.copy) : undefined}
        />
      </Group>
      <Group
        header="Add more, if you like"
        footer={`${name} sees these until the book is back with you. Where it came from is never sent.`}
      >
        {/* All three always, so it is plain what can go (1.2, user's decision). */}
        {kinds.map(({ what, title, count }) => (
          <Row
            key={what}
            title={title}
            subtitle={
              refs[what].length > 0
                ? `${refs[what].length} of ${count}`
                : undefined
            }
            value={
              count === 0
                ? 'None in this book'
                : refs[what].length > 0
                ? sizeLabel(weight?.[what] ?? 0)
                : 'None'
            }
            chevron={count > 0}
            onPress={count > 0 ? () => setChoosing(what) : undefined}
          />
        ))}
        {hasEarlier ? (
          <SwitchRow
            title="What earlier readers left"
            detail="Only what they said others may see"
            value={from.earlier}
            onChange={from.setEarlier}
            trackOn={colors.buckram}
          />
        ) : null}
      </Group>
      <PickPages
        visible={choosing === 'pages'}
        pages={own}
        chosen={refs.pages}
        onChange={to => choose('pages', to)}
        onClose={close}
      />
      <PickLines
        visible={choosing === 'quotes'}
        title="Quotes to send"
        lines={quotes.map(q => ({
          ref: q.ref,
          title: inQuotes(q.text),
          subtitle: onPage(q.page),
        }))}
        chosen={refs.quotes}
        onChange={to => choose('quotes', to)}
        onClose={close}
      />
      <PickLines
        visible={choosing === 'words'}
        title="Words to send"
        lines={words.map(w => ({
          ref: w.ref,
          title: w.text,
          subtitle: [w.meaning, onPage(w.page)].filter(Boolean).join(' · '),
        }))}
        chosen={refs.words}
        onChange={to => choose('words', to)}
        onClose={close}
      />
    </>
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
  /** The choices under Back by are open. */
  const [dating, setDating] = useState(false);
  const cover = useLibrary(s => s.covers[bookId]);
  const [busy, setBusy] = useState(false);
  const sendWith = useSendWith(bookId);
  const tomorrow = isoFromDate(new Date(now + DAY_MS));

  const returnBy = (): number | null => {
    if (choice === 'pick')
      return picked ? localTime(picked, 24 * 60 - 1, timeZone) : null;
    return returnByFrom(choice as ReturnByChoice, now, timeZone);
  };
  const due = returnBy();

  const chosen = active.find(f => f.address === friend);
  const nameOf = (address: string) =>
    friends.find(f => f.address === address)?.card?.name || 'your friend';

  async function lend() {
    if (!friend) return;
    // The offer waits for the friend; the dialog only says why it may wait.
    ensureNearby({ queued: true }).catch(() => {});
    setBusy(true);
    try {
      const result = await useLoans.getState().lend({
        bookId,
        friend,
        returnBy: returnBy(),
        coverId,
        send: sendWith.pick,
      });
      if (result.ok) {
        onDone();
        // Over the tabs: it waits for the friend's yes, and says to stay near.
        showTransfer(result.id);
      } else Alert.alert("That book can't be lent yet", ERRORS[result.error]);
    } finally {
      setBusy(false);
    }
  }

  function send() {
    if (!chosen) return;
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
      <View style={styles.book}>
        <BookCover
          binding={bindingForTitle(book?.title ?? '')}
          size="list"
          title={book?.title ?? ''}
          image={cover}
        />
        <View style={styles.names}>
          <Text style={styles.title}>{book?.title ?? ''}</Text>
          <Text style={styles.body}>{book?.author ?? ''}</Text>
        </View>
      </View>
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
      <Group>
        <Row
          title="Back by"
          value={due === null ? 'No date' : dayAndMonth(due)}
          chevron
          onPress={() => setDating(o => !o)}
        />
        {dating ? (
          <View style={styles.segment}>
            <SegmentedControl
              options={CHOICES}
              value={choice}
              onChange={setChoice}
            />
          </View>
        ) : null}
        {dating && choice === 'pick' ? (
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
      <SendWith
        name={friend ? nameOf(friend) : 'Your friend'}
        from={sendWith}
      />
      {sendWith.weight && sendWith.weight.all > 0 ? (
        <View style={styles.total}>
          <Text style={styles.all}>
            {sizeLabel(sendWith.weight.all)} in all
          </Text>
          <Text style={styles.body}>{timeLabel(sendWith.weight.all)}</Text>
        </View>
      ) : null}
      <Text style={styles.note}>
        {`It goes from phone to phone over Bluetooth, once ${
          friend ? nameOf(friend) : 'your friend'
        } says yes. Stay near each other until it's there. The book moves to Lent until it is back.`}
      </Text>
      <View style={styles.actions}>
        <Button
          title={friend ? `Offer it to ${nameOf(friend)}` : 'Offer it'}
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
  book: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  names: { flex: 1, gap: spacing.xs },
  title: { ...type.title3, color: colors.ink },
  body: { ...type.subhead, color: colors.faded },
  note: { ...type.footnote, color: colors.faded },
  total: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  all: { ...type.headline, color: colors.ink },
  segment: { padding: spacing.sm },
  actions: { gap: spacing.sm, marginTop: spacing.md },
}));
