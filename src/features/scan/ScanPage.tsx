// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Scanning a page (1.1, F12; user's design 2026-12-20). One photo, read on the phone and deleted at
 * once, gives the page's number on a dial, its lines to tap for a quote, and its words. Nothing is
 * kept without a tap. It opens over whatever asked (`stores/pageScan`), Log reading included, whose
 * timer goes on. Closing it, or putting the app away while it reads, drops what comes late.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePhotoOutput } from 'react-native-vision-camera';
import type { CameraPhotoOutput } from 'react-native-vision-camera';

import {
  aimedAt,
  inReadingOrder,
  pageNumberOf,
  pagesOf,
  printedWords,
  quoteOf,
  readable,
  runAt,
  withWord,
  wordsOf,
} from '../../domain/pageText';
import { SAMPLE_PAGE } from '../../domain/samplePage';
import { photoPath, readPage } from '../../native/pageText';
import type { ReadPages } from '../../native/pageText';
import { useLibrary } from '../../stores/library';
import { usePageScan } from '../../stores/pageScan';
import type { PageScanRequest } from '../../stores/pageScan';
import { useQuotes } from '../../stores/quotes';
import { BackButton } from '../../ui/BackButton';
import { Button } from '../../ui/Button';
import { haptics } from '../../ui/haptics';
import { duration } from '../../ui/motion';
import { SegmentedControl } from '../../ui/SegmentedControl';
import { Skeleton } from '../../ui/Skeleton';
import { makeStyles, radius, sizes, spacing } from '../../ui/theme';
import { keepWord } from '../log/keepWord';
import { quoteErrorText } from '../log/QuotesSection';
import { lookUp, wordErrorText } from '../log/WordsSection';
import { KEYBOARD_BAR, PageDial } from './PageDial';
import { PageLines, PageWords } from './PageText';
import { CameraAccess, ScanCamera } from './ScanCamera';

/** The camera starts once the page has faded in, and Log reading's disc has rolled away. */
const CAMERA_AFTER_MS = 450;
/** How long the button says a quote or a word is kept. */
const SAID_MS = 1500;
/** The dial's end when the book's page count isn't known. */
const LONGEST_BOOK = 4000;
/** A page is about this wide for its height. */
const PAGE_SHAPE = 0.68;

interface FoundPage {
  lines: string[];
  number: number | null;
}
type Step =
  | { kind: 'looking' }
  /** The camera stays until the photo is in hand: Android's drops it once the camera goes. */
  | { kind: 'taking' }
  | { kind: 'reading' }
  | { kind: 'failed'; text: string }
  | { kind: 'found'; pages: FoundPage[] };
type Editing =
  | { what: 'lines'; from: number; to: number; focus: number; draft: string[] }
  | { what: 'word'; draft: string }
  | { what: 'number'; draft: string };
type Mode = 'quote' | 'word';

