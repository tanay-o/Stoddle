// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Scanning a page (1.1, F12; user's design 2026-12-20). One photo, read on the phone and deleted at
 * once, gives the page's number on a dial and its text as paragraphs, to correct and to keep a quote
 * or a word from (1.2, F23). Nothing is kept without a tap. It opens over whatever asked (`stores/pageScan`), Log reading included, whose
 * timer goes on. Closing it, or putting the app away while it reads, drops what comes late.
 *
 * A page of a book you own can be added to your copy (1.2, F24), as its text or as the photo itself.
 * For that the photo stays in memory while its page is on the screen. It is kept only when the reader
 * picks it.
 */
import React, { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  AppState,
  BackHandler,
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import {
  KeyboardAwareScrollView,
  KeyboardStickyView,
} from 'react-native-keyboard-controller';
import { FadeIn, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePhotoOutput } from 'react-native-vision-camera';
import type { CameraPhotoOutput } from 'react-native-vision-camera';

import {
  aimedAt,
  inReadingOrder,
  pageNumberOf,
  pagesOf,
  readable,
} from '../../domain/pageText';
import { FRONT_PAGE } from '../../domain/pagePlace';
import { LONGEST_TEXT } from '../../domain/bookPages';
import { paragraphsOf } from '../../domain/paragraphs';
import { SAMPLE_PAGE } from '../../domain/samplePage';
import { photoPath, readPage } from '../../native/pageText';
import type { ReadPages } from '../../native/pageText';
import { useBookPages } from '../../stores/bookPages';
import type { NewPage } from '../../stores/bookPages';
import { useLibrary } from '../../stores/library';
import { usePageScan } from '../../stores/pageScan';
import type { PageScanRequest } from '../../stores/pageScan';
import { useQuotes } from '../../stores/quotes';
import { EdgeBack } from '../../ui/EdgeSwipe';
import { BackButton } from '../../ui/BackButton';
import { Button } from '../../ui/Button';
import { haptics } from '../../ui/haptics';
import { duration } from '../../ui/motion';
import { SegmentedControl } from '../../ui/SegmentedControl';
import { Skeleton } from '../../ui/Skeleton';
import { useConfirm } from '../../ui/useConfirm';
import { makeStyles, radius, sizes, spacing } from '../../ui/theme';
import { keepWord } from '../log/keepWord';
import { quoteErrorText } from '../log/QuotesSection';
import { lookUp, wordErrorText } from '../log/WordsSection';
import { KEYBOARD_BAR, PageDial } from './PageDial';
import {
  NO_RANGE,
  PageText,
  PickedActions,
  TEXT_BAR,
  TextBar,
  picked,
} from './PageText';
import type { PageField, TextRange } from './PageText';
import { PagePhoto, pageShot } from './PagePhoto';
import type { PageShot } from './PagePhoto';
import { CameraAccess, ScanCamera } from './ScanCamera';
import { PhotoIcon, TextIcon } from '../../ui/icons';
import { bookTop } from '../menuTop';

/** The camera starts once the page has faded in, and Log reading's disc has rolled away. */
const CAMERA_AFTER_MS = 450;
/** How long the button says a quote or a word is kept. */
const SAID_MS = 1500;
/** The dial's end when the book's page count isn't known. */
const LONGEST_BOOK = 4000;
/** A page is about this wide for its height. */
const PAGE_SHAPE = 0.68;

interface FoundPage {
  text: string;
  number: number | null;
}
type Step =
  | { kind: 'looking' }
  /** The camera stays until the photo is in hand: Android's drops it once the camera goes. */
  | { kind: 'taking' }
  | { kind: 'reading' }
  | { kind: 'failed'; text: string }
  | { kind: 'found'; pages: FoundPage[] };

const HOW = 'Tap the text to edit it. Hold a word to select.';

export function ScanPageHost() {
  const open = usePageScan(state => state.open);
  return open ? <ScanPage key={open.bookId} request={open} /> : null;
}

function ScanPage({ request }: { request: PageScanRequest }) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const book = useLibrary(s => s.books.find(b => b.id === request.bookId));
  const total = request.what === 'total';
  const totalPages = book?.totalPages ?? 0;
  const max = total || totalPages <= 0 ? LONGEST_BOOK : totalPages;

  const [step, setStep] = useState<Step>({ kind: 'looking' });
  const [running, setRunning] = useState(false);
  const [side, setSide] = useState(0);
  const [range, setRange] = useState<TextRange>(NO_RANGE);
  /** The cursor is in the text. */
  const [writing, setWriting] = useState(false);
  const field = useRef<PageField>(null);
  /** The page number as typed so far, while it is. */
  const [typing, setTyping] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  /** Run once the dial has rolled away. */
  const after = useRef<() => void>(() => {});
  /** Only the newest photo may answer. */
  const turn = useRef(0);
  const saving = useRef(false);
  const { ask, sheet } = useConfirm();
  /** The photo just read, for a page of your copy. Only in memory, and gone with its page. */
  const taken = useRef<ArrayBuffer | null>(null);
  /** The photo open on its corners. */
  const [shot, setShot] = useState<PageShot | null>(null);
  /** The page on the screen is in the copy already. */
  const [added, setAdded] = useState(false);
  const owned = book?.owned === true;

  useEffect(() => {
    // Makes the folder, and on iPhone gets Vision ready while you aim.
    photoPath();
    const timer = setTimeout(() => setRunning(true), CAMERA_AFTER_MS);
    const state = AppState.addEventListener('change', next => {
      if (next !== 'background') return;
      turn.current++;
      setStep(now =>
        now.kind === 'reading' || now.kind === 'taking'
          ? { kind: 'looking' }
          : now,
      );
    });
    return () => {
      taken.current = null;
      // The newest photo at that moment is the one to drop.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      turn.current++;
      clearTimeout(timer);
      state.remove();
    };
  }, []);

  useEffect(() => {
    if (!said) return;
    AccessibilityInfo.announceForAccessibility(said);
    const timer = setTimeout(() => setSaid(null), SAID_MS);
    return () => clearTimeout(timer);
  }, [said]);

  const pages = step.kind === 'found' ? step.pages : null;
  const page = pages?.[side];
  const { quote, word } = picked(page?.text ?? '', range);
  const waits = Math.min(max, Math.max(1, total ? 1 : request.page));

  /** Leaves once the dial, if it is up, has rolled away. */
  function leave(then: () => void = () => {}) {
    if (leaving) return;
    turn.current++;
    setTyping(null);
    Keyboard.dismiss();
    after.current = () => {
      usePageScan.getState().close();
      then();
    };
    if (pages) setLeaving(true);
    else after.current();
  }

  function again() {
    after.current = () => {
      taken.current = null;
      setAdded(false);
      setLeaving(false);
      setStep({ kind: 'looking' });
    };
    setLeaving(true);
  }

  function show(read: ReadPages | null) {
    if (!read || !read.pages.some(readable)) {
      haptics.notEnough();
      setStep({ kind: 'failed', text: "Can't read this page" });
      return;
    }
    setSide(read.aimed);
    setAdded(false);
    setRange(NO_RANGE);
    setError(null);
    setStep({
      kind: 'found',
      pages: read.pages.map(found => ({
        text: paragraphsOf(found),
        number: pageNumberOf(found, total ? 0 : totalPages),
      })),
    });
  }

  async function take(output: CameraPhotoOutput) {
    if (step.kind === 'taking') return;
    const mine = ++turn.current;
    const late = () => mine !== turn.current;
    haptics.choose();
    taken.current = null;
    setStep({ kind: 'taking' });
    try {
      const path = await photoPath();
      if (late()) return;
      if (!path) throw new Error('No place for the photo');
      const photo = await output.capturePhoto({ flashMode: 'off' }, {});
      try {
        if (late()) return;
        if (owned && !total) taken.current = await photo.getFileDataAsync();
        await photo.saveToFileAsync(path);
      } finally {
        photo.dispose();
      }
      if (late()) return;
      setStep({ kind: 'reading' });
      // Reading it deletes it, so it is read even when no one waits for it any more.
      const read = await readPage(path);
      if (!late()) show(read);
    } catch (e) {
      console.warn('[pageScan]', e);
      if (!late()) show(null);
    }
  }

  function update(change: Partial<FoundPage>) {
    setAdded(false);
    setStep(now =>
      now.kind === 'found'
        ? {
            ...now,
            pages: now.pages.map((p, i) =>
              i === side ? { ...p, ...change } : p,
            ),
          }
        : now,
    );
  }

  /** Done, Enter or the keyboard closing keeps the number typed; only Cancel doesn't. */
  function finish(keep: boolean) {
    // Also when Android's Back closed the keyboard, which leaves the cursor in the field.
    Keyboard.dismiss();
    if (typing === null) return;
    setTyping(null);
    const value = Number(typing);
    if (keep && value > 0) update({ number: Math.min(max, value) });
  }
  const finishNow = useRef(finish);
  finishNow.current = finish;
  useEffect(() => {
    const sub = Keyboard.addListener('keyboardDidHide', () =>
      finishNow.current(true),
    );
    return () => sub.remove();
  }, []);

  const leaveNow = useRef(leave);
  leaveNow.current = leave;
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      leaveNow.current();
      return true;
    });
    return () => sub.remove();
  }, []);

  /** One save at a time, so a second tap never keeps it twice. */
  async function save(work: () => Promise<string | null>, kept: string) {
    if (saving.current) return;
    saving.current = true;
    try {
      const problem = await work();
      setError(problem);
      if (problem) return;
      haptics.logged();
      setSaid(kept);
      // Only the cursor is left, so the same words aren't kept twice.
      const end = Math.max(range.start, range.end);
      field.current?.setSelection?.(end, end);
      setRange({ start: end, end });
    } catch (e) {
      console.warn('[pageScan]', e);
      setError("That didn't save. Try again.");
    } finally {
      saving.current = false;
    }
  }

  const keepQuote = () =>
    save(async () => {
      const problem = await useQuotes
        .getState()
        .add(
          request.bookId,
          { text: quote, page: page?.number ?? null },
          totalPages,
        );
      return problem ? quoteErrorText(problem, totalPages) : null;
    }, 'Quote kept');

  const keepPicked = (thenLookUp: boolean) =>
    save(async () => {
      if (!word) return "That isn't a word.";
      const problem = await keepWord(
        request.bookId,
        word,
        page?.number ?? null,
        totalPages,
      );
      if (problem) return wordErrorText(problem, totalPages);
      if (thenLookUp) await lookUp(word).catch(() => {});
      return null;
    }, 'Word kept');

  /** Puts the page in the copy. From inside the copy the scanner then closes on it. */
  async function addToCopy(content: Omit<NewPage, 'page'>) {
    // Made in the copy, it is a draft until the reader says where it goes, the last thing asked.
    const number = page?.number ?? (request.toCopy ? FRONT_PAGE : null);
    if (number === null) throw new Error('A page needs its number');
    const made = await useBookPages.getState().add(request.bookId, {
      ...content,
      page: number,
      ...(request.toCopy ? { draft: true } : {}),
    });
    haptics.logged();
    setShot(null);
    setAdded(true);
    if (request.toCopy) {
      const { toCopy } = request;
      leave(() => toCopy(made));
    } else setSaid('Added to your copy');
  }
  function askHow() {
    const number = page?.number ?? null;
    Keyboard.dismiss();
    if (number === null && !request.toCopy) {
      setError('Set the page number first.');
      return;
    }
    setError(null);
    const text = (page?.text ?? '').trim();
    const failed = (e: unknown) => {
      console.warn('[pageScan]', e);
      setError("That didn't save. Try again.");
    };
    const asText = {
      title: 'As text',
      Icon: TextIcon,
      onPress: () => {
        addToCopy({ kind: 'printed', text: text.slice(0, LONGEST_TEXT) }).catch(
          failed,
        );
      },
    };
    // The words were asked for there; Photo of a page is beside it.
    if (request.toCopy) return asText.onPress();
    const photo = taken.current;
    const asPhoto = photo && {
      title: 'As a photo',
      Icon: PhotoIcon,
      onPress: () => {
        try {
          setShot(pageShot(photo));
        } catch (e) {
          failed(e);
        }
      },
    };
    ask({
      title: `Add page ${number} to your copy`,
      top: book ? bookTop(book) : undefined,
      message: asPhoto
        ? 'Text can be edited and highlighted. A photo is kept on your phone only if you choose it here.'
        : 'It can be edited and highlighted there.',
      action: asText,
      more: asPhoto ? [asPhoto] : [],
    });
  }

  function done() {
    const number = page?.number ?? null;
    leave(() => {
      if (number !== null) request.onNumber?.(number);
    });
  }
  const typeIt = request.onType ? () => leave(() => request.onType?.()) : null;

  if (!book) return null;

  const title = total ? 'Scan the last page' : 'Scan a page';
  const number = page?.number ?? null;

  return (
    <EdgeBack
      onBack={() => leave()}
      // Log reading's disc rolls away under it first.
      entering={FadeIn.delay(request.overLog ? duration.standard : 0).duration(
        duration.quick,
      )}
      exiting={FadeOut.duration(duration.quick)}
      style={[styles.page, { paddingTop: insets.top }]}
      accessibilityViewIsModal
      onAccessibilityEscape={() => leave()}
      testID="scan-page"
    >
      <View style={styles.bar}>
        <View style={styles.barButton}>
          <BackButton onPress={() => leave()} />
        </View>
        <Text
          style={styles.title}
          accessibilityRole="header"
          numberOfLines={1}
          maxFontSizeMultiplier={1.4}
        >
          {title}
        </Text>
        {pages && !total ? (
          <BarButton label="Done" strong onPress={done} />
        ) : (
          <View style={styles.barButton} />
        )}
      </View>

      {step.kind === 'looking' ||
      step.kind === 'taking' ||
      step.kind === 'failed' ? (
        <Aim
          running={running}
          taking={step.kind === 'taking'}
          total={total}
          failed={step.kind === 'failed' ? step.text : null}
          onTake={take}
          onAgain={() => setStep({ kind: 'looking' })}
          onType={typeIt}
          onSample={() => {
            const sample = pagesOf(SAMPLE_PAGE).map(inReadingOrder);
            show({ pages: sample, aimed: aimedAt(sample) });
          }}
        />
      ) : step.kind === 'reading' ? (
        <Reading />
      ) : (
        <>
          <KeyboardAwareScrollView
            style={styles.flex}
            contentContainerStyle={styles.found}
            keyboardShouldPersistTaps="always"
            bottomOffset={TEXT_BAR + spacing.md}
          >
            {step.pages.length > 1 ? (
              <SegmentedControl
                options={[
                  { value: '0', label: 'Left page' },
                  { value: '1', label: 'Right page' },
                ]}
                value={String(side)}
                onChange={next => {
                  if (typing !== null) return;
                  // The other page's field takes this one's place, cursor and all.
                  Keyboard.dismiss();
                  setWriting(false);
                  setSide(Number(next));
                  setRange(NO_RANGE);
                  setError(null);
                }}
              />
            ) : null}
            {total ? (
              <View style={styles.last}>
                <Text style={styles.small}>Last page</Text>
                <Text style={styles.big}>{number ?? '?'}</Text>
                <Text style={[styles.small, styles.centred]}>
                  Is this the last numbered page? Turn the dial if it isn't.
                </Text>
              </View>
            ) : (
              <PageText
                key={side}
                ref={field}
                value={page?.text ?? ''}
                onChangeText={text => {
                  setError(null);
                  update({ text });
                }}
                onSelect={next => {
                  setRange(next);
                  if (next.start !== next.end) {
                    setSaid(null);
                    setError(null);
                  }
                }}
                onFocus={() => setWriting(true)}
                onBlur={() => {
                  setWriting(false);
                  setRange(NO_RANGE);
                }}
              />
            )}
          </KeyboardAwareScrollView>
          {error && !writing ? (
            <Text style={styles.error} accessibilityLiveRegion="polite">
              {error}
            </Text>
          ) : null}
          {owned && !total && !leaving && !writing && typing === null ? (
            <View style={styles.copy}>
              <Button
                title={added ? 'In your copy' : 'Add to your copy'}
                disabled={added}
                compact
                onPress={askHow}
              />
            </View>
          ) : null}
          <PageDial
            shown={!leaving}
            onGone={() => after.current()}
            value={number ?? waits}
            none={number === null}
            max={max}
            unit={total ? 'pages' : totalPages > 0 ? `of ${totalPages}` : null}
            typing={
              typing === null
                ? null
                : {
                    text: typing,
                    onChangeText: text =>
                      setTyping(text.replace(/[^0-9]/g, '')),
                    onSubmit: () => finish(true),
                  }
            }
            sinks={writing}
            onChange={value => {
              setError(null);
              update({ number: value });
            }}
            onType={() => {
              haptics.choose();
              setSaid(null);
              setTyping(number === null ? '' : String(number));
            }}
          >
            {total ? (
              <>
                <Half>
                  <Button title="Scan again" variant="plain" onPress={again} />
                </Half>
                <Half>
                  <Button
                    title={number === null ? 'Use' : `Use ${number}`}
                    disabled={number === null}
                    onPress={done}
                  />
                </Half>
              </>
            ) : said ? (
              <Half>
                <Button title={said} disabled onPress={() => {}} />
              </Half>
            ) : quote === '' ? (
              <Text style={styles.how}>{HOW}</Text>
            ) : (
              // For a keyboard that isn't on the screen: the row over it doesn't show.
              <PickedActions
                word={word}
                onQuote={keepQuote}
                onWord={keepPicked}
              />
            )}
          </PageDial>
          {typing !== null ? (
            <KeyboardStickyView
              style={styles.sticky}
              offset={{ closed: KEYBOARD_BAR, opened: 0 }}
            >
              <View style={styles.keyboardBar}>
                <BarButton label="Cancel" onPress={() => finish(false)} />
                <Text style={styles.small}>Page</Text>
                <BarButton label="Done" strong onPress={() => finish(true)} />
              </View>
            </KeyboardStickyView>
          ) : writing ? (
            <KeyboardStickyView
              style={styles.sticky}
              offset={{ closed: TEXT_BAR, opened: 0 }}
            >
              <TextBar
                says={
                  error ??
                  said ??
                  (quote === '' ? 'Select words to keep them' : null)
                }
                wrong={error !== null}
                onHide={() => finish(true)}
              >
                <PickedActions
                  word={word}
                  compact
                  onQuote={keepQuote}
                  onWord={keepPicked}
                />
              </TextBar>
            </KeyboardStickyView>
          ) : null}
        </>
      )}
      {shot && (
        <PagePhoto
          shot={shot}
          onKeep={photo => addToCopy({ kind: 'photo', photo })}
          onBack={() => setShot(null)}
        />
      )}
      {sheet}
    </EdgeBack>
  );
}

