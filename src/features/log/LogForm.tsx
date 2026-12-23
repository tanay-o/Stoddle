// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The fields of the Log reading page, without its motion (0.14.0; the disc in 1.0.0): a bar with
 * Back (and Discard, when something would be lost), then the cover with the book, its edition, pace and the page you started from, which
 * scroll away leaving a small cover, the title and author in the bar (at once when the keyboard is
 * up). Under them the Words, Quotes and Notes tabs, each with this session's fields over the
 * book's earlier ones. What you type stays when you change tabs. At the bottom the disc
 * (`LogDisc`) holds the page you reached and the minutes, the timer's hub, and Look up, Quote,
 * Note and Done. Logging is one step: turn the disc and tap Done, with no keyboard. `LogPage`
 * wraps it.
 */
import React, { useContext, useEffect, useRef, useState } from 'react';
import type { ComponentRef, ReactNode } from 'react';
import {
  Alert,
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { GestureDetector } from 'react-native-gesture-handler';
import type { usePanGesture } from 'react-native-gesture-handler';
import {
  KeyboardAwareScrollView,
  useKeyboardState,
} from 'react-native-keyboard-controller';
import type { KeyboardAwareScrollViewRef } from 'react-native-keyboard-controller';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';
import { discGrowFrame } from '../../domain/disc';

import type { LogTab } from '../../domain/logDraft';
import { MAX_SESSION_MINUTES } from '../../domain/minuteOptions';
import {
  FEELINGS,
  FEELING_LABELS,
  NO_NOTES,
  cleanNotes,
} from '../../domain/sessionNotes';
import type { QuoteInput } from '../../domain/quotes';
import type {
  Feeling,
  SavedLine,
  SessionNotes,
} from '../../domain/sessionNotes';
import { wholeIn } from '../../domain/typedValue';
import { validateSession } from '../../domain/validate';
import type { SessionError } from '../../domain/validate';
import { stackedButtons } from '../../ui/alerts';
import { BackButton } from '../../ui/BackButton';
import { Chips } from '../../ui/Chips';
import { TextRow } from '../../ui/FormRows';
import { Group, Row } from '../../ui/Group';
import { HeaderButton } from '../../ui/HeaderButton';
import { NumberPrompt } from '../../ui/NumberPrompt';
import { SegmentedControl } from '../../ui/SegmentedControl';
import { TextPrompt } from '../../ui/TextPrompt';
import { dialBottom } from '../../ui/dialInset';
import { motionTiming } from '../../ui/motion';
import { makeStyles, radius, sizes, spacing } from '../../ui/theme';
import { useConfirm } from '../../ui/useConfirm';
import { meshErrorText } from '../meshErrorText';
import { ScanPageRow } from '../scan/usePageScanner';
import { useDiscRoll } from './DiscRing';
import { LogDisc, useDiscBand } from './LogDisc';
import type { LogDiscProps } from './LogDisc';
import { QuotesSection } from './QuotesSection';
import { SavedLines } from './SavedLines';

export type { LogTab };

export interface SessionInput {
  startPage: number;
  endPage: number;
  minutes: number;
  /** Kept on this phone only. */
  notes: SessionNotes;
  /** Minutes the timer measured, when it was used: what timed Bloom is paid on. */
  timedMinutes?: number;
  /** It ends before your page, and you said to go on from where it ends (1.1). */
  movePage?: boolean;
}

/** What the page holds, for the draft kept while it waits (`stores/logDraft`). */
export interface LogFormDraft {
  startPage: number;
  endPage: number;
  minutes: number;
  quote: string;
  quotePage: string;
  thought: string;
  tab: LogTab;
}

const FEELING_OPTIONS = FEELINGS.map(value => ({
  value,
  label: FEELING_LABELS[value],
}));

export function sessionErrorText(
  error: SessionError,
  totalPages: number,
): string {
  switch (error) {
    case 'END_NOT_AFTER_START':
      return "The page you reached can't be before the one you started on.";
    case 'PAGE_OUT_OF_RANGE':
      return `Pick a page from 0 to ${totalPages}.`;
    case 'MINUTES_OUT_OF_RANGE':
      return 'Pick a time from 1 minute to 24 hours.';
  }
}

/** How tall the keyboard's Done bar is, kept clear under the field you tapped. */
const KEYBOARD_BAR = 42;
/** The hero's height before it is measured. */
const HERO_GUESS = 120;
/** The cover's height in the bar, once the big one has scrolled away. */
export const BAR_COVER_HEIGHT = 32;
/** Room over the disc for a notice and a line of error. */
const ABOVE_DISC = 200;

/** Minutes the field starts on when neither the timer nor an edit gave any. */
export const DEFAULT_MINUTES = 15;

const digits = (value: string) => value.replace(/[^0-9]/g, '');

const text = (value: number | null | undefined) =>
  value === null || value === undefined ? '' : String(value);

const TABS: { value: LogTab; label: string }[] = [
  { value: 'words', label: 'Words' },
  { value: 'quotes', label: 'Quotes' },
  { value: 'notes', label: 'Notes' },
];

const PRIVATE =
  'Your notes stay on this phone. Your circles see the pages and minutes.';

type Prompt = 'total' | 'start' | 'page' | 'minutes' | null;

export interface LogFormProps {
  title: string;
  totalPages: number;
  initial: {
    startPage: number;
    endPage?: number;
    minutes?: number;
    notes?: SessionNotes;
    tab?: LogTab;
  };
  /** An old session being edited: Stopped at and the feeling stay in Notes. */
  editing?: boolean;
  /** The page you are on: a session ending before it asks whether to go back there (1.1). */
  currentPage?: number;
  /** Shown above the disc when nothing is wrong, such as where the minutes came from. */
  note?: string;
  /** Above the disc, such as the timer running for another book. */
  notice?: ReactNode;
  /** "Publisher · 2019 · ISBN …", when known. */
  edition?: string | null;
  /** "About 42 pages an hour · about 6 h left", when there is a pace. */
  pace?: string | null;
  /** The timer's time while it is on this book: it turns the minutes ring. */
  clock?: { elapsedMs: number; running: boolean } | null;
  /** The timer's button on the disc; none when editing. */
  hub?: LogDiscProps['hub'];
  onHub?: () => void;
  /** Ends the timer without keeping its minutes: the reader sets them by hand. */
  dropTimer?: () => void;
  /** Minutes the timer just gave, to fill in without touching the other fields. */
  timerMinutes?: { minutes: number; at: number } | null;
  /** Called on Done while the timer is on this book: stops it and gives its minutes. */
  takeTimerMinutes?: () => number | undefined;
  /** The book's words: the Words tab. */
  words?: ReactNode;
  /** The book's earlier quotes and notes, shown under this session's fields. */
  past?: { quotes: SavedLine[]; notes: SavedLine[] };
  /** Shows a tab, such as Words after a word is looked up. */
  openTab?: { tab: LogTab; at: number } | null;
  /** Saves a new page count first; resolves with an error to show, or null. */
  onTotalPages?: (totalPages: number) => Promise<string | null>;
  onSave: (input: SessionInput, fromTimer: boolean) => Promise<void>;
  onDelete?: () => Promise<void>;
  /** `dirty`: something was typed, so closing asks first. */
  onBack: () => void;
  /** Throws away what the page holds; the page asks first. */
  onDiscard: () => void;
  /** It holds something besides what was typed here: a timer, or a session brought back. */
  holding?: boolean;
  /** Lets the page ask whether closing would lose typing. */
  dirtyRef?: React.MutableRefObject<() => boolean>;
  /** Told what the page holds whenever it changes. */
  onDraft?: (draft: LogFormDraft) => void;
  /**
   * Keeps a quote with the book at once, so a session can have as many as you like; resolves with
   * an error to show, or null. Without it, as when editing, the one quote is the session's.
   */
  onAddQuote?: (
    quote: QuoteInput,
    totalPages: number,
  ) => Promise<string | null>;
  /** The page scanner, from Quotes; it starts on the disc's page. */
  onScan?: (page: number) => void;
  /** The scanner is open over the page: the disc rolls away, and back once it closes. */
  scanning?: boolean;
  /** The page number it read, for the disc to turn to. */
  scanned?: { page: number; at: number } | null;
  /** The disc's Look up. */
  onLookUp?: () => void;
  /** The book's title and author, shown beside the cover. */
  bookTitle?: string;
  author?: string;
  /** The cover, above the book's title. */
  cover?: ReactNode;
  /** The small cover the bar shows once the big one has scrolled away. */
  barCover?: ReactNode;
  /** Told how far the cover has scrolled away, so it can fly back from the right place. */
  onScrolled?: (y: number) => void;
  /** On the top bar: the page's swipe-to-close. */
  topGesture?: ReturnType<typeof usePanGesture>;
  /** Opens the field's tab and focuses it. */
  openNote?: { field: 'note' | 'quote'; at: number } | null;
  /** The page on the disc moved: new words start on it. */
  onPageChange?: (page: number) => void;
  /** The disc is up: it grows out of the nav dial, and shrinks back into it when false. */
  discIn?: boolean;
  /** How far the page is moved down just now, so the disc starts and ends on the dial. */
  panelShift?: SharedValue<number>;
}

export function LogForm({
  title,
  totalPages: savedTotal,
  initial,
  editing = false,
  currentPage,
  note,
  notice,
  edition,
  pace,
  clock,
  hub = null,
  onHub,
  dropTimer,
  timerMinutes,
  takeTimerMinutes,
  words,
  past,
  openTab,
  onTotalPages,
  onSave,
  onDelete,
  onBack,
  onDiscard,
  holding = false,
  dirtyRef,
  onDraft,
  onAddQuote,
  onScan,
  scanning = false,
  scanned,
  onLookUp,
  bookTitle,
  author,
  cover,
  barCover,
  onScrolled,
  topGesture,
  openNote,
  onPageChange,
  discIn = true,
  panelShift,
}: LogFormProps) {
  const styles = useStyles();
  const { ask, sheet } = useConfirm();
  const band = useDiscBand();
  const { width } = useWindowDimensions();
  const fromBottom = dialBottom(useContext(SafeAreaInsetsContext)?.bottom ?? 0);
  const thoughtRef = useRef<ComponentRef<typeof TextInput>>(null);
  const quoteRef = useRef<ComponentRef<typeof TextInput>>(null);
  const startFrom = Math.min(savedTotal, initial.startPage);
  const [start, setStart] = useState(startFrom);
  const endFrom = initial.endPage ?? startFrom;
  const [end, setEnd] = useState(endFrom);
  const savedTotalText = savedTotal > 0 ? String(savedTotal) : '';
  const [total, setTotal] = useState(savedTotalText);
  /** The page count as the book now has it: saved here or before. */
  const keptTotal = useRef(savedTotalText);
  /** A book without its page count asks for it first. */
  const [prompt, setPrompt] = useState<Prompt>(
    savedTotal === 0 ? 'total' : null,
  );
  const minutesFrom = initial.minutes ?? DEFAULT_MINUTES;
  const [minutes, setMinutes] = useState(minutesFrom);
  /** What the timer measured, kept even if the minutes are changed after. */
  const timedRef = useRef<number | undefined>(undefined);
  const [fromTimer, setFromTimer] = useState(false);
  const notes0 = initial.notes ?? NO_NOTES;
  const [chapter, setChapter] = useState(notes0.chapter ?? '');
  const [feeling, setFeeling] = useState<Feeling | null>(notes0.feeling);
  const [thought, setThought] = useState(notes0.note ?? '');
  const [quote, setQuote] = useState(notes0.quote ?? '');
  const [quotePage, setQuotePage] = useState(text(notes0.quotePage));
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const addingQuote = useRef(false);
  const [tab, setTab] = useState<LogTab>(initial.tab ?? 'words');
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  /** The question about setting minutes by hand is showing. */
  const askingMinutes = useRef(false);

  useEffect(() => {
    if (!timerMinutes) return;
    const timed = Math.min(
      MAX_SESSION_MINUTES,
      Math.max(1, timerMinutes.minutes),
    );
    setMinutes(timed);
    timedRef.current = timed;
    setFromTimer(true);
    setErrors([]);
  }, [timerMinutes]);

  function focusField(field: 'note' | 'quote') {
    setTab(field === 'quote' ? 'quotes' : 'notes');
    // The field mounts with its tab; focus it once it is there.
    return setTimeout(
      () => (field === 'quote' ? quoteRef : thoughtRef).current?.focus(),
      50,
    );
  }

  useEffect(() => {
    if (!openNote) return;
    const id = focusField(openNote.field);
    return () => clearTimeout(id);
  }, [openNote]);

  useEffect(() => {
    if (openTab) setTab(openTab.tab);
  }, [openTab]);

  useEffect(() => {
    onPageChange?.(end);
  }, [end, onPageChange]);

  useEffect(() => {
    onDraft?.({
      startPage: start,
      endPage: end,
      minutes,
      quote,
      quotePage,
      thought,
      tab,
    });
  }, [onDraft, start, end, minutes, quote, quotePage, thought, tab]);

  const totalPages = Number(total) > 0 ? Number(total) : savedTotal;

  const scannedAt = scanned?.at;
  useEffect(() => {
    if (!scanned) return;
    if (scanned.page < start) {
      setErrors([
        `Page ${scanned.page} is before page ${start}, where you started.`,
      ]);
      return;
    }
    setErrors([]);
    setEnd(totalPages > 0 ? Math.min(scanned.page, totalPages) : scanned.page);
    // Only a new scan turns the disc, not a later change of the start or the page count.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scannedAt]);
  const reduceMotion = useReducedMotion();
  const keyboardUp = useKeyboardState(keyboard => keyboard.isVisible);
  const scrollRef = useRef<KeyboardAwareScrollViewRef>(null);
  const [heroHeight, setHeroHeight] = useState(HERO_GUESS);
  /** The title and author have scrolled up into the bar. */
  const [scrolledPast, setScrolledPast] = useState(false);
  const collapsed = keyboardUp || scrolledPast;
  const scrollY = useSharedValue(0);
  const sunk = useSharedValue(0);
  const grown = useSharedValue(0);

  // The hero leaves as the keyboard comes; once it is up, the tapped field is put in view again.
  useEffect(() => {
    const sub = Keyboard.addListener('keyboardDidShow', () => {
      scrollRef.current?.assureFocusedInputVisible?.();
    });
    return () => sub.remove();
  }, []);

  // The disc grows out of the nav dial's circle into the slice, and shrinks back into it.
  useEffect(() => {
    grown.value = withTiming(
      discIn ? 1 : 0,
      motionTiming('standard', discIn ? 'out' : 'in', reduceMotion),
    );
  }, [discIn, reduceMotion, grown]);

  // The disc sinks behind the keyboard and rises when it goes.
  useEffect(() => {
    const to = keyboardUp ? 1 : 0;
    sunk.value = reduceMotion ? to : withTiming(to, { duration: 250 });
  }, [keyboardUp, reduceMotion, sunk]);

  const roll = useDiscRoll(!scanning, band + ABOVE_DISC, { startsIn: true });

  const coverStyle = useAnimatedStyle(() => {
    const away = interpolate(
      scrollY.value,
      [0, heroHeight * 0.6],
      [0, 1],
      Extrapolation.CLAMP,
    );
    return {
      opacity: 1 - away,
      transform: reduceMotion ? [] : [{ scale: 1 - 0.5 * away }],
    };
  });
  // The bar's cover grows in as the big one shrinks away.
  const barCoverStyle = useAnimatedStyle(() => {
    const away = interpolate(
      scrollY.value,
      [heroHeight * 0.4, heroHeight * 0.75],
      [0, 1],
      Extrapolation.CLAMP,
    );
    return {
      opacity: away,
      transform: reduceMotion ? [] : [{ scale: 0.6 + 0.4 * away }],
    };
  });
  /** A circle the dial's size and place, opening into the whole slice (`domain/disc.ts`). */
  const growFrame = useDerivedValue(() =>
    discGrowFrame(grown.value, {
      width,
      band,
      dial: sizes.dial,
      fromBottom,
      shift: panelShift?.value ?? 0,
      reduced: reduceMotion,
    }),
  );
  const growStyle = useAnimatedStyle(() => {
    const f = growFrame.value;
    return {
      left: f.left,
      bottom: f.bottom,
      width: f.width,
      height: f.height,
      borderRadius: f.borderRadius,
      opacity: f.opacity,
    };
  });
  /** Keeps the disc still while the circle over it opens. */
  const heldStyle = useAnimatedStyle(() => ({
    left: growFrame.value.heldLeft,
    bottom: growFrame.value.heldBottom,
  }));
  const discStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: sunk.value * (band + ABOVE_DISC) }],
  }));

  const dirty = () =>
    end !== endFrom ||
    start !== startFrom ||
    total !== savedTotalText ||
    chapter !== (notes0.chapter ?? '') ||
    feeling !== notes0.feeling ||
    thought !== (notes0.note ?? '') ||
    minutes !== minutesFrom ||
    quote !== (notes0.quote ?? '') ||
    quotePage !== text(notes0.quotePage);
  if (dirtyRef) dirtyRef.current = dirty;

  /** Keeps the typed quote and clears the field for the next one, with the keyboard still up. */
  async function addQuote() {
    if (!onAddQuote || addingQuote.current || quote.trim() === '') return;
    addingQuote.current = true;
    try {
      const problem = await onAddQuote(
        { text: quote, page: quotePage === '' ? null : Number(quotePage) },
        totalPages,
      );
      setQuoteError(problem);
      if (problem) return;
      setQuote('');
      setQuotePage('');
      quoteRef.current?.focus();
    } catch (e) {
      console.warn('[quotes]', e);
      setQuoteError("The quote didn't save. Try again.");
    } finally {
      addingQuote.current = false;
    }
  }

  async function commit(input: SessionInput, timed: boolean) {
    setBusy(true);
    try {
      await onSave(input, timed);
    } catch (e) {
      setErrors([meshErrorText(e)]);
    } finally {
      setBusy(false);
    }
  }

  /** A session ending before the page you are on: go back to its end, or stay. Never silent. */
  async function place(input: SessionInput, timed: boolean) {
    if (currentPage === undefined || input.endPage >= currentPage) {
      await commit(input, timed);
      return;
    }
    Alert.alert(
      `Move your page back to ${input.endPage}?`,
      `You're on page ${currentPage}. Your session is saved either way.`,
      stackedButtons(
        {
          text: `Move to ${input.endPage}`,
          onPress: () => commit({ ...input, movePage: true }, timed),
        },
        {
          text: `Stay on ${currentPage}`,
          onPress: () => commit(input, timed),
        },
        { text: 'Cancel', style: 'cancel' },
      ),
    );
  }

  async function save() {
    if (busy) return;
    if (!(Number(total) > 0)) {
      setErrors(['How many pages does the book have? Type it in first.']);
      setPrompt('total');
      return;
    }
    if (total !== keptTotal.current && onTotalPages) {
      const problem = await onTotalPages(Number(total));
      if (problem) {
        setErrors([problem]);
        return;
      }
      keptTotal.current = total;
    }
    if (end <= start) {
      setErrors(['Turn the disc to the page you reached.']);
      return;
    }
    let mins = minutes;
    let timed = fromTimer;
    if (clock && takeTimerMinutes) {
      const fromClock = takeTimerMinutes();
      if (fromClock !== undefined) {
        mins = Math.min(MAX_SESSION_MINUTES, Math.max(1, fromClock));
        timed = true;
        timedRef.current = mins;
        setMinutes(mins);
        setFromTimer(true);
      }
    }
    const fields = {
      startPage: start,
      endPage: end,
      minutes: mins,
    };
    const result = validateSession(fields, totalPages);
    const cleaned = cleanNotes(
      {
        chapter,
        feeling,
        note: thought,
        quote,
        quotePage: quotePage === '' ? null : Number(quotePage),
      },
      totalPages,
    );
    const problems = [
      ...(result.ok
        ? []
        : result.errors.map(e => sessionErrorText(e, totalPages))),
      ...(cleaned.ok
        ? []
        : [`The quote's page needs to be from 0 to ${totalPages}.`]),
    ];
    if (!result.ok || !cleaned.ok) {
      setErrors(problems);
      return;
    }
    const input: SessionInput = { ...fields, notes: cleaned.notes };
    if (timedRef.current !== undefined) input.timedMinutes = timedRef.current;
    setErrors([]);
    if (result.confirmFast) {
      Alert.alert(
        'Save this session?',
        `That was ${input.endPage - input.startPage} pages in ${
          input.minutes
        } minutes. Is that right?`,
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Save', onPress: () => place(input, timed) },
        ],
      );
      return;
    }
    await place(input, timed);
  }

  function confirmDelete() {
    if (!onDelete) return;
    ask({
      message:
        'This session will be deleted. Your page and weekly totals change to match.',
      action: {
        title: 'Delete session',
        destructive: true,
        onPress: () => {
          onDelete().catch(e => setErrors([meshErrorText(e)]));
        },
      },
    });
  }

  function setHandMinutes(value: number) {
    setErrors([]);
    setMinutes(value);
    setFromTimer(false);
  }

  /** A hand turn of the minutes: with the timer's time on it, ask first. */
  function onMinutes(value: number) {
    if (!clock || clock.elapsedMs <= 0) {
      setHandMinutes(value);
      return;
    }
    if (askingMinutes.current) return;
    askingMinutes.current = true;
    const measured = clock.elapsedMs;
    const done = () => {
      askingMinutes.current = false;
    };
    Alert.alert(
      'Stop the timer and set the minutes yourself?',
      undefined,
      [
        { text: 'Cancel', style: 'cancel', onPress: done },
        {
          text: 'Stop the timer',
          style: 'destructive',
          onPress: () => {
            done();
            dropTimer?.();
            timedRef.current = undefined;
            setHandMinutes(Math.max(1, Math.floor(measured / 60_000)));
          },
        },
      ],
      { onDismiss: done },
    );
  }

  const canSave = end > start && !busy;
  const discPage = Math.max(start, Math.min(end, totalPages));

  const bar = (
    <View style={styles.header}>
      <View style={styles.headerSide}>
        <BackButton onPress={onBack} />
      </View>
      <View
        style={[styles.barTitle, !collapsed && styles.hidden]}
        accessibilityElementsHidden={!collapsed}
        importantForAccessibility={collapsed ? 'auto' : 'no-hide-descendants'}
        testID="log-bar-title"
      >
        {barCover ? (
          <Animated.View
            style={[styles.barCover, keyboardUp ? null : barCoverStyle]}
          >
            {barCover}
          </Animated.View>
        ) : null}
        <View style={styles.barText}>
          <Text
            style={styles.barBook}
            numberOfLines={1}
            maxFontSizeMultiplier={1.4}
          >
            {bookTitle}
          </Text>
          <Text
            style={styles.small}
            numberOfLines={1}
            maxFontSizeMultiplier={1.4}
          >
            {author}
          </Text>
        </View>
      </View>
      {/* Its room is always kept, so the title stays centred and nothing moves when it comes. */}
      <View style={[styles.headerSide, styles.headerEnd]}>
        {(holding || dirty()) && (
          <HeaderButton label="Discard" onPress={onDiscard} />
        )}
      </View>
    </View>
  );

  const hero = (
    <View
      style={[styles.hero, keyboardUp && styles.gone]}
      onLayout={event => {
        const { height } = event.nativeEvent.layout;
        if (height > 0) setHeroHeight(height);
      }}
    >
      {cover ? <Animated.View style={coverStyle}>{cover}</Animated.View> : null}
      <View style={styles.heroText}>
        <Text style={styles.kicker} accessibilityRole="header">
          {title}
        </Text>
        {bookTitle ? (
          <Text style={styles.bookTitle} numberOfLines={2}>
            {bookTitle}
          </Text>
        ) : null}
        {author ? (
          <Text style={styles.muted} numberOfLines={1}>
            {author}
          </Text>
        ) : null}
        {edition ? (
          <Text style={styles.small} numberOfLines={2}>
            {edition}
          </Text>
        ) : null}
        {pace ? <Text style={styles.small}>{pace}</Text> : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Started on page ${start}`}
          accessibilityHint="Double-tap to change"
          hitSlop={8}
          style={styles.startLine}
          onPress={() => setPrompt('start')}
        >
          <Text style={styles.startText}>
            From page {start} · <Text style={styles.startChange}>Change</Text>
          </Text>
        </Pressable>
      </View>
    </View>
  );

  const message =
    errors.length > 0 ? (
      <Text
        style={[styles.message, styles.error]}
        accessibilityLiveRegion="polite"
        numberOfLines={2}
      >
        {errors.join('\n')}
      </Text>
    ) : note ? (
      <Text style={[styles.message, styles.muted]}>{note}</Text>
    ) : null;

  return (
    <>
      {topGesture ? (
        <GestureDetector gesture={topGesture}>
          <View>{bar}</View>
        </GestureDetector>
      ) : (
        bar
      )}

      <KeyboardAwareScrollView
        ref={scrollRef}
        style={styles.fields}
        // Room below the disc, so even a short page can scroll the cover away.
        contentContainerStyle={[
          styles.fieldsContent,
          { paddingBottom: band + heroHeight + spacing.md },
        ]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        bottomOffset={KEYBOARD_BAR + spacing.lg}
        scrollEventThrottle={16}
        onScroll={event => {
          const y = event.nativeEvent.contentOffset.y;
          scrollY.value = y;
          onScrolled?.(y);
          const away = y > heroHeight * 0.75;
          if (away !== scrolledPast) setScrolledPast(away);
        }}
      >
        {hero}

        <SegmentedControl
          options={TABS}
          value={tab}
          onChange={next => {
            // A field on the tab being left keeps its text but must not keep the keyboard.
            Keyboard.dismiss();
            setTab(next);
          }}
        />

        {/* Words stays mounted while hidden, so a half-typed word and its Undo survive a tab switch. */}
        <View style={tab === 'words' ? null : styles.offTab}>{words}</View>

        {tab === 'quotes' ? (
          <>
            <Group
              footer={quoteError ?? PRIVATE}
              footerTone={quoteError ? 'danger' : 'muted'}
            >
              {onScan ? <ScanPageRow onPress={() => onScan(discPage)} /> : null}
              <TextRow
                ref={quoteRef}
                label="A quote"
                value={quote}
                onChangeText={value => {
                  setQuoteError(null);
                  setQuote(value);
                }}
                placeholder="Optional"
                multiline
                // Enter adds the quote and stays for the next; a pasted one keeps its lines.
                {...(onAddQuote
                  ? {
                      submitBehavior: 'submit' as const,
                      returnKeyType: 'done' as const,
                      onSubmitEditing: () => {
                        addQuote();
                      },
                    }
                  : {})}
              />
              {quote.trim() !== '' && (
                <TextRow
                  label="Quote page"
                  value={quotePage}
                  onChangeText={value => {
                    setQuoteError(null);
                    setQuotePage(digits(value));
                  }}
                  keyboardType="number-pad"
                  placeholder="Optional"
                />
              )}
              {onAddQuote && quote.trim() !== '' && (
                <Row
                  title="Add quote"
                  tone="accent"
                  centered
                  onPress={() => {
                    addQuote();
                  }}
                />
              )}
            </Group>
            {past ? (
              <QuotesSection
                header="From this book"
                lines={past.quotes}
                totalPages={totalPages}
                empty="Quotes you kept earlier show here."
              />
            ) : null}
          </>
        ) : null}

        {tab === 'notes' ? (
          <>
            <Group footer={PRIVATE}>
              {/* A new session asks these after Done, in How was it?. */}
              {editing ? (
                <>
                  <TextRow
                    label="Stopped at"
                    value={chapter}
                    onChangeText={setChapter}
                    placeholder="Chapter 12"
                    returnKeyType="done"
                  />
                  <Chips
                    accessibilityLabel="How it felt"
                    options={FEELING_OPTIONS}
                    value={feeling}
                    onChange={setFeeling}
                  />
                </>
              ) : null}
              <TextRow
                ref={thoughtRef}
                label="A thought"
                value={thought}
                onChangeText={setThought}
                placeholder="Optional"
                multiline
              />
            </Group>
            {past ? (
              <SavedLines
                key="notes"
                header="From this book"
                lines={past.notes}
                noun="notes"
                empty="Notes you made earlier show here."
              />
            ) : null}
          </>
        ) : null}

        {onDelete && (
          <Group>
            <Row
              title="Delete session"
              tone="danger"
              centered
              onPress={confirmDelete}
            />
          </Group>
        )}
      </KeyboardAwareScrollView>

      <Animated.View
        style={[styles.discDock, { height: band + ABOVE_DISC }, discStyle]}
        pointerEvents="box-none"
      >
        <Animated.View
          style={[styles.rolls, roll.style]}
          pointerEvents="box-none"
        >
          <View
            style={[styles.above, { bottom: band + spacing.xs }]}
            pointerEvents="box-none"
          >
            {notice}
            {message}
          </View>
          <Animated.View
            testID="log-disc-grow"
            style={[styles.grow, growStyle]}
            pointerEvents="box-none"
          >
            <Animated.View
              style={[styles.held, { width, height: band }, heldStyle]}
              pointerEvents="box-none"
            >
              <LogDisc
                page={discPage}
                startPage={start}
                totalPages={Math.max(totalPages, start)}
                minutes={minutes}
                clock={clock ?? null}
                hub={hub}
                canDone={canSave}
                busy={busy}
                onPage={value => {
                  setErrors([]);
                  setEnd(value);
                }}
                onMinutes={onMinutes}
                onHub={() => onHub?.()}
                onTotal={() => setPrompt('total')}
                onTypePage={() => setPrompt('page')}
                onTypeMinutes={() => {
                  if (clock && clock.elapsedMs > 0) onMinutes(minutes);
                  else setPrompt('minutes');
                }}
                onLookUp={() => onLookUp?.()}
                onQuote={() => focusField('quote')}
                onNote={() => focusField('note')}
                onDone={() => {
                  save().catch(e => setErrors([meshErrorText(e)]));
                }}
                spin={roll.spin}
              />
            </Animated.View>
          </Animated.View>
        </Animated.View>
      </Animated.View>

      <NumberPrompt
        visible={prompt === 'total'}
        heading="Pages in this book"
        message="The number on its last page."
        label="Total pages"
        action="Save"
        invalid="Type a whole number, 1 or more."
        initial={Number(total) > 0 ? Number(total) : null}
        onCancel={() => setPrompt(null)}
        onSave={async value => {
          setPrompt(null);
          // Saved at once, so a refusal shows here rather than on Done.
          const problem = onTotalPages ? await onTotalPages(value) : null;
          if (problem) {
            setErrors([problem]);
            return;
          }
          setErrors([]);
          setTotal(String(value));
          if (onTotalPages) keptTotal.current = String(value);
          if (end > value) setEnd(Math.max(start, value));
        }}
      />
      <TextPrompt
        visible={prompt === 'start'}
        heading="Started on page"
        message="Where you were when you sat down to read."
        label="Started on page"
        action="Save"
        invalid={`Type a page from 0 to ${Math.max(0, totalPages - 1)}.`}
        initial={String(start)}
        parse={value => wholeIn(value, 0, Math.max(0, totalPages - 1))}
        keyboardType="number-pad"
        onCancel={() => setPrompt(null)}
        onSave={async value => {
          setErrors([]);
          setStart(value);
          // A disc you haven't turned follows the start, back as well as forward (1.1).
          if (end === start || end < value) setEnd(value);
          setPrompt(null);
        }}
      />
      <TextPrompt
        visible={prompt === 'page'}
        heading="Page you reached"
        message={`From page ${start} to ${totalPages}.`}
        label="Page you reached"
        action="Save"
        invalid={`Type a page from ${start} to ${totalPages}.`}
        initial={String(discPage)}
        parse={value => wholeIn(value, start, totalPages)}
        keyboardType="number-pad"
        onCancel={() => setPrompt(null)}
        onSave={async value => {
          setErrors([]);
          setEnd(value);
          setPrompt(null);
        }}
      />
      <TextPrompt
        visible={prompt === 'minutes'}
        heading="Minutes read"
        message="Up to 24 hours."
        label="Minutes"
        action="Save"
        invalid="Type minutes from 1 to 1440."
        initial={String(minutes)}
        parse={value => wholeIn(value, 1, MAX_SESSION_MINUTES)}
        keyboardType="number-pad"
        onCancel={() => setPrompt(null)}
        onSave={async value => {
          setHandMinutes(value);
          setPrompt(null);
        }}
      />
      {sheet}
    </>
  );
}

/** Room for Discard at the bar's right, and the same at its left. */
const HEADER_SIDE = 96;

const useStyles = makeStyles((colors, type, fonts) => ({
  offTab: { display: 'none' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: sizes.minTap,
  },
  headerSide: {
    minWidth: HEADER_SIDE,
    minHeight: sizes.minTap,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  headerEnd: { alignItems: 'flex-end' },
  barTitle: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  barCover: { height: BAR_COVER_HEIGHT, justifyContent: 'center' },
  barText: { flexShrink: 1, alignItems: 'center' },
  barBook: { ...type.headline, fontFamily: fonts.regular, color: colors.ink },
  /** The cover on the left, its top where `LogPage` lands it, and the book beside it. */
  hero: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    paddingTop: spacing.sm,
  },
  heroText: { flex: 1, gap: 2 },
  gone: { display: 'none' },
  kicker: { ...type.footnote, color: colors.faded },
  bookTitle: {
    ...type.headline,
    fontFamily: fonts.regular,
    color: colors.ink,
  },
  hidden: { opacity: 0 },
  fields: { flex: 1 },
  fieldsContent: { gap: spacing.md },
  startLine: { minHeight: sizes.minTap, justifyContent: 'center' },
  startText: { ...type.subhead, color: colors.faded },
  startChange: { ...type.subhead, color: colors.buckram },
  /** The disc and what sits just above it, fixed at the bottom of the page, edge to edge. */
  discDock: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  rolls: { ...StyleSheet.absoluteFill },
  /** Grows from the dial's circle to the slice; clips the disc while it does. */
  grow: { position: 'absolute', overflow: 'hidden' },
  held: { position: 'absolute' },
  above: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    alignItems: 'center',
    gap: spacing.xs,
  },
  /** On a card, so it reads over whatever the page has scrolled under it. */
  message: {
    textAlign: 'center',
    backgroundColor: colors.leaf,
    borderRadius: radius.md,
    overflow: 'hidden',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  error: { ...type.footnote, color: colors.danger },
  muted: { ...type.footnote, color: colors.faded },
  small: { ...type.caption, color: colors.faded },
}));
