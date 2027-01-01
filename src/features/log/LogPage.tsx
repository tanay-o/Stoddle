// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The Log reading page (0.13.0; full screen in 0.14.0). It opens over whatever screen asked
 * (`openLogFor`), from every place you can log reading: a full page slides up while the book's
 * cover flies out of where it was and settles on the left, under Cancel and Save, beside the book.
 * Below are the page and minutes wheels with the timer, and the Words, Quotes and Notes tabs
 * (`LogForm`). It is made
 * to stay open while you read: the nav dial stays in reach with the page's own gems, Look up,
 * Timer, Note and Quote. A word looked up is kept in the book's words, on the page you are on.
 * Swipe the top down, go back or pick a tab, and a page holding something typed or a timer waits
 * out of view, as you left it, behind the dial's ⏸; the timer pauses until you are back. Cancel discards it, asking
 * first. With Reduce Motion, it fades in and out instead.
 */
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Alert,
  BackHandler,
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { usePanGesture } from 'react-native-gesture-handler';
import {
  KeyboardStickyView,
  KeyboardToolbar,
} from 'react-native-keyboard-controller';
import Animated, {
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  FadeOut,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
  useDerivedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { bindingForTitle } from '../../domain/bindings';
import { coverShape, realBox } from '../../domain/bookBox';
import { flightPose } from '../../domain/coverFlight';
import type { Rect } from '../../domain/coverFlight';
import { bookPage, furthestLogged } from '../../domain/library';
import { minutesLabel } from '../../domain/minuteOptions';
import { pictureShape } from '../../domain/pictureShape';
import { minutesLeft, speed } from '../../domain/stats';
import { savedQuotes, savedThoughts } from '../../domain/sessionNotes';
import type { Session } from '../../domain/types';
import { validateSession } from '../../domain/validate';
import { sessionsOf, useLibrary } from '../../stores/library';
import { SessionInvalidError, timerElapsedMs, useLog } from '../../stores/log';
import { useBookQuotes, useQuotes } from '../../stores/quotes';
import { usePageScan } from '../../stores/pageScan';
import { useHowWasIt } from '../../stores/howWasIt';
import { useLogDraft } from '../../stores/logDraft';
import { useLogPage } from '../../stores/logPage';
import { usePrintedSize } from '../../stores/printedSizes';
import type { LogPageRequest } from '../../stores/logPage';
import { coverBox } from '../../ui/coverBox';
import { EdgeBack } from '../../ui/EdgeSwipe';
import { haptics } from '../../ui/haptics';
import { motionTiming } from '../../ui/motion';
import { makeStyles, radius, sizes, spacing, useColors } from '../../ui/theme';
import { LogForm } from './LogForm';
import type { LogFormDraft, LogTab, SessionInput } from './LogForm';
import { discardTimer, openLogFor } from './openLog';
import { quoteErrorText } from './QuotesSection';
import { OtherTimerLine, useNow } from './TimerPanel';
import { shouldOpenUnlock } from './unlockAfterSave';
import { usePageScanner } from '../scan/usePageScanner';
import { keepWord } from './keepWord';
import { WordsSection, lookUp } from './WordsSection';
import { useWalkthroughVisit } from '../walkthrough/useWalkthroughVisit';
import { useWalkthroughs } from '../../stores/walkthroughs';
import { useConfirm } from '../../ui/useConfirm';
import { MyCover } from '../MyCover';
import { HeldCover } from '../HeldCover';

/** How far down, or how fast, a swipe on the page closes it. */
const CLOSE_DRAG = 120;
const CLOSE_VELOCITY = 800;
/** An ordinary book's cover beside the title, and how broad one may be. */
const COVER = { width: 74, height: 108 };
const COVER_WIDEST = 116;

export function LogPage() {
  const request = useLogPage(state => state.open);
  if (!request) return null;
  // A new open starts fresh, even for the same book.
  return <LogPageBody key={request.at} request={request} />;
}

/** "Publisher · 2019 · ISBN 978…", or null when nothing is known. */
export function editionLine(
  publisher: string | null | undefined,
  published: string | null | undefined,
  isbn: string | null,
): string | null {
  const parts = [publisher, published, isbn ? `ISBN ${isbn}` : null].filter(
    (part): part is string => Boolean(part),
  );
  return parts.length > 0 ? parts.join(' · ') : null;
}

/** "About 42 pages an hour · about 6 h left", or null without a pace. */
export function paceLine(
  sessions: Session[],
  page: number,
  totalPages: number,
  now: number,
): string | null {
  const perHour = speed(sessions, now);
  const left = minutesLeft(page, totalPages, perHour);
  if (perHour === null || left === null) return null;
  const rate = `About ${Math.round(perHour)} pages an hour`;
  return left === 0 ? rate : `${rate} · about ${minutesLabel(left)} left`;
}

function LogPageBody({ request }: { request: LogPageRequest }) {
  const styles = useStyles();
  const { ask, sheet } = useConfirm();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const { close } = useLogPage.getState();
  const book = useLibrary(state =>
    state.books.find(b => b.id === request.bookId),
  );
  const allSessions = useLibrary(state => state.sessions);
  const ownQuotes = useBookQuotes(request.bookId);
  const cover = useLibrary(state => state.covers[request.bookId]);
  const details = useLibrary(state => state.details[request.bookId]);
  const { log, edit, remove, stopTimer } = useLog.getState();
  /** Minutes a stopped timer gave, when the page opened for them. */
  const [timerMinutes] = useState(
    request.as.mode === 'timer' ? { minutes: request.as.minutes, at: 0 } : null,
  );
  const [landed, setLanded] = useState(false);
  const dirtyRef = useRef<() => boolean>(() => false);
  const colors = useColors();
  const [lookingUp, setLookingUp] = useState(false);
  /** A tab asked for from outside the form: Words, once a word is looked up. */
  const [openTab, setOpenTab] = useState<{ tab: LogTab; at: number } | null>(
    null,
  );
  /** The page on the wheel, where a word looked up is kept. */
  const wheelPage = useRef(0);
  const { scan, sheet: scanSheet } = usePageScanner();
  const scanning = usePageScan(
    state =>
      state.open?.overLog === true && state.open.bookId === request.bookId,
  );
  const [scanned, setScanned] = useState<{ page: number; at: number } | null>(
    null,
  );
  const [openNote, setOpenNote] = useState<{
    field: 'note' | 'quote';
    at: number;
  } | null>(null);
  const onPageChange = useCallback((p: number) => {
    wheelPage.current = p;
  }, []);

  const sessions = useMemo(
    () => sessionsOf(allSessions, request.bookId),
    [allSessions, request.bookId],
  );
  /** What you said about a book on Finished before the page opened (1.1). */
  const finished = request.as.mode === 'new' ? request.as.finished : undefined;
  // A finished book is at its end, where nothing more could be logged: its log starts at 0.
  const onFinished = book?.status === 'finished' && request.as.mode !== 'edit';
  const page = book && !onFinished ? bookPage(book, sessions) : 0;

  // Where the cover lands: on the left under the bar.
  const printed = usePrintedSize(request.bookId);
  const [large, small] = useMemo(
    () => [
      coverBox('large', cover, printed),
      realBox(COVER, coverShape(printed, pictureShape(cover)), COVER_WIDEST),
    ],
    [cover, printed],
  );
  const to: Rect = {
    x: spacing.md,
    y: insets.top + sizes.minTap + spacing.sm,
    ...small,
  };
  const panelHeight = window.height;

  const progress = useSharedValue(0);
  /** A small bounce as the cover lands. */
  const settle = useSharedValue(1);
  const drag = useSharedValue(0);
  const from = reduceMotion ? null : request.from;

  function finishClose() {
    // What it held is saved or let go: no draft waits for it. An edit never had one.
    if (request.as.mode !== 'edit')
      useLogDraft
        .getState()
        .clear()
        .catch(error => console.warn('[logDraft]', error));
    close();
  }

  /** How far the cover has scrolled up: it only flies back from near its place. */
  const scrolled = useRef(0);

  function animateClose() {
    Keyboard.dismiss();
    if (scrolled.current < to.height / 3) setLanded(false);
    progress.value = withTiming(
      0,
      motionTiming('standard', 'in', reduceMotion),
      done => {
        if (done) scheduleOnRN(finishClose);
      },
    );
  }

  const minimized = useLogPage(state => state.minimized);
  // The first time Log reading opens, its walkthrough explains the disc, once the page is up and
  // has landed. Never while it is put away: a draft restored at launch (or by the demo) opens the
  // page minimized, off screen, and a tip there would hold every tap with its card out of sight.
  // Reached here, before the visit's effect runs: MainTabs' milestone effect would come after this
  // child's.
  const tipWaits = minimized || !landed;
  useEffect(() => {
    if (tipWaits) return;
    useWalkthroughs
      .getState()
      .reach('firstSession')
      .catch(error => console.warn('[walkthroughs]', error));
  }, [tipWaits]);
  useWalkthroughVisit('LogPage', { waitFor: tipWaits });
  const holdsRef = useRef<() => boolean>(() => false);
  const editingSession = request.as.mode === 'edit';
  /** Something typed or turned, the timer on this book, or a session brought back after a restart. */
  const holds = () =>
    dirtyRef.current() ||
    (!editingSession &&
      (useLog.getState().timer?.bookId === request.bookId ||
        request.draft !== undefined));

  holdsRef.current = holds;

  // The disc stands in for the nav dial while the page is up.
  useEffect(() => {
    useLogPage.getState().setDiscShown(!minimized);
    return () => useLogPage.getState().setDiscShown(false);
  }, [minimized]);

  /** Out of view, kept as it is. */
  function putAway() {
    Keyboard.dismiss();
    setLookingUp(false);
    useLogPage.getState().minimize();
  }

  /** Back, a swipe or a tab: waits out of view when it holds something, else closes. */
  function leavePage() {
    if (holds()) putAway();
    else animateClose();
  }

  /** Discard: throws away what it holds, asking first. */
  function requestDiscard() {
    ask({
      message: "What you typed and the time won't be saved.",
      action: {
        title: 'Discard log',
        destructive: true,
        onPress: () => {
          if (!editingSession) discardTimer(request.bookId);
          animateClose();
        },
      },
    });
  }

  useEffect(() => {
    if (minimized) {
      drag.value = withTiming(0, motionTiming('quick', 'out', reduceMotion));
      progress.value = withTiming(
        0,
        motionTiming('standard', 'in', reduceMotion),
      );
      return;
    }
    progress.value = withTiming(
      1,
      motionTiming('standard', 'out', reduceMotion),
      done => {
        if (done) scheduleOnRN(setLanded, true);
      },
    );
  }, [minimized, progress, drag, reduceMotion]);

  const felt = useRef(false);
  useEffect(() => {
    if (!landed) return;
    if (felt.current) return;
    felt.current = true;
    haptics.swipe();
    if (!reduceMotion)
      settle.value = withSequence(
        withTiming(1.06, { duration: 90 }),
        withSpring(1, { damping: 9, stiffness: 220 }),
      );
  }, [landed, reduceMotion, settle]);

  useEffect(() => {
    if (minimized) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      // The page scanner over it goes first.
      if (usePageScan.getState().open) return false;
      leavePage();
      return true;
    });
    return () => sub.remove();
  });

  // The page follows a downward drag on its top edge; far or fast enough, it closes.
  const pan = usePanGesture({
    activeOffsetY: [-10, 10],
    onUpdate: event => {
      'worklet';
      drag.value = Math.max(0, event.translationY);
    },
    onDeactivate: event => {
      'worklet';
      if (event.translationY > CLOSE_DRAG || event.velocityY > CLOSE_VELOCITY)
        scheduleOnRN(leavePage);
      else drag.value = withTiming(0, { duration: 150 });
    },
  });

  /** How far the page is moved down just now; the disc undoes it to grow from the dial. */
  const panelShift = useDerivedValue(
    () =>
      (reduceMotion
        ? 0
        : interpolate(progress.value, [0, 1], [panelHeight, 0])) + drag.value,
  );
  const panelStyle = useAnimatedStyle(() => ({
    opacity: reduceMotion ? progress.value : 1,
    transform: [{ translateY: panelShift.value }],
  }));
  const flightStyle = useAnimatedStyle(() => {
    const pose = flightPose(from, to, progress.value);
    return {
      opacity: from ? 1 : progress.value,
      transform: [
        { translateX: pose.translateX },
        { translateY: pose.translateY + drag.value * 0.3 },
        { scale: pose.scale * settle.value },
      ],
    };
  });

  // Picking a tab on the dial puts the page away first.
  useEffect(() => {
    useLogPage.getState().setLeave(proceed => {
      if (!useLogPage.getState().minimized) leavePage();
      proceed();
    });
    useLogPage.getState().setHolds(holds);
    return () => {
      useLogPage.getState().setLeave(null);
      useLogPage.getState().setHolds(null);
    };
  });

  // The page's own gems on the dial, over the screen's, while it is open.
  const timer = useLog(state => state.timer);
  const timerHere = timer?.bookId === request.bookId ? timer : null;
  const now = useNow(timerHere?.runningSince != null);
  // Leaving the page pauses the timer, and coming back resumes it. The phone locking is not
  // leaving: the page still shows underneath, so the timer runs on (1.1).
  const hasTimer = timerHere != null;
  useEffect(() => {
    if (minimized || editingSession || !hasTimer) return;
    useLog.getState().shown();
    return () => useLog.getState().hidden();
  }, [minimized, editingSession, hasTimer]);

  const hub = editingSession
    ? null
    : !timerHere
    ? 'start'
    : timerHere.runningSince != null
    ? 'pause'
    : 'resume';
  function pressHub() {
    const t = useLog.getState();
    const other = t.timer && t.timer.bookId !== request.bookId ? t.timer : null;
    if (other) {
      // One timer at a time: starting here would drop the other book's time unlogged.
      const title =
        useLibrary.getState().books.find(b => b.id === other.bookId)?.title ??
        'another book';
      const minutes = Math.floor(timerElapsedMs(other, Date.now()) / 60_000);
      Alert.alert(
        `Stop the timer for ${title}?`,
        `Its ${minutes} ${
          minutes === 1 ? "minute isn't" : "minutes aren't"
        } saved yet. To keep ${
          minutes === 1 ? 'it' : 'them'
        }, tap Stop it and log that book.`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Stop it and start this',
            style: 'destructive',
            onPress: () => useLog.getState().startTimer(request.bookId),
          },
        ],
      );
      return;
    }
    if (!timerHere) t.startTimer(request.bookId);
    else if (timerHere.runningSince != null) t.pauseTimer();
    else t.resumeTimer();
  }

  // While it holds something, what it holds is kept, so it survives the app being closed.
  const draftSaved = useRef(false);
  const onDraft = useCallback(
    (draft: LogFormDraft) => {
      if (request.as.mode === 'edit') return;
      if (!holdsRef.current()) {
        // Nothing left to keep, such as once a quote is added: the last draft would bring it back.
        if (!draftSaved.current) return;
        draftSaved.current = false;
        useLogDraft
          .getState()
          .clear()
          .catch(error => console.warn('[logDraft]', error));
        return;
      }
      draftSaved.current = true;
      useLogDraft.getState().save({
        v: 1,
        bookId: request.bookId,
        ...draft,
        ...(finished ? { finished } : {}),
      });
    },
    [request.as.mode, request.bookId, finished],
  );

  const flying = !landed;

  if (!book) return null;
  const binding = book.binding ?? bindingForTitle(book.title);
  const editing = request.as.mode === 'edit' ? request.as.session : null;
  // The one being edited is in the fields, so it is left out of the earlier ones.
  const earlier = allSessions.filter(
    s => s.bookId === book.id && s.id !== editing?.id,
  );
  const past = {
    quotes: savedQuotes(earlier, ownQuotes),
    notes: savedThoughts(earlier),
  };

  // Logging a book you aren't reading puts it on Reading now (1.1). One on Finished only does if
  // you said you are reading it again.
  const movesOnSave =
    !editing &&
    book.status !== 'reading' &&
    (!onFinished || finished === 'reread');

  const initial = editing
    ? {
        startPage: editing.startPage,
        endPage: editing.endPage,
        minutes: editing.minutes,
        notes: editing.notes,
      }
    : request.draft
    ? {
        startPage: request.draft.startPage,
        endPage: request.draft.endPage,
        minutes: request.draft.minutes,
        notes: {
          chapter: null,
          feeling: null,
          note: request.draft.thought || null,
          quote: request.draft.quote || null,
          quotePage:
            request.draft.quotePage === ''
              ? null
              : Number(request.draft.quotePage),
        },
        tab: request.draft.tab,
      }
    : {
        startPage: page,
        minutes: request.as.mode === 'timer' ? request.as.minutes : undefined,
      };

  async function save(input: SessionInput, fromTimer: boolean) {
    if (!book) return;
    if (editing) {
      // An edit never pays timed Bloom.
      const { notes, startPage, endPage, minutes } = input;
      await edit(book.id, { ...editing, startPage, endPage, minutes }, notes);
      haptics.logged();
      animateClose();
      return;
    }
    if (movesOnSave) {
      // Checked first, so a session that can't be saved never moves the book. The move comes
      // before the session: a re-read goes back to page 0, and only sessions after that count.
      const pages =
        useLibrary.getState().books.find(b => b.id === book.id)?.totalPages ??
        book.totalPages;
      const checked = validateSession(input, pages);
      if (!checked.ok) throw new SessionInvalidError(checked.errors);
      const moved = await useLibrary.getState().move(book.id, 'reading');
      if (!moved.ok) throw new Error('The book needs its page count first');
    }
    const saved = await log(book.id, {
      ...input,
      source: fromTimer ? 'timer' : 'manual',
    });
    // A save that earned this book a reading token opens it on its locked card, after the card.
    const unlock = shouldOpenUnlock(book.id);
    haptics.logged();
    animateClose();
    useHowWasIt
      .getState()
      .ask({ bookId: book.id, session: saved, notes: input.notes, unlock });
  }

  /**
   * The page scanner over this page: its number turns the disc, and the timer goes on. `typed` is
   * what Type it in opens instead.
   */
  function scanPage(typed: 'quote' | 'word', at: number) {
    if (!book) return;
    scan({
      bookId: book.id,
      what: 'page',
      page: at,
      overLog: true,
      onNumber: found => setScanned({ page: found, at: Date.now() }),
      onType: () =>
        typed === 'quote'
          ? setOpenNote({ field: 'quote', at: Date.now() })
          : setLookingUp(true),
    });
  }

  /** Keeps the word with the book, on the page on the wheel, then looks it up. */
  async function lookUpWord(raw: string) {
    if (!book) return;
    const word = raw.trim();
    if (word === '') return;
    setLookingUp(false);
    setOpenTab({ tab: 'words', at: Date.now() });
    const at = wheelPage.current;
    const problem = await keepWord(
      book.id,
      word,
      at > 0 && at <= book.totalPages ? at : null,
      book.totalPages,
    );
    if (!problem) haptics.tick();
    await lookUp(word).catch(() => {});
  }

  async function setTotalPages(totalPages: number): Promise<string | null> {
    if (!book) return null;
    const result = await useLibrary.getState().editBook(book.id, {
      title: book.title,
      author: book.author,
      totalPages,
      binding: book.binding,
    });
    if (result.ok) return null;
    return result.errors.includes('PAGES_BELOW_REACHED')
      ? `The book can't be shorter than page ${furthestLogged(
          book,
          sessions,
        )}, the furthest you've read.`
      : 'Total pages needs a whole number, 1 or more.';
  }

  const art = (
    <View style={[large, { transform: [{ scale: to.width / large.width }] }]}>
      <MyCover
        bookId={book.id}
        binding={binding}
        size="large"
        title={book.title}
        image={cover}
      />
    </View>
  );

  return (
    <EdgeBack
      onBack={leavePage}
      disabled={minimized}
      after="return"
      style={StyleSheet.absoluteFill}
      pointerEvents={minimized ? 'none' : 'box-none'}
      accessibilityElementsHidden={minimized}
      importantForAccessibility={minimized ? 'no-hide-descendants' : 'auto'}
      testID="log-page"
      onAccessibilityEscape={leavePage}
    >
      <Animated.View
        style={[
          styles.panel,
          { paddingTop: insets.top, paddingBottom: insets.bottom },
          panelStyle,
        ]}
      >
        <LogForm
          title={editing ? 'Edit session' : 'Log reading'}
          bookTitle={book.title}
          author={book.author}
          cover={
            <HeldCover
              bookId={book.id}
              style={[
                styles.cover,
                { width: to.width, height: to.height },
                flying && styles.away,
              ]}
              label={
                book.author ? `${book.title}, by ${book.author}` : book.title
              }
            >
              {art}
            </HeldCover>
          }
          onScrolled={y => {
            scrolled.current = y;
          }}
          barCover={
            <MyCover
              bookId={book.id}
              binding={binding}
              size="pick"
              title={book.title}
              image={cover}
            />
          }
          editing={editing !== null}
          currentPage={editing || onFinished ? undefined : page}
          note={
            movesOnSave ? 'Saving moves this book to Reading now.' : undefined
          }
          hub={hub}
          onHub={pressHub}
          dropTimer={() => discardTimer(book.id)}
          onLookUp={() => setLookingUp(true)}
          onScan={editing ? undefined : at => scanPage('quote', at)}
          scanning={scanning}
          scanned={scanned}
          openNote={openNote}
          onDraft={onDraft}
          onAddQuote={
            editing
              ? undefined
              : async (quote, pages) => {
                  const problem = await useQuotes
                    .getState()
                    .add(book.id, quote, pages);
                  if (problem) return quoteErrorText(problem, pages);
                  haptics.tick();
                  return null;
                }
          }
          discIn={!minimized}
          panelShift={panelShift}
          notice={
            editing ? undefined : (
              <OtherTimerLine
                bookId={book.id}
                onStopOther={(id, minutes) =>
                  openLogFor(id, { as: { mode: 'timer', minutes } })
                }
              />
            )
          }
          topGesture={pan}
          totalPages={book.totalPages}
          initial={initial}
          edition={editionLine(
            details?.edition?.publisher ?? details?.publisher,
            details?.edition?.year ?? details?.published,
            book.isbn,
          )}
          pace={paceLine(sessions, page, book.totalPages, Date.now())}
          clock={
            !editing && timerHere
              ? {
                  elapsedMs: timerElapsedMs(timerHere, now),
                  running: timerHere.runningSince != null,
                }
              : null
          }
          timerMinutes={timerMinutes}
          takeTimerMinutes={() =>
            useLog.getState().timer?.bookId === book.id
              ? stopTimer()
              : undefined
          }
          words={
            <WordsSection
              bookId={book.id}
              totalPages={book.totalPages}
              page={page > 0 ? page : null}
              canAdd={false}
              onScan={
                editing ? undefined : () => scanPage('word', wheelPage.current)
              }
            />
          }
          past={past}
          openTab={openTab}
          onPageChange={onPageChange}
          onTotalPages={setTotalPages}
          onSave={save}
          onDelete={
            editing
              ? async () => {
                  await remove(book.id, editing.id);
                  animateClose();
                }
              : undefined
          }
          onBack={leavePage}
          onDiscard={requestDiscard}
          holding={!editing && (hasTimer || request.draft !== undefined)}
          dirtyRef={dirtyRef}
        />
        {lookingUp && (
          <KeyboardStickyView
            style={styles.lookUpDock}
            offset={{ closed: -insets.bottom, opened: 0 }}
          >
            <LookUpBar
              onSubmit={word => {
                lookUpWord(word).catch(() => {});
              }}
              onCancel={() => setLookingUp(false)}
              placeholderColor={colors.faded}
            />
          </KeyboardStickyView>
        )}
      </Animated.View>
      {flying && !minimized && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.cover,
            styles.flight,
            { left: to.x, top: to.y, width: to.width, height: to.height },
            flightStyle,
          ]}
        >
          {art}
        </Animated.View>
      )}
      {/* Done, and the field before or after: the number pad has no key to leave it. */}
      {!lookingUp && !minimized && !scanning && <KeyboardToolbar />}
      {sheet}
      {scanSheet}
    </EdgeBack>
  );
}