function Half({ children }: { children: React.ReactNode }) {
  return <View style={halfStyle.half}>{children}</View>;
}
const halfStyle = StyleSheet.create({ half: { flex: 1 } });

function BarButton({
  label,
  strong = false,
  onPress,
}: {
  label: string;
  strong?: boolean;
  onPress: () => void;
}) {
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      hitSlop={8}
      onPress={onPress}
      style={[styles.barButton, strong && styles.barEnd]}
    >
      <Text
        style={[styles.action, strong && styles.strong]}
        maxFontSizeMultiplier={1.4}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/** The camera, with a frame a page's shape, and the box that says what to do or what went wrong. */
function Aim({
  running,
  taking,
  total,
  failed,
  onTake,
  onAgain,
  onType,
  onSample,
}: {
  running: boolean;
  /** A photo is being taken: the camera stays, and the shutter waits. */
  taking: boolean;
  total: boolean;
  failed: string | null;
  onTake: (output: CameraPhotoOutput) => Promise<void>;
  onAgain: () => void;
  /** Type it in, where there is a field for it. */
  onType: (() => void) | null;
  onSample: () => void;
}) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [room, setRoom] = useState({ width: 0, height: 0 });
  // A JPEG, which both readers open; no smaller than a page's print needs.
  const output = usePhotoOutput({ containerFormat: 'jpeg' });
  const height = Math.min(
    room.height - 2 * spacing.md,
    (Math.min(room.width, width) - 2 * spacing.lg) / PAGE_SHAPE,
  );
  return (
    <CameraAccess
      why="Stoddle uses the camera to read a page's number, quotes and words. The photo is read on your phone, then deleted, unless you add it to your copy."
      closeUp
      extra={
        <>
          {onType ? (
            <Button title="Type it in" variant="plain" onPress={onType} />
          ) : null}
          {__DEV__ ? (
            <Button title="Sample page" variant="plain" onPress={onSample} />
          ) : null}
        </>
      }
    >
      {device => (
        <View
          style={[styles.aim, { paddingBottom: insets.bottom + spacing.md }]}
        >
          <View
            style={styles.card}
            onLayout={event => {
              const { width: w, height: h } = event.nativeEvent.layout;
              setRoom({ width: w, height: h });
            }}
          >
            <ScanCamera
              device={device}
              outputs={[output]}
              running={running}
              closeUp
            />
            <View style={styles.overlay} pointerEvents="none">
              {height > 0 ? (
                <View
                  style={[styles.frame, { height, width: height * PAGE_SHAPE }]}
                />
              ) : null}
            </View>
          </View>
          <View style={styles.box}>
            <View style={styles.said} accessibilityLiveRegion="polite">
              <View style={[styles.mark, failed !== null && styles.badMark]} />
              <View style={styles.flex}>
                <Text style={styles.headline}>
                  {failed ??
                    (total
                      ? 'Fit the last numbered page in the frame'
                      : 'Fit one page in the frame')}
                </Text>
                {failed ? (
                  <Text style={styles.small}>
                    Try laying the page flatter, or turn on the light.
                  </Text>
                ) : null}
              </View>
            </View>
            {failed ? (
              <View style={styles.pair}>
                {onType ? (
                  <Half>
                    <Button
                      title="Type it in"
                      variant="plain"
                      onPress={onType}
                    />
                  </Half>
                ) : null}
                <Half>
                  <Button title="Try again" onPress={onAgain} />
                </Half>
              </View>
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Take the photo"
                accessibilityState={{ disabled: !running || taking }}
                disabled={!running || taking}
                onPress={() => {
                  onTake(output).catch(() => {});
                }}
                style={styles.shutter}
              >
                {({ pressed }) => (
                  <View style={[styles.button, pressed && styles.pressed]} />
                )}
              </Pressable>
            )}
          </View>
        </View>
      )}
    </CameraAccess>
  );
}

