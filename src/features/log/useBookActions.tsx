// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What you can do with a library book, shared by Log, holding a book on a shelf, and the book
 * view: finish it (or rate it again), stop it, move it, edit it, remove it. All of it sits in one
 * Edit menu, opened with `openMenu`; a screen can add its own choices to it. The hook keeps the
 * menu and the sheets its choices open; a screen renders `sheets` once.
 */
import React, { useRef, useState } from 'react';
import { Alert } from 'react-native';
import type { ReactElement, ReactNode } from 'react';

import { bookStats, finishSummary } from '../../domain/library';
import { LIST_NAME_MAX, cleanListName } from '../../domain/lists';
import { notLentOut } from '../../domain/loans';
import { onPicksShelf } from '../../domain/picks';
import { wholeIn } from '../../domain/typedValue';
import type {
  BookStatus,
  FinishAnswers,
  FinishSummary,
  LibraryBook,
} from '../../domain/library';
import { useConfirm } from '../../ui/useConfirm';
import type { Confirmation } from '../../ui/useConfirm';
import { useCircles } from '../../stores/circles';
import { linksOf, sessionsOf, useLibrary } from '../../stores/library';
import { useLists } from '../../stores/lists';
import { useLoans } from '../../stores/loans';
import { deviceTimeZone } from '../../stores/stats';
import { ActionSheet } from '../../ui/ActionSheet';
import {
  AgainIcon,
  FinishedIcon,
  InfoIcon,
  ListAddIcon,
  LogIcon,
  LookUpIcon,
  MoveIcon,
  PageIcon,
  PencilIcon,
  PlusIcon,
  PrintBookIcon,
  StarIcon,
  TrashIcon,
} from '../../ui/icons';
import { haptics } from '../../ui/haptics';
import type { IconProps } from '../../ui/icons';
import { TextPrompt } from '../../ui/TextPrompt';
import type { SheetAction } from '../../ui/ActionSheet';
import { NumberPrompt } from '../../ui/NumberPrompt';
import { bookLookup } from '../../data/bookLookup';
import {
  BOOK_VIEW_CONSENT,
  confirmLookup,
  explainLookupsOff,
  lookupFailureText,
  offlineText,
  useLookupConsent,
} from '../lookupConsent';
import { meshErrorText } from '../meshErrorText';
import { FinishSheet } from './FinishSheet';
import { PICKS_TITLE, PILE_ORDER, PILE_TITLES } from './piles';
import { ShelfMenu } from './ShelfMenu';
import { StopSheet } from './StopSheet';
import { bookTop } from '../menuTop';

/** One thing to do with a book, in its Edit menu or on Edit book. */
export interface BookAction {
  key:
    | 'log'
    | 'page'
    | 'finish'
    | 'rate'
    | 'reason'
    | 'owned'
    | 'start'
    | 'edit'
    | 'move'
    | 'list'
    | 'details'
    | 'remove';
  title: string;
  Icon: (props: IconProps) => ReactElement;
  /** What it is set to now. */
  value?: string;
  danger?: boolean;
  onPress: () => void;
}

/** What the Edit menu holds; the rest is on Edit book. */
const IN_MENU: ReadonlySet<BookAction['key']> = new Set([
  'log',
  'finish',
  'start',
  'move',
  'edit',
]);

/**
 * The Lists sheet's New List… waits this long before asking for the name: iOS shows only one modal
 * at a time. The Edit menu's own choices wait for the menu's `onDismissed` instead.
 */
const AFTER_MENU_MS = 350;

type Finishing = {
  book: LibraryBook;
  mode: 'finish' | 'rate';
  summary: FinishSummary | null;
} | null;