/** The one field the page types in: a word to look up, sliding up over the keyboard. */
function LookUpBar({
  onSubmit,
  onCancel,
  placeholderColor,
}: {
  onSubmit: (word: string) => void;
  onCancel: () => void;
  placeholderColor: string;
}) {
  const styles = useStyles();
  const reduceMotion = useReducedMotion();
  const [word, setWord] = useState('');
  return (
    <Animated.View
      // No entering motion: the keyboard carries the bar up, so nothing bounces.
      exiting={reduceMotion ? undefined : FadeOut.duration(150)}
      style={styles.lookUp}
    >
      <TextInput
        testID="look-up-word"
        accessibilityLabel="Word to look up"
        value={word}
        onChangeText={setWord}
        placeholder="Look up a word"
        placeholderTextColor={placeholderColor}
        autoFocus
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        onSubmitEditing={() => onSubmit(word)}
        onBlur={() => {
          if (word.trim() === '') onCancel();
        }}
        style={styles.lookUpInput}
      />
      <Pressable
        accessibilityRole="button"
        hitSlop={8}
        style={styles.lookUpButton}
        disabled={word.trim() === ''}
        onPress={() => onSubmit(word)}
      >
        <Text style={[styles.lookUpText, word.trim() === '' && styles.dim]}>
          Look up
        </Text>
      </Pressable>
    </Animated.View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  cover: { alignItems: 'center', justifyContent: 'center' },
  flight: { position: 'absolute' },
  away: { opacity: 0 },
  lookUpDock: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  panel: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.paper,
    paddingHorizontal: spacing.md,
  },
  lookUp: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    marginBottom: spacing.sm,
    borderRadius: radius.lg,
    backgroundColor: colors.leaf,
  },
  lookUpInput: {
    ...type.body,
    flex: 1,
    color: colors.ink,
    minHeight: sizes.minTap,
    padding: 0,
  },
  lookUpButton: { minHeight: sizes.minTap, justifyContent: 'center' },
  lookUpText: { ...type.headline, color: colors.buckram },
  dim: { opacity: 0.4 },
}));