const NOTHING: ReadonlySet<number> = new Set();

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
  const [mode, setMode] = useState<Mode>(request.mode ?? 'quote');
  const [chosen, setChosen] = useState(NOTHING);
  const [tapped, setTapped] = useState(0);
  const [word, setWord] = useState<number | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  /** Run once the dial has rolled away. */
  const after = useRef<() => void>(() => {});
  /** Only the newest photo may answer. */
  const turn = useRef(0);
  const saving = useRef(false);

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
  const lines = useMemo(() => page?.lines ?? [], [page]);
  const words = useMemo(() => printedWords(lines), [lines]);
  const run = runAt(chosen, tapped);
  const waits = Math.min(max, Math.max(1, total ? 1 : request.page));

  /** Leaves once the dial, if it is up, has rolled away. */
  function leave(then: () => void = () => {}) {
    if (leaving) return;
    turn.current++;
    setEditing(null);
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
    choose(NOTHING, null);
    setError(null);
    setStep({
      kind: 'found',
      pages: read.pages.map(found => ({
        lines: found.map(l => l.text),
        number: pageNumberOf(found, total ? 0 : totalPages),
      })),
    });
  }

  async function take(output: CameraPhotoOutput) {
    if (step.kind === 'taking') return;
    const mine = ++turn.current;
    const late = () => mine !== turn.current;
    haptics.choose();
    setStep({ kind: 'taking' });
    try {
      const path = await photoPath();
      if (late()) return;
      if (!path) throw new Error('No place for the photo');
      const photo = await output.capturePhoto({ flashMode: 'off' }, {});
      try {
        if (late()) return;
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

  function choose(lineSet: ReadonlySet<number>, wordAt: number | null) {
    setChosen(lineSet);
    setWord(wordAt);
    setError(null);
  }

  function update(change: Partial<FoundPage>) {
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

  /** Done, Enter or the keyboard closing keeps what was typed; only Cancel doesn't. */
  function finish(keep: boolean) {
    if (!editing) return;
    setEditing(null);
    Keyboard.dismiss();
    if (!keep) return;
    if (editing.what === 'number') {
      const value = Number(editing.draft);
      if (value > 0) update({ number: Math.min(max, value) });
    } else if (editing.what === 'word') {
      const target = word === null ? undefined : words[word];
      if (target) update({ lines: withWord(lines, target, editing.draft) });
    } else {
      const typed = editing.draft.map(l => l.trim());
      const kept = typed.filter(l => l !== '');
      if (kept.length === 0) return;
      const gone = typed.length - kept.length;
      update({
        lines: [
          ...lines.slice(0, editing.from),
          ...kept,
          ...lines.slice(editing.to + 1),
        ],
      });
      setChosen(
        new Set(
          [...chosen]
            .filter(i => i <= editing.to - gone || i > editing.to)
            .map(i => (i > editing.to ? i - gone : i)),
        ),
      );
      setTapped(editing.from);
    }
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

  function edit(next: Editing) {
    haptics.choose();
    setSaid(null);
    setEditing(next);
  }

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
      setChosen(NOTHING);
      setWord(null);
    } catch (e) {
      console.warn('[pageScan]', e);
      setError('Unable to save it. Try again.');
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
          { text: quoteOf(lines, chosen), page: page?.number ?? null },
          totalPages,
        );
      return problem ? quoteErrorText(problem, totalPages) : null;
    }, 'Quote kept');

  const picked =
    word === null ? null : wordsOf(words[word]?.text ?? '')[0] ?? null;
  const keepPicked = (thenLookUp: boolean) =>
    save(async () => {
      if (!picked) return 'That isn’t a word.';
      const problem = await keepWord(
        request.bookId,
        picked,
        page?.number ?? null,
        totalPages,
      );
      if (problem) return wordErrorText(problem, totalPages);
      if (thenLookUp) await lookUp(picked).catch(() => {});
      return null;
    }, 'Word kept');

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
    <Animated.View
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
            bottomOffset={KEYBOARD_BAR + spacing.md}
          >
            {step.pages.length > 1 ? (
              <SegmentedControl
                options={[
                  { value: '0', label: 'Left page' },
                  { value: '1', label: 'Right page' },
                ]}
                value={String(side)}
                onChange={next => {
                  if (editing) return;
                  setSide(Number(next));
                  choose(NOTHING, null);
                }}
              />
            ) : null}
            {total ? (
              <View style={styles.last}>
                <Text style={styles.small}>Last page</Text>
                <Text style={styles.big}>{number ?? '?'}</Text>
                <Text style={[styles.small, styles.centred]}>
                  Check this is the last numbered page. Turn the dial if it
                  isn’t.
                </Text>
              </View>
            ) : (
              <>
                <SegmentedControl
                  options={[
                    { value: 'quote', label: 'Quote' },
                    { value: 'word', label: 'Words' },
                  ]}
                  value={mode}
                  onChange={next => {
                    if (editing) return;
                    setMode(next);
                    choose(NOTHING, null);
                  }}
                />
                {mode === 'quote' ? (
                  <PageLines
                    key={side}
                    lines={lines}
                    chosen={chosen}
                    run={
                      editing?.what === 'lines'
                        ? [editing.from, editing.to]
                        : run
                    }
                    editing={editing?.what === 'lines' ? editing : null}
                    onTap={i => {
                      haptics.tick();
                      const next = new Set(chosen);
                      if (next.has(i)) next.delete(i);
                      else next.add(i);
                      setSaid(null);
                      choose(next, null);
                      // Untapped, Edit moves to the last line still chosen.
                      setTapped(next.has(i) ? i : Math.max(-1, ...next));
                    }}
                    onEdit={() => {
                      if (!run) return;
                      const [from, to] = run;
                      edit({
                        what: 'lines',
                        from,
                        to,
                        focus: tapped,
                        draft: lines.slice(from, to + 1),
                      });
                    }}
                    onChangeLine={(i, text) =>
                      setEditing(now =>
                        now?.what === 'lines'
                          ? {
                              ...now,
                              draft: now.draft.map((l, at) =>
                                at === i ? text : l,
                              ),
                            }
                          : now,
                      )
                    }
                    onSubmit={() => finish(true)}
                  />
                ) : (
                  <PageWords
                    key={side}
                    words={words}
                    chosen={word}
                    editing={editing?.what === 'word' ? editing.draft : null}
                    onTap={i => {
                      haptics.tick();
                      setSaid(null);
                      choose(NOTHING, i);
                    }}
                    onEdit={() =>
                      word !== null &&
                      edit({ what: 'word', draft: words[word]?.text ?? '' })
                    }
                    onChangeText={draft => setEditing({ what: 'word', draft })}
                    onSubmit={() => finish(true)}
                  />
                )}
              </>
            )}
          </KeyboardAwareScrollView>
          {error ? (
            <Text style={styles.error} accessibilityLiveRegion="polite">
              {error}
            </Text>
          ) : null}
          <PageDial
            shown={!leaving}
            onGone={() => after.current()}
            value={number ?? waits}
            none={number === null}
            max={max}
            unit={total ? 'pages' : totalPages > 0 ? `of ${totalPages}` : null}
            typing={
              editing?.what === 'number'
                ? {
                    text: editing.draft,
                    onChangeText: text =>
                      setEditing({
                        what: 'number',
                        draft: text.replace(/[^0-9]/g, ''),
                      }),
                    onSubmit: () => finish(true),
                  }
                : null
            }
            sinks={editing !== null && editing.what !== 'number'}
            onChange={value => {
              setError(null);
              update({ number: value });
            }}
            onType={() =>
              edit({
                what: 'number',
                draft: number === null ? '' : String(number),
              })
            }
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
            ) : mode === 'quote' ? (
              <Half>
                <Button
                  title={
                    chosen.size === 0
                      ? 'Tap the lines to keep'
                      : `Keep Quote · ${chosen.size} ${
                          chosen.size === 1 ? 'line' : 'lines'
                        }`
                  }
                  disabled={chosen.size === 0}
                  onPress={keepQuote}
                />
              </Half>
            ) : word === null ? (
              <Half>
                <Button title="Tap a word" disabled onPress={() => {}} />
              </Half>
            ) : (
              <>
                <Half>
                  <Button
                    title="Save Word"
                    variant="plain"
                    onPress={() => keepPicked(false)}
                  />
                </Half>
                <Half>
                  <Button title="Look Up" onPress={() => keepPicked(true)} />
                </Half>
              </>
            )}
          </PageDial>
          {editing ? (
            <KeyboardStickyView
              style={styles.sticky}
              offset={{ closed: KEYBOARD_BAR, opened: 0 }}
            >
              <View style={styles.keyboardBar}>
                <BarButton label="Cancel" onPress={() => finish(false)} />
                <Text style={styles.small}>
                  {editing.what === 'number'
                    ? 'Page'
                    : editing.what === 'word'
                    ? 'Edit word'
                    : 'Edit text'}
                </Text>
                <BarButton label="Done" strong onPress={() => finish(true)} />
              </View>
            </KeyboardStickyView>
          ) : null}
        </>
      )}
    </Animated.View>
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
      why="Stoddle uses the camera to read a page's number, quotes and words. The photo is read on this phone and deleted."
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
                    Lay the page flatter, or turn on the light.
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
              On this phone. The photo is deleted straight after.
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