const ROWS = Array.from({ length: 14 }, (_, i) => i);

function Reading() {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const [width, setWidth] = useState(0);
  return (
    <View style={[styles.aim, { paddingBottom: insets.bottom + spacing.md }]}>
      <View
        style={styles.leaf}
        onLayout={event =>
          setWidth(event.nativeEvent.layout.width - 2 * spacing.lg)
        }
      >
        {width > 0
          ? ROWS.map(i => (
              <Skeleton
                key={i}
                width={i % 4 === 3 ? width * 0.6 : width}
                height={spacing.sm}
              />
            ))
          : null}
      </View>
      <View style={styles.box} accessibilityLiveRegion="polite">
        <View style={styles.said}>
          <View style={[styles.mark, styles.busyMark]} />
          <View style={styles.flex}>
            <Text style={styles.headline}>Reading the page…</Text>
            <Text style={styles.small}>
              On your phone. The photo is deleted, unless you add it to your
              copy.
            </Text>
          </View>
        </View>
      </View>
    </View>
  );
}

const useStyles = makeStyles((colors, type, fonts) => ({
  page: { ...StyleSheet.absoluteFill, backgroundColor: colors.paper },
  flex: { flex: 1 },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: sizes.minTap,
    paddingHorizontal: spacing.md,
    gap: spacing.sm,
  },
  barButton: {
    minWidth: 64,
    minHeight: sizes.minTap,
    justifyContent: 'center',
  },
  barEnd: { alignItems: 'flex-end' },
  action: { ...type.body, color: colors.buckram },
  strong: { fontFamily: fonts.semiBold },
  title: {
    ...type.headline,
    color: colors.ink,
    flex: 1,
    textAlign: 'center',
  },
  aim: { flex: 1, padding: spacing.md, gap: spacing.md },
  card: {
    flex: 1,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.cameraBackdrop,
  },
  overlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  frame: {
    borderRadius: radius.md,
    borderWidth: 3,
    borderColor: colors.onCamera,
  },
  box: {
    backgroundColor: colors.leaf,
    borderRadius: radius.md,
    padding: spacing.card,
    gap: spacing.row,
  },
  said: { flexDirection: 'row', gap: spacing.sm },
  mark: {
    width: spacing.sm,
    height: spacing.sm,
    borderRadius: radius.capsule,
    marginTop: spacing.sm,
    backgroundColor: colors.faded,
  },
  badMark: { backgroundColor: colors.danger },
  busyMark: { backgroundColor: colors.buckram },
  headline: { ...type.headline, color: colors.ink },
  small: { ...type.footnote, color: colors.faded },
  centred: { textAlign: 'center' },
  how: {
    ...type.subhead,
    color: colors.faded,
    flex: 1,
    textAlign: 'center',
  },
  pair: { flexDirection: 'row', gap: spacing.sm },
  /** A ring round the button, as on a camera. */
  shutter: {
    alignSelf: 'center',
    width: sizes.dial + 12,
    height: sizes.dial + 12,
    borderRadius: radius.capsule,
    borderWidth: 3,
    borderColor: colors.buckram,
    padding: 3,
  },
  button: {
    flex: 1,
    borderRadius: radius.capsule,
    backgroundColor: colors.buckram,
  },
  pressed: { backgroundColor: colors.buckramPressed },
  leaf: {
    flex: 1,
    backgroundColor: colors.leaf,
    borderRadius: radius.md,
    padding: spacing.lg,
    gap: spacing.md,
    overflow: 'hidden',
  },
  found: { padding: spacing.md, gap: spacing.row },
  last: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xl },
  big: { ...type.title1, color: colors.ink },
  copy: { alignItems: 'center', paddingVertical: spacing.sm },
  error: {
    ...type.footnote,
    color: colors.danger,
    textAlign: 'center',
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
  },
  sticky: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  keyboardBar: {
    height: KEYBOARD_BAR,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    backgroundColor: colors.rule,
  },
}));