export function useBookActions({
  onEdit,
  onLog,
}: {
  onEdit: (book: LibraryBook) => void;
  /** Log reading for a book on the Reading pile; left out where logging isn't offered. */
  onLog?: (book: LibraryBook) => void;
}) {
  const { ask, sheet } = useConfirm();
  const consent = useLookupConsent();
  const [error, setError] = useState<string | null>(null);
  const [moving, setMoving] = useState<LibraryBook | null>(null);
  /** The book whose page is being changed (1.1). */
  const [paging, setPaging] = useState<LibraryBook | null>(null);
  const [needsPages, setNeedsPages] = useState<LibraryBook | null>(null);
  const [finishing, setFinishing] = useState<Finishing>(null);
  const [stopping, setStopping] = useState<LibraryBook | null>(null);
  /** The book whose lists are being chosen, and whether a new list's name is being asked. */
  const [listing, setListing] = useState<LibraryBook | null>(null);
  const [naming, setNaming] = useState<LibraryBook | null>(null);
  const lists = useLists(state => state.lists);
  const loans = useLoans(state => state.loans);
  const members = useLists(state => state.members);
  const [menu, setMenu] = useState<{
    book: LibraryBook;
    extra: SheetAction[];
  } | null>(null);
  /** The menu's choice, run once the menu has fully closed (`ActionSheet` `onDismissed`). */
  const chosen = useRef<(() => void) | null>(null);

  function startFinish(target: LibraryBook, mode: 'finish' | 'rate') {
    setError(null);
    setFinishing({ book: target, mode, summary: null });
  }

  /** Fetch Details Again (moved here from Edit book, 2026-12-02), as the Internet setting allows. */
  async function fetchDetails(target: LibraryBook) {
    setError(null);
    if (consent.choice === 'never') {
      explainLookupsOff();
      return;
    }
    const isOnline = await bookLookup()
      .online()
      .catch(() => false);
    if (!isOnline) {
      setError(offlineText('later'));
      return;
    }
    if (!(await confirmLookup(consent, BOOK_VIEW_CONSENT))) return;
    try {
      const found = await useLibrary.getState().fetchDetails(target.id);
      Alert.alert(
        found ? 'Details updated' : "Open Library doesn't know this book.",
      );
    } catch (e) {
      setError(lookupFailureText(e, 'later'));
    }
  }

  function startStop(target: LibraryBook) {
    setError(null);
    setStopping(target);
  }

  async function saveFinish(answers: FinishAnswers) {
    if (!finishing) return;
    const { book: target, mode } = finishing;
    try {
      await useLibrary.getState().finish(target.id, answers);
    } catch (e) {
      setFinishing(null);
      setError(meshErrorText(e));
      return;
    }
    const library = useLibrary.getState();
    const done = library.books.find(b => b.id === target.id);
    if (mode === 'rate' || !done) {
      setFinishing(null);
      return;
    }
    setFinishing({
      book: done,
      mode,
      summary: finishSummary(
        done,
        sessionsOf(library.sessions, done.id),
        Date.now(),
        deviceTimeZone(),
      ),
    });
  }

  async function moveTo(target: LibraryBook, to: BookStatus) {
    setError(null);
    if (to === 'finished') {
      startFinish(target, 'finish');
      return;
    }
    if (to === 'dnf') {
      setStopping(target);
      return;
    }
    try {
      const result = await useLibrary.getState().move(target.id, to);
      if (result.ok) haptics.moved();
      else setNeedsPages(target);
    } catch (e) {
      setError(meshErrorText(e));
    }
  }

  function confirmRemove(target: LibraryBook) {
    ask(removeBookConfirmation(target, e => setError(meshErrorText(e))));
  }

  /** The page a book has reached, for the Didn't finish sheet. */
  function pageOf(target: LibraryBook): number {
    const { sessions } = useLibrary.getState();
    return bookStats(
      target.totalPages,
      sessionsOf(sessions, target.id),
      Date.now(),
      deviceTimeZone(),
      target,
    ).page;
  }

  function actionsFor(target: LibraryBook): BookAction[] {
    // Lent out, it is on Lent until it is home, so it starts on no other shelf meanwhile.
    const lent = notLentOut(loans, [target]).length === 0;
    const actions: BookAction[] = [];
    if (target.status === 'reading') {
      if (onLog)
        actions.push({
          key: 'log',
          title: 'Log reading',
          Icon: PlusIcon,
          onPress: () => onLog(target),
        });
      if (target.totalPages > 0)
        actions.push({
          key: 'page',
          title: 'Change page…',
          Icon: PageIcon,
          value: `${pageOf(target)} of ${target.totalPages}`,
          onPress: () => {
            setError(null);
            setPaging(target);
          },
        });
      actions.push({
        key: 'finish',
        title: 'Mark as finished',
        Icon: FinishedIcon,
        onPress: () => startFinish(target, 'finish'),
      });
    } else if (!lent) {
      actions.push({
        key: 'start',
        title: target.status === 'finished' ? 'Read it again' : 'Start reading',
        Icon: target.status === 'finished' ? AgainIcon : LogIcon,
        onPress: () => moveTo(target, 'reading'),
      });
    }
    if (target.status === 'finished')
      actions.push({
        key: 'rate',
        title: 'Your rating',
        Icon: StarIcon,
        value: target.rating ? String(target.rating) : undefined,
        onPress: () => startFinish(target, 'rate'),
      });
    if (target.status === 'dnf')
      actions.push({
        key: 'reason',
        title: 'Why you stopped',
        Icon: InfoIcon,
        onPress: () => startStop(target),
      });
    actions.push(
      {
        key: 'edit',
        title: 'Edit book',
        Icon: PencilIcon,
        onPress: () => onEdit(target),
      },
      ...(lent
        ? []
        : [
            {
              key: 'move' as const,
              title: 'Move to…',
              Icon: MoveIcon,
              value: onPicksShelf(target)
                ? PICKS_TITLE
                : PILE_TITLES[target.status],
              onPress: () => {
                setError(null);
                setMoving(target);
              },
            },
          ]),
      // A borrowed book is its lender's, and a Stoddle pick stays one (1.2).
      ...(target.borrowed || target.stoddle
        ? []
        : [
            {
              key: 'owned' as const,
              // A copy of your own (0.11.0): a scanned book starts owned.
              title: target.owned ? "I don't own it" : 'Mark as owned',
              Icon: PrintBookIcon,
              onPress: () => {
                useLibrary
                  .getState()
                  .setOwned(target.id, !target.owned)
                  .catch(e => setError(meshErrorText(e)));
              },
            },
          ]),
      {
        key: 'list',
        title: 'Add to a list…',
        Icon: ListAddIcon,
        onPress: () => {
          setError(null);
          setListing(target);
        },
      },
      ...(consent.choice !== 'never'
        ? [
            {
              key: 'details' as const,
              title: 'Look up details again',
              Icon: LookUpIcon,
              onPress: () => {
                fetchDetails(target).catch(() => {});
              },
            },
          ]
        : []),
      {
        key: 'remove',
        title: 'Remove from shelf',
        Icon: TrashIcon,
        danger: true,
        onPress: () => confirmRemove(target),
      },
    );
    return actions;
  }

  /**
   * The Edit menu's choices (1.2, user-approved picture 2026-12-27): what is done with the book, then
   * the screen's own extras and Edit book, where everything about the book is.
   */
  function menuFor(
    target: LibraryBook,
    extra: SheetAction[] = [],
  ): SheetAction[] {
    const actions = actionsFor(target).filter(a => IN_MENU.has(a.key));
    const later = (onPress: () => void) => () => {
      chosen.current = onPress;
    };
    const does = actions.filter(a => a.key !== 'edit').map(toSheet);
    const about = [
      ...extra,
      ...actions.filter(a => a.key === 'edit').map(toSheet),
    ];
    return [
      ...does,
      ...about.map((action, i) => ({ ...action, startsGroup: i === 0 })),
    ].map(action => ({ ...action, onPress: later(action.onPress) }));
  }

  function openMenu(target: LibraryBook, extra: SheetAction[] = []) {
    setError(null);
    setMenu({ book: target, extra });
  }

  const sheets: ReactNode = (
    <>
      <ActionSheet
        visible={menu !== null}
        title={menu?.book.title}
        top={menu ? bookTop(menu.book, menu.book.author) : undefined}
        actions={menu ? menuFor(menu.book, menu.extra) : []}
        onClose={() => setMenu(null)}
        onDismissed={() => {
          const run = chosen.current;
          chosen.current = null;
          run?.();
        }}
      />

      <ShelfMenu
        visible={moving !== null}
        title="Move to"
        top={moving ? bookTop(moving) : undefined}
        shelves={PILE_ORDER.filter(
          status =>
            status !== moving?.status || (moving && onPicksShelf(moving)),
        )}
        onPick={status => {
          if (moving) moveTo(moving, status);
        }}
        onClose={() => setMoving(null)}
      />

      <ActionSheet
        visible={listing !== null}
        title="Lists"
        top={listing ? bookTop(listing) : undefined}
        actions={[
          ...lists.map(list => {
            const on =
              !!listing && (members[list.id] ?? []).includes(listing.id);
            return {
              title: list.name,
              Icon: ListAddIcon,
              chosen: on,
              onPress: () => {
                if (!listing) return;
                const store = useLists.getState();
                (on
                  ? store.drop(list.id, listing.id)
                  : store.add(list.id, listing.id)
                ).catch(e => setError(meshErrorText(e)));
              },
            };
          }),
          {
            title: 'New list…',
            Icon: PlusIcon,
            pinned: true,
            onPress: () => {
              const target = listing;
              setTimeout(() => setNaming(target), AFTER_MENU_MS);
            },
          },
        ]}
        onClose={() => setListing(null)}
      />

      <TextPrompt
        visible={naming !== null}
        heading="New list"
        message={`Name a list to put ${
          naming?.title ?? 'this book'
        } on. It stays on this phone.`}
        label="Name"
        action="Add"
        invalid={`Give the list a name, up to ${LIST_NAME_MAX} characters.`}
        parse={cleanListName}
        onCancel={() => setNaming(null)}
        onSave={async name => {
          if (!naming) return;
          const id = await useLists.getState().create(name);
          if (id) await useLists.getState().add(id, naming.id);
          setNaming(null);
        }}
      />

      <TextPrompt
        visible={paging !== null}
        heading="Page you're on"
        message="Your sessions stay as they are."
        label="Page"
        action="Save"
        invalid={`Type a page from 0 to ${paging?.totalPages ?? 0}.`}
        initial={paging ? String(pageOf(paging)) : undefined}
        parse={text => wholeIn(text, 0, paging?.totalPages ?? 0)}
        keyboardType="number-pad"
        onCancel={() => setPaging(null)}
        onSave={async page => {
          if (!paging) return;
          const target = paging;
          setPaging(null);
          try {
            await useLibrary.getState().setPage(target.id, page);
          } catch (e) {
            setError(meshErrorText(e));
          }
        }}
      />

      <NumberPrompt
        visible={needsPages !== null}
        heading="How many pages?"
        message={`Stoddle needs to know how long ${
          needsPages?.title ?? ''
        } is before you start.`}
        label="Pages"
        action="Start reading"
        invalid="Total pages needs a whole number, 1 or more."
        onCancel={() => setNeedsPages(null)}
        onSave={async pages => {
          if (!needsPages) return;
          const target = needsPages;
          await useLibrary.getState().setPages(target.id, pages);
          setNeedsPages(null);
          await moveTo({ ...target, totalPages: pages }, 'reading');
        }}
      />

      <FinishSheet
        visible={finishing !== null}
        title={finishing?.book.title ?? ''}
        heading={finishing?.mode === 'rate' ? 'Your rating' : 'You finished it'}
        initial={{
          rating: finishing?.book.rating ?? null,
          review: finishing?.book.review ?? null,
        }}
        summary={finishing?.summary ?? null}
        onCancel={() => setFinishing(null)}
        onSave={saveFinish}
      />

      <StopSheet
        visible={stopping !== null}
        title={stopping?.title ?? ''}
        page={stopping && stopping.status !== 'dnf' ? pageOf(stopping) : null}
        initial={stopping?.dnfReason ?? null}
        onCancel={() => setStopping(null)}
        onSave={async reason => {
          if (!stopping) return;
          try {
            await useLibrary.getState().stop(stopping.id, reason);
          } catch (e) {
            setError(meshErrorText(e));
          }
          setStopping(null);
        }}
      />
      {sheet}
    </>
  );

  return {
    error,
    setError,
    actionsFor,
    openMenu,
    startFinish,
    startStop,
    moveTo,
    openMove: (target: LibraryBook) => {
      setError(null);
      setMoving(target);
    },
    confirmRemove,
    sheets,
  };
}

function toSheet(action: BookAction): SheetAction {
  return {
    title: action.title,
    Icon: action.Icon,
    value: action.value,
    onPress: action.onPress,
    destructive: action.danger,
    detail:
      action.key === 'edit'
        ? 'Cover, details, your copy, rating, lists'
        : undefined,
  };
}

/** What is asked before a book leaves the library, and the removal itself. */
export function removeBookConfirmation(
  target: LibraryBook,
  onError: (e: unknown) => void,
  onRemoved?: () => void,
): Confirmation {
  const { links } = useLibrary.getState();
  const { circles } = useCircles.getState();
  const shared = linksOf(links, target.id).some(link =>
    circles.some(c => c.id === link.circleId),
  );
  return {
    title: `Remove ${target.title}?`,
    message: shared
      ? 'The book and its sessions will be deleted from this phone. Your circles keep what they already have.'
      : 'The book and its sessions will be deleted from this phone.',
    action: {
      title: 'Remove book',
      destructive: true,
      onPress: () => {
        useLibrary
          .getState()
          .remove(target.id)
          .then(() => onRemoved?.())
          .catch(onError);
      },
    },
  };
}
