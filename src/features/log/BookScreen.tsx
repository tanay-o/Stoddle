// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The book view: one library book on its own. It opens over Log by growing the cover you tapped
 * out of its place on the shelf into a large cover, while the page fades in behind it, and goes
 * back the same way. The large cover tilts under a finger; a tap shows it on its own, full size
 * (`CoverDisplay`). Under it: the title, a closed Book details row, the book's story and stats, and the Words,
 * Quotes, Notes and Cover tabs, with nothing below them. The book's gems (+, Edit, Move) rest round the nav dial. A book without its details or editions list
 * fetches both the first time it opens this launch, as the Internet setting allows.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { ComponentRef } from 'react';
import {
  Alert,
  Dimensions,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { bookLookup } from '../../data/bookLookup';
import { inQuotes } from '../../domain/quotes';
import { bindingForTitle } from '../../domain/bindings';
import { BOOK, asTurned } from '../../domain/book3d';
import {
  CONTENT_AFTER_MS,
  FLIGHT_MS,
  backTarget,
  flightPose,
  relativeTo,
} from '../../domain/coverFlight';
import type { Rect } from '../../domain/coverFlight';
import { detailsStatus } from '../../domain/detailsState';
import {
  lendersCopy,
  missingSides,
  showsCopyButton,
  wearsCopy,
} from '../../domain/bookCopy';
import { pickPage } from '../../domain/pickPage';
import { lastRead } from '../../domain/lastRead';
import { bookStats } from '../../domain/library';
import { carouselItems } from '../../domain/unlocks';
import type { CarouselItem } from '../../domain/unlocks';
import { localDate } from '../../domain/week';
import { useBookQuotes } from '../../stores/quotes';
import { shareWithCircle } from '../../stores/circle';
import { useCircles } from '../../stores/circles';
import { useBloom } from '../../stores/bloom';
import {
  useBookCopies,
  useBookCopy,
  wearCover as putCoverOn,
} from '../../stores/bookCopies';
import { useBookTabs, usePick } from '../../stores/bookTabs';
import { usePrintedSize } from '../../stores/printedSizes';
import { useProfiles } from '../../stores/profiles';
import { useBorrowedCopy } from '../../stores/borrowed';
import { useEditionCovers } from '../../stores/editionCovers';
import { useUnlocks } from '../../stores/unlocks';
import { linksOf, sessionsOf, useLibrary } from '../../stores/library';
import { deviceTimeZone } from '../../stores/stats';
import { EdgeBack } from '../../ui/EdgeSwipe';
import { ActionSheet } from '../../ui/ActionSheet';
import { stackedButtons } from '../../ui/alerts';
import { BackBar } from '../../ui/BackButton';
import { Book3D } from '../../ui/Book3D';
import { Button } from '../../ui/Button';
import { BookCover } from '../../ui/BookCover';
import { coverBox } from '../../ui/coverBox';
import { BookFlyer } from '../../ui/BookFlyer';
import { formatDate } from '../../ui/format';
import { haptics } from '../../ui/haptics';
import { CoverTabs } from '../../ui/CoverTabs';
import type { BookParts } from '../../ui/bookMesh';
import { keptParts } from '../../ui/bookPartsKept';
import { OwnedBadge } from '../../ui/OwnedBadge';
import {
  CameraIcon,
  GlobeIcon,
  LendIcon,
  MoveIcon,
  PencilIcon,
  PersonAddIcon,
  PhotoIcon,
  PlusIcon,
} from '../../ui/icons';
import { PAGE_GEMS_SPACE } from '../NavDial';
import { useDialInset } from '../../ui/dialInset';
import { MIST_THROTTLE, useMistScrollAt } from '../../ui/mistScroll';
import { useDialPageGems, useDialScroll } from '../dialPageGems';
import { usePageScanner } from '../scan/usePageScanner';
import { useWalkthroughVisit } from '../walkthrough/useWalkthroughVisit';
import { isOpen } from '../../domain/loans';
import { useLoans } from '../../stores/loans';
import { BookLoans } from '../loans/LoanViews';
import type { PageGem } from '../dialPageGems';
import { bindings } from '../../ui/theme';
import { coverColoursLater, knownCoverColours } from '../../data/coverColours';
import { MEASURE_GIVE_UP_MS, measureInWindow } from '../../ui/measure';
import { openLogFor } from './openLog';
import { useLogPage } from '../../stores/logPage';
import { QuotesSection } from './QuotesSection';
import { WordsSection } from './WordsSection';
import { BookDetails } from './BookDetails';
import { BookTabs } from './BookTabs';
import type { FinishedAnswer } from '../../domain/logDraft';
import { savedQuotes, savedThoughts } from '../../domain/sessionNotes';
import { duration, ease, motionTiming } from '../../ui/motion';
import { meshErrorText } from '../meshErrorText';
import { makeStyles, sizes, spacing } from '../../ui/theme';
import { Marquee } from '../../ui/Marquee';
import { CoverGlow } from '../../ui/CoverGlow';
import { circlesOfBook, openCircleFrom } from './bookCircles';
import {
  BOOK_VIEW_CONSENT,
  confirmLookup,
  useLookupConsent,
} from '../lookupConsent';
import { BookTiles, PageLine } from './BookTiles';
import { CopyButton } from './CopyButton';
import { MissingPhotos } from './MissingPhotos';
import { CoverDisplay } from './CoverDisplay';
import { useAppearance } from '../../stores/appearance';
import { bindingReason, bindingReasonText } from '../../domain/coverStatus';
import { photoErrorCode } from '../photoPicker';
import { photographCover } from '../scan/openBookPhoto';
import type { PhotoSource } from '../scan/openBookPhoto';
import { DETAILS_DONE_MS, DETAILS_ICONS, DETAILS_LABELS } from './DetailsGem';
import { CoverTiles } from './CoverTiles';
import { EditionCarousel } from './EditionCarousel';
import { SessionHistory } from './SessionHistory';
import { BookStoryCard } from './BookStory';
import { BookStatsGrid } from './StatGrids';
import { nested } from '../navigationRef';
import type { LogParams } from './LogNavigator';
import { lookOf, useBackWords } from './preparedBook';
import { useSharpFront } from './useSharpFront';
import { measureShelfSlot } from './shelfSlots';
import { TiltCover } from './TiltCover';
import { ShareWithCircleSheet } from './ShareWithCircleSheet';
import type { ShareChoice, ShareTarget } from './ShareWithCircleSheet';
import { useBookCovers } from './useBookCovers';
import { useBookActions } from './useBookActions';
import { useDialAway } from './useDialAway';
import { useInsideCopy } from './useInsideCopy';
import { imageTop } from '../menuTop';

type Props = NativeStackScreenProps<LogParams, 'Book'>;

const FADE_MS = duration.standard;
/** A drawing of the 3D book needs a frame or two before it shows. */
const FLYER_DRAWN_MS = 48;

/** Books whose details and editions this launch has already tried to fetch. */
const triedLookup = new Set<string>();

/** Tests start with nothing tried. */
export function resetBookViewLookups(): void {
  triedLookup.clear();
}

export function BookScreen({ route, navigation }: Props) {
  const { id } = route.params;
  const fromWindow = route.params.from ?? null;
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  // The page runs under the floating dial and its gems: the tiles end above them.
  const dialPad = useDialInset();
  const rootRef = useRef<ComponentRef<typeof View>>(null);
  const coverRef = useRef<ComponentRef<typeof View>>(null);
  /** The flight, both in screen coordinates: from the shelf cover to the large cover's place. */
  const [flight, setFlight] = useState<{
    from: Rect | null;
    to: Rect;
    /** The 3D book, when it is what flies, and how far it is turned in its place. */
    book?: { parts: BookParts; turn: number };
  } | null>(null);
  const [landed, setLanded] = useState(false);
  /**
   * The flyer goes a frame after the cover under it shows, so there is never a frame with
   * neither drawn.
   */
  const [flyerGone, setFlyerGone] = useState(false);
  useEffect(() => {
    if (!landed) {
      setFlyerGone(false);
      return;
    }
    const frame = requestAnimationFrame(() => setFlyerGone(true));
    return () => cancelAnimationFrame(frame);
  }, [landed]);
  /** How far the 3D book is turned. */
  const bookTurn = useSharedValue(0);
  const tabs = useBookTabs(id);
  const measured = useRef(false);
  const leavingRef = useRef(false);
  const progress = useSharedValue(0);
  const page = useSharedValue(0);
  const content = useSharedValue(0);
  const book = useLibrary(state => state.books.find(b => b.id === id));
  const cover = useLibrary(state => state.covers[id]);
  // Why it still shows its binding (2026-12-16): said under the title.
  const bindingWhy = useLibrary(state => {
    const shown = state.books.find(b => b.id === id);
    if (!shown || state.covers[id]) return null;
    return bindingReason(shown, state.coverOutcomes);
  });
  const details = useLibrary(state => state.details[id]);
  const sessions = useLibrary(state => state.sessions);
  const reads = useLibrary(state => state.reads);
  const links = useLibrary(state => state.links);
  const circles = useCircles(state => state.circles);
  const hasEditions = useUnlocks(state => !!state.editions[id]);
  const editions = useUnlocks(state => state.editions[id]);
  const unlocksLoaded = useUnlocks(state => state.loaded);
  const allUnlocks = useUnlocks(state => state.unlocks);
  const balance = useBloom(state => state.balance);
  /** This book's next cover downloading now, from a tap on the plus. */
  const finding = useEditionCovers(state => state.finding[id] ?? null);
  // A cover put on is no longer offered to open (2026-12-16): what's ready is read again.
  const wornBefore = useRef(cover);
  useEffect(() => {
    if (wornBefore.current === cover) return;
    wornBefore.current = cover;
    useUnlocks
      .getState()
      .refresh()
      .catch(error => console.warn('[editions]', error));
  }, [cover]);
  const lookupsNever = useAppearance(state => state.internet === 'never');
  /** The plus shows while one of the book's editions is still to be opened. */
  const { covers, canOpen } = useBookCovers(id);
  /** The cover in the middle by its key; null while it is the one the book wears. */
  const [centreKey, setCentreKey] = useState<string | null>(null);
  const ownCopy = useBookCopy(id);
  /** The lender's copy, while the book is borrowed (1.2): its 3D book, and its only cover. */
  const theirs = useBorrowedCopy(id);
  /** A Stoddle pick (1.2): a 3D book in the cover it wears, with one page. It is no one's copy. */
  const pick = usePick(id);
  const pickCopy = useMemo(
    () => (pick && cover ? lendersCopy(id, cover, null) : null),
    [pick, cover, id],
  );
  const printed = usePrintedSize(id);
  /** The large cover the book wears: where the flight lands, and how tall its place is. */
  const large = useMemo(
    () => coverBox('large', cover, printed),
    [cover, printed],
  );
  const words = useBackWords(id);
  const pickName = useProfiles(state => state.active()?.name ?? '');
  const copy = theirs?.copy ?? (book?.stoddle ? pickCopy : ownCopy);
  const inHand = book?.owned || theirs !== null || pick !== null;
  const copyFront = copy?.front ?? null;
  const sharpFront = useSharpFront(id, copy, landed) ?? undefined;
  /** Every cover the book has, the one it wears last. */
  const items = useMemo(
    () => carouselItems(cover ?? null, covers, inHand ? copyFront : null),
    [cover, covers, inHand, copyFront],
  );
  /** Its parts, when the book shows its own copy and they are painted: it then flies in 3D. */
  const flies3D = useRef<() => BookParts | null>(() => null);
  const { copyOpen, onPages, inside } = useInsideCopy(
    id,
    copy,
    rootRef,
    coverRef,
    theirs
      ? { title: `Inside ${theirs.label}`, pages: theirs.pages }
      : pick
      ? { title: 'Inside this pick', pages: [pickPage(pick)], fixed: true }
      : undefined,
  );
  const consent = useLookupConsent();
  const window = useWindowDimensions();
  /** The cover shown on its own, full size, and where it grows from; null while it isn't. */
  const [display, setDisplay] = useState<{
    image?: string;
    from: Rect | null;
  } | null>(null);
  const [leaving, setLeaving] = useState(false);
  /** What the No Cover Found sheet's choice opens, once the sheet has gone. */
  const afterFix = useRef<(() => void) | null>(null);
  const { scan, sheet: scanSheet } = usePageScanner();
  const actions = useBookActions({
    onEdit: target => navigation.navigate('EditBook', { id: target.id }),
    onLog: target => openLogFor(target.id),
  });

  const fetching = useLibrary(state => !!state.detailsFetching[id]);
  const failed = useLibrary(state => !!state.detailsFailed[id]);
  const [online, setOnline] = useState(true);
  /** The tick that shows a moment after the details came in. */
  const [justDone, setJustDone] = useState(false);
  const detailsState = detailsStatus({
    hasDetails: !!details,
    hasEditions,
    inFlight: fetching,
    online,
    consent: consent.choice,
    failed,
    hasCover: !!cover,
    editionCovers: editions?.length ?? 0,
    findingCovers: !!finding,
  });
  /** The Share with circle sheet (0.11.0). */
  const [sharing, setSharing] = useState(false);
  const ownQuotes = useBookQuotes(id);
  const circleList = useCircles(state => state.circles);
  /** The circles this book is read in, with its id in each. */
  const shareTargets: ShareTarget[] = linksOf(links, id).flatMap(link => {
    const c = circleList.find(x => x.id === link.circleId);
    return c
      ? [{ circleId: c.id, name: c.name, circleBookId: link.circleBookId }]
      : [];
  });
  /** What can be shared: the worn cover's Open Library id, then quotes and thoughts. */
  const shareChoices: ShareChoice[] = (() => {
    const worn = allUnlocks.find(
      u => u.bookId === id && u.coverId !== null && u.image === cover,
    );
    const out: ShareChoice[] = worn?.coverId
      ? [
          {
            key: 'cover',
            label: 'The cover you wear',
            item: { kind: 'cover', coverId: worn.coverId },
          },
        ]
      : [];
    for (const q of ownQuotes)
      out.push({
        key: `quote.${q.id}`,
        label: `${inQuotes(q.text)}${q.page ? `, p. ${q.page}` : ''}`,
        item: {
          kind: 'quote',
          text: q.text,
          ...(q.page ? { page: q.page } : {}),
        },
      });
    for (const session of sessions) {
      if (session.bookId !== id) continue;
      const { quote, quotePage, note } = session.notes;
      if (quote)
        out.push({
          key: `quote.${session.id}`,
          label: `${inQuotes(quote)}${quotePage ? `, p. ${quotePage}` : ''}`,
          item: {
            kind: 'quote',
            text: quote,
            ...(quotePage ? { page: quotePage } : {}),
          },
        });
      if (note)
        out.push({
          key: `thought.${session.id}`,
          label: note,
          item: { kind: 'thought', text: note },
        });
    }
    return out;
  })();

  /** The choices for a book with no cover found anywhere (0.11.0). */
  const [fixingCover, setFixingCover] = useState(false);

  /** A photo of the book's own cover, or one from the library, worn as its cover. */
  async function addCover(source: PhotoSource): Promise<void> {
    try {
      const image = await photographCover(source, book?.totalPages ?? 0);
      if (!image) return;
      await wearCover(image);
      // A cover you photographed is your own copy's (0.11.0).
      if (source === 'camera' && !book?.stoddle) {
        await useLibrary.getState().setOwned(id, true);
        await useBookCopies.getState().setSide(id, 'front', image);
      }
    } catch (e) {
      actions.setError(
        photoErrorCode(e) === 'library'
          ? 'To choose a cover, allow photos in Settings.'
          : "That photo didn't work. Try again.",
      );
    }
  }

  /** Looks the book up, as the Internet setting allows: asking first when it says Ask. */
  async function lookUp(): Promise<void> {
    const isOnline = await bookLookup()
      .online()
      .catch(() => false);
    setOnline(isOnline);
    if (!isOnline || consent.choice === 'never') return;
    if (!(await confirmLookup(consent, BOOK_VIEW_CONSENT))) return;
    if (
      await useLibrary
        .getState()
        .fetchDetails(id)
        .catch(() => false)
    ) {
      setJustDone(true);
      setTimeout(() => setJustDone(false), DETAILS_DONE_MS);
    }
  }

  // A book from before its lookup fetched them gets its details and editions once, when it first
  // opens this launch, as the Internet setting allows. The details gem shows how it goes.
  useEffect(() => {
    if (!book || triedLookup.has(id)) return;
    // One looked up before its own edition was asked for (2026-12-30) is asked once more, but only
    // where that needs no question.
    const noEdition =
      consent.choice === 'always' && !!book.isbn && !details?.edition;
    if (details && hasEditions && !noEdition) return;
    if (consent.choice === 'never') return;
    triedLookup.add(id);
    lookUp().catch(error => console.warn('[lookup]', error));
    // Once per book a launch; `consent` changes identity each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, !!book, !!details, hasEditions]);

  // Removed from the library: nothing left to show.
  useEffect(() => {
    if (!book && navigation.canGoBack()) navigation.goBack();
  }, [book, navigation]);

  /** Where the large cover and the shelf cover are, relative to this screen. */
  async function measureFlight(): Promise<{
    from: Rect | null;
    to: Rect;
  } | null> {
    const [root, to] = await Promise.all([
      measureInWindow(rootRef.current),
      measureInWindow(coverRef.current),
    ]);
    if (!root || !to) return null;
    return {
      from: fromWindow ? relativeTo(fromWindow, root) : null,
      to: relativeTo(to, root),
    };
  }

  /**
   * The way back: to wherever the book sits on its shelf now, measured again, since the shelf may
   * have moved; with no shelf place on screen, `from` is null and the cover fades where it is.
   */
  async function measureBack(): Promise<{
    from: Rect | null;
    to: Rect;
  } | null> {
    const [root, to, slot] = await Promise.all([
      measureInWindow(rootRef.current),
      measureInWindow(coverRef.current),
      fromWindow ? measureShelfSlot(id) : Promise.resolve(null),
    ]);
    if (!root || !to) return null;
    const target = backTarget(slot, Dimensions.get('window'));
    return {
      from: target.kind === 'fly' ? relativeTo(target.rect, root) : null,
      to: relativeTo(to, root),
    };
  }

  /** The way in, once the large cover has its place. */
  async function arrive() {
    if (measured.current) return;
    measured.current = true;
    const found = reduceMotion ? null : await measureFlight();
    const show = () => {
      const fade = { duration: reduceMotion ? duration.quick : FADE_MS };
      page.value = withTiming(1, fade);
      content.value = withDelay(
        found ? CONTENT_AFTER_MS : 0,
        withTiming(1, fade),
      );
    };
    const parts = flies3D.current();
    // One that is ready is turned already when it shows: it turns on its way here.
    if (parts && (found?.from || reduceMotion)) bookTurn.value = BOOK.rest;
    if (!found) {
      show();
      setLanded(true);
      return;
    }
    progress.value = 0;
    setFlight(
      parts && found.from
        ? { ...found, book: { parts, turn: BOOK.rest } }
        : found,
    );
    const in3D = Boolean(parts && found.from);
    const go = () => {
      show();
      progress.value = withTiming(
        1,
        { duration: FLIGHT_MS, easing: ease.out },
        done => {
          if (!done) return;
          scheduleOnRN(setLanded, true);
          // Only the 3D book is felt landing; a flat cover just settles.
          if (in3D) scheduleOnRN(haptics.landed);
        },
      );
    };
    // The 3D book lies over its cover on Shelf before it leaves, so the page is never without it.
    if (parts && found.from) setTimeout(go, FLYER_DRAWN_MS);
    else go();
  }

  // The cover's layout starts the way in; this starts it anyway if no layout ever comes.
  useEffect(() => {
    const fallback = setTimeout(() => arrive(), MEASURE_GIVE_UP_MS);
    return () => clearTimeout(fallback);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The way out, whichever way you leave (back, a swipe, Log reading): the cover flies back to
  // its shelf as the page fades, then the screen goes.
  useEffect(
    () =>
      navigation.addListener('beforeRemove', event => {
        if (leavingRef.current || !coverRef.current) return;
        event.preventDefault();
        leavingRef.current = true;
        setLeaving(true);
        const go = () => navigation.dispatch(event.data.action);
        const fade = { duration: reduceMotion ? duration.quick : FADE_MS };
        content.value = withTiming(0, { duration: duration.quick });
        page.value = withDelay(reduceMotion ? 0 : 120, withTiming(0, fade));
        (reduceMotion ? Promise.resolve(null) : measureBack()).then(found => {
          if (!found) {
            setTimeout(go, fade.duration + 120);
            return;
          }
          const parts = found.from ? flies3D.current() : null;
          const in3D = parts !== null;
          const back = () => {
            setLanded(false);
            progress.value = withTiming(
              0,
              motionTiming('emphasized', 'inOut', false),
              done => {
                if (done && in3D) scheduleOnRN(haptics.landed);
                scheduleOnRN(go);
              },
            );
          };
          progress.value = 1;
          if (!parts) {
            setFlight(found);
            back();
            return;
          }
          cancelAnimation(bookTurn);
          setFlight({
            ...found,
            book: { parts, turn: asTurned(bookTurn.value) },
          });
          setFlyerGone(false);
          // It is drawn over the one in its place before that one goes.
          setTimeout(back, FLYER_DRAWN_MS);
        });
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [navigation, reduceMotion],
  );

  const pageStyle = useAnimatedStyle(() => ({ opacity: page.value }));
  const contentStyle = useAnimatedStyle(() => ({ opacity: content.value }));
  const flyerStyle = useAnimatedStyle(() => {
    if (!flight) return { opacity: 0 };
    const pose = flightPose(flight.from, flight.to, progress.value);
    return {
      opacity: flight.from ? 1 : progress.value,
      transform: [
        { translateX: pose.translateX },
        { translateY: pose.translateY },
        { scale: pose.scale },
      ],
    };
  });

  const timeZone = deviceTimeZone();
  const stats = useMemo(
    () =>
      book
        ? bookStats(
            book.totalPages,
            sessionsOf(sessions, book.id),
            Date.now(),
            timeZone,
            book,
          )
        : null,
    [book, sessions, timeZone],
  );

  /** This book's sessions with their notes, which `sessionsOf` leaves out. */
  const ownSessions = useMemo(
    () => sessions.filter(session => session.bookId === id),
    [sessions, id],
  );
  const ownReads = useMemo(
    () => reads.filter(read => read.bookId === id),
    [reads, id],
  );

  // The book's gems rest round the dial: + to log, Edit and Move. Their rims take
  // the main colours of the cover in the middle; cloth gives its binding. They go as it closes.
  const bookBinding = book ? book.binding ?? bindingForTitle(book.title) : null;
  const rimItem = items.find(i => i.key === centreKey);
  const rimImage = rimItem?.kind === 'cover' ? rimItem.image : cover;
  // Decoding the cover in JS stalls the screen, so it waits until the cover has landed; until then
  // (and for a cover not read yet) the rims take the binding.
  const [, setColoursRead] = useState(0);
  useEffect(() => {
    if (!landed || !rimImage || knownCoverColours(rimImage) !== null) return;
    let live = true;
    coverColoursLater(rimImage).then(() => {
      if (live) setColoursRead(n => n + 1);
    });
    return () => {
      live = false;
    };
  }, [landed, rimImage]);
  const fromImage = knownCoverColours(rimImage) ?? [];
  const rims =
    fromImage.length > 0
      ? fromImage
      : bookBinding
      ? [bindings[bookBinding].light, bindings[bookBinding].dark]
      : [];
  const loan = useLoans(state => (book ? state.byBook(book.id) : null));
  const openLoan = loan !== null && isOpen(loan);
  /** Opens Log reading in place: the cover zooms out of the large cover. */
  function openLog(finished?: FinishedAnswer) {
    if (!book) return;
    measureInWindow(coverRef.current).then(from =>
      openLogFor(book.id, {
        from,
        ...(finished ? { as: { mode: 'new', finished } } : {}),
      }),
    );
  }
  /** Log reading works on every pile (1.1); a finished book asks first if this is a re-read. */
  function logReading() {
    if (!book) return;
    const { open, holds } = useLogPage.getState();
    // A log already waiting for it was asked about when it was opened.
    const waiting = open?.bookId === book.id && holds?.();
    if (book.status !== 'finished' || waiting) {
      openLog();
      return;
    }
    Alert.alert(
      'Reading it again?',
      `“${book.title}” is on Finished. It moves to Reading now, and your earlier dates and rating stay.`,
      stackedButtons(
        { text: 'Read it again', onPress: () => openLog('reread') },
        { text: 'Leave it on Finished', onPress: () => openLog('keep') },
        { text: 'Cancel', style: 'cancel' },
      ),
    );
  }
  /** The Edit menu: the pencil's, and what holding the book opens (1.2). */
  const openEdit = () => {
    if (!book) return;
    actions.openMenu(
      book,
      // A Stoddle pick is never shared (1.2).
      shareTargets.length > 0 && !book.stoddle
        ? [
            {
              title: 'Share with a circle…',
              Icon: PersonAddIcon,
              onPress: () => setSharing(true),
            },
          ]
        : [],
    );
  };
  // The full-size cover stands alone: the gems go while it shows.
  const gems: PageGem[] =
    !book || leaving || display || copyOpen
      ? []
      : [
          {
            key: 'log',
            label: 'Log reading',
            Icon: PlusIcon,
            onPress: logReading,
          },
          {
            key: 'edit',
            label: `Edit ${book.title}`,
            Icon: PencilIcon,
            onPress: openEdit,
          },
          {
            key: 'move',
            label: `Move ${book.title} to…`,
            Icon: MoveIcon,
            onPress: () => actions.openMove(book),
          },
          // Lend (2026-12-02): not while it is lent out, and never a borrowed book or a pick.
          ...(openLoan || book.borrowed || book.stoddle
            ? []
            : [
                {
                  key: 'lend',
                  label: `Lend ${book.title}`,
                  Icon: LendIcon,
                  onPress: () =>
                    navigation.navigate('Lend', { bookId: book.id }),
                },
              ]),
          ...((detailsState !== 'have' || justDone) &&
          !(book.borrowed && detailsState === 'noCover')
            ? [
                (() => {
                  const kind = detailsState === 'have' ? 'done' : detailsState;
                  return {
                    key: 'details',
                    label: DETAILS_LABELS[kind],
                    Icon: DETAILS_ICONS[kind],
                    onPress: () => {
                      if (kind === 'will' || kind === 'failed')
                        lookUp().catch(error =>
                          console.warn('[lookup]', error),
                        );
                      else if (kind === 'noCover') setFixingCover(true);
                      else if (kind === 'off') {
                        const settings = {
                          text: 'Settings',
                          isPreferred: true,
                          onPress: () =>
                            navigation
                              .getParent()
                              ?.navigate('Me', nested('Privacy')),
                        };
                        const cancel = {
                          text: 'Cancel',
                          style: 'cancel' as const,
                        };
                        // A borrowed book keeps its lender's cover.
                        Alert.alert(
                          'Internet lookups are off',
                          book.borrowed
                            ? 'You can turn them on in Settings to find details.'
                            : 'You can turn them on in Settings to find covers and details, or take a photo of the cover.',
                          book.borrowed
                            ? [cancel, settings]
                            : stackedButtons(
                                settings,
                                {
                                  text: 'Take a photo',
                                  onPress: () => {
                                    addCover('camera').catch(() => {});
                                  },
                                },
                                cancel,
                              ),
                        );
                      }
                    },
                  };
                })(),
              ]
            : []),
        ];
  const dialScroll = useDialScroll();
  const mistAt = useMistScrollAt();
  useDialPageGems(navigation, gems, rims);
  // Its Log reading and Lend are dial gems, which the dial marks itself (gems.log, gems.lend).
  useWalkthroughVisit('Book');
  // The dial steps away while the cover shows full size, or your copy is open.
  useDialAway(navigation, display !== null || copyOpen);

  if (!book || !stats) return <View style={styles.root} />;

  const binding = book.binding ?? bindingForTitle(book.title);
  const sharedWith = circlesOfBook(links, circles, book.id);
  const last = lastRead(
    sessionsOf(sessions, book.id).map(session => session.endedAt),
    Date.now(),
    timeZone,
  );

  const scanPage = () => {
    if (book) scan({ bookId: book.id, what: 'page', page: stats.page });
  };
  const openSession = (sessionId: string) => {
    const session = ownSessions.find(s => s.id === sessionId);
    if (session) openLogFor(book.id, { as: { mode: 'edit', session } });
  };

  const coverEl = (
    <BookCover
      printed={printed}
      binding={binding}
      size="large"
      title={book.title}
      image={cover}
    />
  );
  // A borrowed book has one cover, its lender's: there is nothing to turn to, or to open.
  const carousel =
    unlocksLoaded && !book.borrowed && (canOpen || items.length > 1);
  const centred = items.find(i => i.key === centreKey) ?? items.at(-1)!;
  /** The unlock behind the cover in the middle, for when and on which read. */
  const centredUnlock =
    centred.kind === 'cover'
      ? allUnlocks.find(u => u.bookId === id && u.image === centred.image)
      : undefined;
  /** What is said under a cover that isn't on the book. */
  function linesOf(item: CarouselItem) {
    if (item.kind !== 'cover') return { name: 'Cloth binding', opened: '' };
    if (item.copy)
      return pick
        ? { name: 'Stoddle pick', opened: 'Came with the book' }
        : { name: 'Your copy', opened: 'The book you own' };
    const edition = editions?.find(e => e.coverId === item.coverId);
    const at = covers.find(u => u.image === item.image)?.unlockedAt ?? 0;
    return {
      name:
        [edition?.year, edition?.publisher].filter(Boolean).join(' · ') ||
        (item.coverId === null ? 'Your cover' : 'Another edition'),
      opened:
        item.coverId !== null && at > 0
          ? `Opened ${formatDate(localDate(at, timeZone))}`
          : 'Came with the book',
    };
  }
  /** The plus was tapped: the next cover opens over the page, from this cover's place. */
  async function openAnother() {
    const place = await measureInWindow(coverRef.current);
    navigation.navigate('CoverPull', {
      id,
      from: place,
      copyBeside: Boolean(inHand && copyFront) && copyFront !== cover,
    });
  }

  /** A tap on the cover: show it on its own, growing from where it sits. */
  async function openDisplay(image: string | undefined) {
    if (display) return;
    const [root, place] = await Promise.all([
      measureInWindow(rootRef.current),
      measureInWindow(coverRef.current),
    ]);
    setDisplay({ image, from: root && place ? relativeTo(place, root) : null });
  }

  async function wearCover(image: string) {
    try {
      await putCoverOn(id, image);
    } catch (e) {
      actions.setError(meshErrorText(e));
    }
  }

  // Your copy (1.2, F27): a tap on its own cover opens its page; over any other cover, the round
  // button puts it on. Only the copy's own cover is ever a 3D book (user, 2026-12-27).
  const shownCover = centred.kind === 'cover' ? centred.image : undefined;
  const copyShown = wearsCopy(inHand, copy, shownCover);
  async function putCopyOn() {
    if (!copyFront) return;
    await wearCover(copyFront);
  }
  /** Photos are only asked for of a book the reader owns. */
  const mine = Boolean(book?.owned) && !theirs && !pick;
  const corner =
    mine && copyShown ? (
      <MissingPhotos book={book} copy={copy} onNote={actions.setError} />
    ) : copyFront && !pick && showsCopyButton(inHand, copy, shownCover) ? (
      <CopyButton
        image={copyFront}
        missing={mine && missingSides(copy).length > 0}
        onPress={() => {
          putCopyOn().catch(() => {});
        }}
      />
    ) : null;
  function openCover(image: string | undefined) {
    if (copyShown && theirs)
      navigation.navigate('LentCopy', { id, loanId: theirs.loan.id });
    else if (copyShown && !pick) navigation.navigate('Copy', { id });
    else openDisplay(image).catch(() => {});
  }
  flies3D.current = () => {
    const look = copyShown
      ? lookOf(book, copy, pickName, printed, words, sharpFront)
      : null;
    return look ? keptParts(look) : null;
  };
  const openHint = !copyShown
    ? undefined
    : pick
    ? 'Opens the book'
    : theirs
    ? `Opens ${theirs.label}`
    : 'Opens your copy';
  const in3D =
    inHand && copyFront && (carousel || copyShown)
      ? (flat: React.ReactNode) => (
          <Book3D
            title={book.title}
            author={book.author}
            front={sharpFront ?? copyFront}
            spine={copy?.spine ?? null}
            back={copy?.back ?? null}
            pages={book.totalPages}
            printed={printed}
            words={words}
            condition={copy?.condition ?? null}
            seed={book.id}
            pickFor={book.stoddle ? pickName : null}
            ready={landed}
            // A 3D book only ever opens in 3D, never as the flat full-size cover (2026-12-26).
            onCover={from => (pick ? onPages(from) : openCover(copyFront))}
            onPages={onPages}
            onHold={openEdit}
            away={copyOpen}
            tabs={tabs}
            turned={bookTurn}
            hint={openHint}
          >
            {flat}
          </Book3D>
        )
      : undefined;
  const flatCover = (
    <TiltCover
      tilt={false}
      onTap={() => openCover(cover)}
      onHold={openEdit}
      label={book.title}
      hint={openHint}
    >
      {coverEl}
    </TiltCover>
  );

  return (
    <EdgeBack
      ref={rootRef}
      onBack={() => navigation.goBack()}
      disabled={leaving}
      style={styles.root}
      collapsable={false}
      testID="book-view"
      onAccessibilityEscape={() => navigation.goBack()}
    >
      <Animated.View
        style={[StyleSheet.absoluteFill, styles.page, pageStyle]}
        pointerEvents="none"
      />
      <ScrollView
        testID="book-page"
        scrollEventThrottle={MIST_THROTTLE}
        onScroll={event => {
          dialScroll(event);
          mistAt(event.nativeEvent.contentOffset.y);
        }}
        style={styles.flex}
        contentContainerStyle={[
          styles.content,
          // The cover rests below the floating way back, and scrolls up under it.
          {
            paddingTop: insets.top + sizes.minTap,
            paddingBottom: dialPad + PAGE_GEMS_SPACE,
          },
        ]}
      >
        <View style={styles.top}>
          <View
            onLayout={() => {
              arrive();
            }}
            style={[
              styles.coverBox,
              carousel && [
                styles.carouselBox,
                {
                  width: large.width,
                  height: large.height + 2 * spacing.md,
                  marginBottom: -(large.height + 2 * spacing.md) - spacing.lg,
                },
              ],
              !landed && styles.hidden,
            ]}
          >
            {/* The large cover's own place, where the flight lands: the carousel's middle card sits on it. */}
            <View
              ref={coverRef}
              testID="cover-place"
              collapsable={false}
              style={large}
            >
              {/* The circle's glow sits behind the cover only. */}
              <CoverGlow binding={sharedWith[0]?.binding ?? null} {...large} />
              {carousel ? null : in3D ? in3D(flatCover) : flatCover}
              {carousel ? null : corner}
            </View>
          </View>
          {carousel && (
            <View style={[styles.carousel, !landed && styles.hidden]}>
              <EditionCarousel
                title={book.title}
                binding={binding}
                items={items}
                printed={printed}
                corner={corner}
                in3D={in3D}
                openHint={openHint}
                canOpen={canOpen}
                balance={balance}
                onHowToEarn={() => navigation.navigate('Bloom')}
                onPlus={() => {
                  openAnother().catch(() => {});
                }}
                onOpen={() => openCover(shownCover)}
                onHold={openEdit}
                onIndex={at => setCentreKey(items[at]?.key ?? null)}
                linesOf={linesOf}
                onUse={item => {
                  if (item.kind === 'cover')
                    wearCover(item.image).catch(() => {});
                }}
              />
            </View>
          )}

          <Animated.View style={[styles.rest, contentStyle]}>
            <View style={styles.heading}>
              <Marquee style={styles.title} header>
                {book.title}
              </Marquee>
              <Text style={styles.author} numberOfLines={1}>
                {book.author}
              </Text>
              {details?.edition?.translator ? (
                <Text style={styles.author} numberOfLines={1}>
                  Translated by {details.edition.translator}
                </Text>
              ) : null}
              {theirs ? (
                <OwnedBadge label={theirs.label} />
              ) : book.stoddle ? (
                <OwnedBadge label="Stoddle pick" />
              ) : book.owned ? (
                <OwnedBadge />
              ) : null}
              <PageLine
                page={stats.page}
                totalPages={book.totalPages}
                progress={stats.progress}
                binding={binding}
              />
            </View>

            {book.stoddle ? (
              <View style={styles.pickButtons}>
                {book.status === 'want' || book.status === 'next' ? (
                  <Button
                    title="Start reading"
                    onPress={() => {
                      actions.moveTo(book, 'reading').catch(() => {});
                    }}
                  />
                ) : null}
                <Text style={styles.note}>
                  A pick from Stoddle. It doesn't count as a book you own, and
                  it can't be lent or shared.
                </Text>
              </View>
            ) : null}
            {copyShown ? (
              <Text style={styles.note}>
                Drag to turn it. Tap the pages to open it.
              </Text>
            ) : null}

            <BookLoans
              bookId={book.id}
              onOpenCopy={loanId =>
                navigation.navigate('LentCopy', { id: book.id, loanId })
              }
            />

            {bindingWhy ? (
              <Text style={styles.note} testID="binding-why">
                {bindingReasonText(bindingWhy, lookupsNever)}
              </Text>
            ) : null}

            {actions.error && (
              <Text
                style={[styles.note, styles.danger]}
                accessibilityLiveRegion="polite"
              >
                {actions.error}
              </Text>
            )}
          </Animated.View>
        </View>

        <Animated.View style={[styles.rest, contentStyle]}>
          <BookDetails>
            <BookTiles
              book={book}
              page={stats.page}
              progress={stats.progress}
              binding={binding}
              details={details}
              sharedWith={sharedWith}
              lastRead={last}
              onOpenCircle={circleId => openCircleFrom(navigation, circleId)}
              timeZone={timeZone}
              always
            />
          </BookDetails>
          <BookStoryCard
            book={book}
            sessions={ownSessions}
            quotes={ownQuotes}
            reads={ownReads}
            timeZone={timeZone}
          />
          {book.status === 'reading' || ownSessions.length > 0 ? (
            <BookStatsGrid stats={stats} />
          ) : null}
          <BookTabs
            words={
              <WordsSection
                bookId={book.id}
                totalPages={book.totalPages}
                page={stats.page > 0 ? stats.page : null}
                onScan={scanPage}
              />
            }
            quotes={
              <QuotesSection
                lines={savedQuotes(ownSessions, ownQuotes)}
                totalPages={book.totalPages}
                empty="Quotes you keep from this book show here."
                onOpenSession={openSession}
                onScan={scanPage}
              />
            }
            notes={savedThoughts(ownSessions)}
            cover={
              carousel ? (
                <CoverTiles
                  item={centred}
                  edition={
                    centred.kind === 'binding' || centred.coverId === null
                      ? undefined
                      : editions?.find(e => e.coverId === centred.coverId)
                  }
                  unlockedAt={centredUnlock?.unlockedAt ?? null}
                  readNumber={centredUnlock?.readNumber ?? null}
                  timeZone={timeZone}
                />
              ) : null
            }
            noCover="No cover details for this book yet."
            onOpenSession={openSession}
          />
          {ownSessions.length > 0 ? (
            <SessionHistory
              sessions={[...ownSessions].reverse()}
              onOpen={session =>
                openLogFor(book.id, { as: { mode: 'edit', session } })
              }
            />
          ) : null}
        </Animated.View>
      </ScrollView>
      {/* The way back floats over the page, which runs the full screen under it. */}
      <Animated.View
        testID="book-back-bar"
        pointerEvents="box-none"
        style={[styles.bar, contentStyle]}
      >
        <BackBar top={insets.top} onPress={() => navigation.goBack()} />
      </Animated.View>

      {flight?.book && flight.from && !flyerGone ? (
        <BookFlyer
          parts={flight.book.parts}
          turn={flight.book.turn}
          tabs={tabs}
          from={flight.from}
          to={flight.to}
          progress={progress}
          width={window.width}
          height={window.height}
        />
      ) : null}
      {flight && !flight.book && !flyerGone && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.flyer,
            {
              left: flight.to.x,
              top: flight.to.y,
              width: flight.to.width,
              height: flight.to.height,
            },
            flyerStyle,
          ]}
        >
          {copyShown && tabs.length > 0 ? (
            <CoverTabs tabs={tabs} {...large} />
          ) : null}
          <BookCover
            binding={binding}
            size="large"
            title={book.title}
            image={cover}
            box={large}
            shadow={false}
          />
        </Animated.View>
      )}

      {display ? (
        <CoverDisplay
          title={book.title}
          binding={binding}
          image={display.image}
          printed={printed}
          glow={rims[0]}
          from={display.from}
          // The whole screen inside the safe area: the dial and the gems step away meanwhile.
          area={{
            x: 0,
            y: insets.top,
            width: window.width,
            height:
              window.height - insets.top - Math.max(insets.bottom, spacing.md),
          }}
          onClosed={() => setDisplay(null)}
        />
      ) : null}
      {inside}

      {actions.sheets}
      {scanSheet}
      <ShareWithCircleSheet
        visible={sharing}
        targets={shareTargets}
        choices={shareChoices}
        onShare={(target, given) => shareWithCircle(target.circleId, given)}
        onClose={() => setSharing(false)}
      />
      <ActionSheet
        visible={fixingCover}
        title="No cover found"
        top={imageTop(null, book.title)}
        message="Open Library has no cover for this book. You can add your own. It stays on your phone unless a circle or a friend you lend to needs it."
        actions={[
          {
            title: 'Take a photo',
            Icon: CameraIcon,
            onPress: () => {
              afterFix.current = () => {
                addCover('camera').catch(() => {});
              };
            },
          },
          {
            title: 'Choose a photo',
            Icon: PhotoIcon,
            onPress: () => {
              afterFix.current = () => {
                addCover('library').catch(() => {});
              };
            },
          },
          {
            title: 'Look online',
            Icon: GlobeIcon,
            onPress: () => {
              afterFix.current = () =>
                navigation.navigate('EditBook', { id, cover: true });
            },
          },
        ]}
        onClose={() => setFixingCover(false)}
        // The camera, the photo picker and Edit book each open only once this sheet has gone.
        onDismissed={() => {
          const run = afterFix.current;
          afterFix.current = null;
          run?.();
        }}
      />
    </EdgeBack>
  );
}

const useStyles = makeStyles((colors, type) => ({
  root: { flex: 1 },
  page: { backgroundColor: colors.paper },
  bar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  content: {
    padding: spacing.md,
    gap: spacing.lg,
    paddingBottom: spacing.xl,
  },
  rest: { gap: spacing.lg },
  top: { gap: spacing.lg },
  // Not 0: a view at opacity 0 may skip drawing its pictures, so the cover and the editions would
  // only decode as the flight lands and pop in. At 0.01 they are drawn, unseen, under the flyer.
  hidden: { opacity: 0.01 },
  flyer: { position: 'absolute' },
  pickButtons: { gap: spacing.sm },
  coverBox: { alignItems: 'center', paddingVertical: spacing.md },
  /**
   * With a carousel, this box only marks where the middle cover sits, for the flight in and out;
   * the carousel draws over it.
   */
  carouselBox: { alignSelf: 'center' },
  carousel: { alignItems: 'center', gap: spacing.sm, paddingTop: spacing.md },
  headingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  heading: { flex: 1, alignItems: 'center', gap: 2 },
  title: { ...type.title2, color: colors.ink },
  author: { ...type.subhead, color: colors.faded, textAlign: 'center' },
  flex: { flex: 1 },
  note: { ...type.footnote, color: colors.faded, textAlign: 'center' },
  danger: { color: colors.danger },
}));
