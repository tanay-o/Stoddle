// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Scanning a book's barcode (1.1). A small camera card, and under it a box that always says what is
 * happening: looking, what stands in the way, the ISBN, finding the book, or what went wrong. The
 * mist behind the dial takes the same state's colour (`domain/scanState`).
 *
 * A book found goes to its own page (`ScannedBookScreen`); one that isn't fills the add-book form. When the phone is online, the app sends the ISBN to Open
 * Library, then fetches the cover too, as Settings says: after asking (the default, where Always
 * Allow stops the asking), always, or never. With lookups off, or if you say no, you fill the book
 * in yourself. Type it in is always there.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { ComponentRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import Animated, { FadeIn } from 'react-native-reanimated';

import { LIBRARY_NAMES, sourceOf } from '../../domain/otherLibraries';
import { bookLookup } from '../../data/bookLookup';
import {
  lookingHint,
  mistFor,
  see,
  startLooking,
} from '../../domain/scanState';
import type { LookingHint, ScanStage } from '../../domain/scanState';
import { useScanMist } from '../../stores/scanMist';
import { Button } from '../../ui/Button';
import { Skeleton } from '../../ui/Skeleton';
import { useDialInset } from '../../ui/dialInset';
import { haptics } from '../../ui/haptics';
import { measureInWindow } from '../../ui/measure';
import {
  allowTitle,
  LOOKUPS_OFF,
  OTHERS_TOO,
  lookupFailureText,
  offlineText,
  toldOfOthers,
  useLookupConsent,
} from '../lookupConsent';
import { makeStyles, radius, sizes, spacing } from '../../ui/theme';
import { CameraAccess, ScanCamera, useScreenCamera } from '../scan/ScanCamera';
import { useQrOutput } from '../scan/qrOutput';
import type { ScanFrame } from '../scan/qrOutput';
import { printedIsbn } from './AddBookScreen';
import { photographCover } from '../scan/openBookPhoto';
import { afterScan } from './afterScan';
import { CoverCheck } from './CoverCheck';
import type { BookDraft, LogParams } from './LogNavigator';

type Props = NativeStackScreenProps<LogParams, 'ScanBook'>;

type Step =
  | { kind: 'looking'; hint: LookingHint }
  /** Read; checking whether the phone is online. */
  | { kind: 'read'; isbn: string }
  | { kind: 'ask'; isbn: string }
  | { kind: 'finding'; isbn: string }
  /** `allowed`: the reader already said yes, so trying again doesn't ask. */
  | {
      kind: 'failed';
      isbn: string;
      text: string;
      allowed: boolean;
      /** Open Library answered that it doesn't know it, so asking again won't help. */
      unknown?: boolean;
    }
  /** Its front cover photographed, and the words on it checked (2026-12-30). */
  | { kind: 'cover'; isbn: string; image: string }
  | { kind: 'cameraError'; text: string };

const HINTS: Record<LookingHint, string> = {
  looking: 'Point at the barcode on the back',
  blurry: 'A bit blurry. Hold still.',
  dark: "It's dark here. Turn on the light.",
  stuck: "Can't read it yet. Move back a little.",
  notBook: "That barcode isn't a book's ISBN.",
};

const UNKNOWN = "Stoddle couldn't find this book.";

/** How often the hint is looked at again while nothing new is read. */
const HINT_EVERY_MS = 500;
const FRAME_BORDER = 3;
/** A book's shape, as wide as two thirds of its height. */
const SHAPE = { width: (sizes.scanCard * 2) / 3, height: sizes.scanCard };

export const LOOKUP_CONSENT = {
  title: allowTitle('look up this book online'),
  message:
    `To get its cover, details and editions, Stoddle sends Open Library its ISBN, then the ID Open Library has for it. ${OTHERS_TOO} Nothing else is sent.`,
};

export function ScanBookScreen({ navigation, route }: Props) {
  const lastShelf = route.params?.lastShelf;
  const fill = (draft: BookDraft) => {
    const { screen, params } = afterScan({
      ...draft,
      ...(lastShelf ? { lastShelf } : {}),
    });
    if (screen === 'ScannedBook') navigation.replace(screen, params);
    else navigation.replace(screen, params);
  };
  const [checking, setChecking] = useState(false);
  useEffect(() => {
    if (checking) navigation.setOptions({ title: 'Is this right?' });
  }, [navigation, checking]);
  return (
    <ScanBook
      onDraft={fill}
      onNoIsbn={() => fill({})}
      onChecking={setChecking}
    />
  );
}

/** The scanner and its lookup, handing on a draft: to the add form, or to lending. */
export function ScanBook({
  onDraft,
  onNoIsbn,
  onChecking,
  bare = false,
}: {
  onDraft: (draft: BookDraft) => void;
  /** Type it in before any ISBN was read; without it, the button waits for one. */
  onNoIsbn?: () => void;
  /** The words read from a cover are being checked, or not any more. */
  onChecking?: (checking: boolean) => void;
  /**
   * In setup (1.2): no dial or mist, the camera fills its room with the hint over it, and the page
   * round it has the ways past.
   */
  bare?: boolean;
}) {
  const styles = useStyles();
  const dialPad = useDialInset();
  const consent = useLookupConsent();
  const { focused, running } = useScreenCamera();
  const [step, setStep] = useState<Step>({ kind: 'looking', hint: 'looking' });
  const sight = useRef(startLooking(Date.now()));
  /** Only the newest lookup may answer: typing it in or leaving makes the others late. */
  const turn = useRef(0);
  /** An ISBN has been read: later frames say nothing. */
  const holding = useRef(false);

  const looking = step.kind === 'looking' || step.kind === 'cameraError';

  useEffect(
    () => () => {
      turn.current++;
    },
    [],
  );

  const hint = useCallback(() => {
    const next = lookingHint(sight.current, Date.now());
    setStep(now =>
      now.kind === 'looking' && now.hint !== next
        ? { kind: 'looking', hint: next }
        : now,
    );
  }, []);

  // With nothing read, time alone changes the hint.
  useEffect(() => {
    if (!looking || !running) return;
    sight.current = startLooking(Date.now());
    const timer = setInterval(hint, HINT_EVERY_MS);
    return () => clearInterval(timer);
  }, [looking, running, hint]);

  const onFrame = (frame: ScanFrame) => {
    if (holding.current) return;
    sight.current = see(sight.current, frame, Date.now());
    const { isbn } = sight.current;
    if (!isbn) {
      hint();
      return;
    }
    holding.current = true;
    haptics.choose();
    handle(isbn).catch(error => console.warn('[scan]', error));
  };
  const scanner = useQrOutput(
    onFrame,
    text => setStep({ kind: 'cameraError', text }),
    'isbn',
  );

  function leaveWith(draft: BookDraft) {
    turn.current++;
    onDraft(draft);
  }

  async function handle(isbn: string, allowed = false) {
    if (consent.choice === 'never') {
      leaveWith({ isbn, note: LOOKUPS_OFF });
      return;
    }
    const mine = ++turn.current;
    setStep({ kind: 'read', isbn });
    const online = await bookLookup()
      .online()
      .catch(() => false);
    if (mine !== turn.current) return;
    if (!online)
      setStep({ kind: 'failed', isbn, text: offlineText('fill'), allowed });
    else if (allowed || consent.choice === 'always') await lookUp(isbn);
    else setStep({ kind: 'ask', isbn });
  }

  async function lookUp(isbn: string) {
    const mine = ++turn.current;
    const failed = (text: string) =>
      setStep({ kind: 'failed', isbn, text, allowed: true });
    setStep({ kind: 'finding', isbn });
    try {
      const found = await bookLookup().find(isbn);
      if (mine !== turn.current) return;
      if (!found) {
        setStep({
          kind: 'failed',
          isbn,
          text: UNKNOWN,
          allowed: true,
          unknown: true,
        });
        return;
      }
      leaveWith({
        isbn,
        title: found.title,
        ...(found.author ? { author: found.author } : {}),
        ...(found.totalPages ? { totalPages: found.totalPages } : {}),
        ...(found.cover ? { cover: found.cover } : {}),
        ...(found.coverId ? { coverId: found.coverId } : {}),
        lookedUp: true,
        note: `Filled in from ${
          LIBRARY_NAMES[sourceOf(found) ?? 'openLibrary']
        }. Have a look before you add it.`,
      });
    } catch (error) {
      if (mine === turn.current) failed(lookupFailureText(error, 'fill'));
    }
  }

  /** Photographs the front cover; leaving without one changes nothing. */
  async function scanCover(isbn: string) {
    try {
      const image = await photographCover('camera', 0);
      if (image) setStep({ kind: 'cover', isbn, image });
    } catch (error) {
      console.warn('[scan]', error);
    }
  }

  const checking = step.kind === 'cover';
  useEffect(() => onChecking?.(checking), [checking, onChecking]);

  const stage: ScanStage =
    step.kind === 'looking'
      ? step.hint
      : step.kind === 'ask'
      ? 'read'
      : step.kind === 'cameraError'
      ? 'failed'
      : step.kind === 'cover'
      ? 'read'
      : step.kind;

  // The mist rises to just under the box, in the state's colour.
  const boxRef = useRef<ComponentRef<typeof View>>(null);
  const [boxEnd, setBoxEnd] = useState<number | null>(null);
  const tone = mistFor(stage);
  useEffect(() => {
    if (bare) return;
    if (focused && !checking) useScanMist.getState().show({ tone, top: boxEnd });
    else useScanMist.getState().clear();
  }, [bare, focused, checking, tone, boxEnd]);
  useEffect(() => () => useScanMist.getState().clear(), []);
  const placeMist = () => {
    measureInWindow(boxRef.current)
      .then(place => place && setBoxEnd(place.y + place.height))
      .catch(() => {});
  };

  function buttons() {
    switch (step.kind) {
      case 'looking':
      case 'cameraError':
        return onNoIsbn ? (
          <Button title="Type it in" variant="plain" onPress={onNoIsbn} />
        ) : null;
      case 'ask':
        return (
          <>
            <Button
              title="Allow once"
              onPress={() => {
                toldOfOthers();
                lookUp(step.isbn);
              }}
            />
            <Button
              title="Always allow"
              variant="plain"
              onPress={() => {
                toldOfOthers();
                consent.allowAlways();
                lookUp(step.isbn);
              }}
            />
            <Button
              title="Don't allow"
              variant="plain"
              onPress={() =>
                leaveWith({
                  isbn: step.isbn,
                  note: 'You can fill in the details yourself.',
                })
              }
            />
          </>
        );
      case 'read':
      case 'finding':
        return (
          <Button
            title="Type it in"
            variant="plain"
            onPress={() =>
              leaveWith({
                isbn: step.isbn,
                note: 'You can fill in the details yourself.',
              })
            }
          />
        );
      case 'failed':
        return (
          <>
            {step.unknown ? null : (
              <Button
                title="Try again"
                onPress={() => {
                  handle(step.isbn, step.allowed).catch(() => {});
                }}
              />
            )}
            <Button
              title="Scan the front cover"
              variant={step.unknown ? undefined : 'plain'}
              onPress={() => {
                scanCover(step.isbn);
              }}
            />
            <Button
              title="Type it in"
              variant="plain"
              onPress={() =>
                leaveWith({
                  isbn: step.isbn,
                  note: step.unknown
                    ? `${step.text} You can fill in the details yourself.`
                    : step.text,
                })
              }
            />
          </>
        );
    }
  }

  function words() {
    switch (step.kind) {
      case 'looking':
        return <Text style={styles.words}>{HINTS[step.hint]}</Text>;
      case 'read':
        return <Text style={styles.words}>ISBN {printedIsbn(step.isbn)}</Text>;
      case 'ask':
        return (
          <View style={styles.question}>
            <Text style={styles.words}>ISBN {printedIsbn(step.isbn)}</Text>
            <Text style={styles.words}>{LOOKUP_CONSENT.title}</Text>
            <Text style={styles.line}>{LOOKUP_CONSENT.message}</Text>
          </View>
        );
      case 'finding':
        return <Text style={styles.words}>Finding your book…</Text>;
      case 'failed':
        return (
          <View style={styles.question}>
            <Text style={styles.words}>{step.text}</Text>
            <Text style={styles.line}>
              {step.unknown
                ? 'Scan its front cover and Stoddle reads the title for you, or type it in.'
                : 'Or scan its front cover now: Stoddle reads the title on your phone.'}
            </Text>
          </View>
        );
      case 'cameraError':
        return <Text style={styles.words}>{step.text}</Text>;
      case 'cover':
        return null;
    }
  }

  if (step.kind === 'cover') {
    const { isbn, image } = step;
    return (
      <CoverCheck
        key={image}
        image={image}
        bottom={bare ? spacing.md : dialPad}
        onAgain={() => {
          scanCover(isbn);
        }}
        onDone={book =>
          leaveWith({
            isbn,
            ...book,
            cover: image,
            front: image,
            checked: true,
          })
        }
      />
    );
  }

  return (
    <CameraAccess
      why="Stoddle uses the camera to read a book's barcode. Nothing from the camera leaves your phone."
      closeUp
    >
      {device => (
        <View style={[styles.page, bare && styles.barePage]}>
          {looking ? (
            <View
              style={[styles.card, bare && styles.bareCard]}
              testID="scan-card"
            >
              <ScanCamera
                device={device}
                outputs={[scanner]}
                running={running}
                leaving={!focused}
                closeUp
              />
              <View style={styles.overlay} pointerEvents="none">
                <View style={styles.frame} />
              </View>
              {bare ? (
                <View
                  style={styles.over}
                  pointerEvents="none"
                  accessibilityLiveRegion="polite"
                >
                  <Text style={styles.overText} maxFontSizeMultiplier={1.4}>
                    {step.kind === 'cameraError'
                      ? step.text
                      : HINTS[step.kind === 'looking' ? step.hint : 'looking']}
                  </Text>
                </View>
              ) : null}
            </View>
          ) : (
            <Animated.View
              entering={FadeIn}
              style={styles.place}
              testID="scan-book-shape"
            >
              <Skeleton
                width={SHAPE.width}
                height={SHAPE.height}
                style={styles.shape}
              />
              <Text style={styles.shapeIsbn}>{printedIsbn(step.isbn)}</Text>
            </Animated.View>
          )}
          {bare && looking ? null : (
            <View
              ref={boxRef}
              onLayout={placeMist}
              collapsable={false}
              style={[styles.box, { marginBottom: bare ? 0 : dialPad }]}
            >
              <View style={styles.said} accessibilityLiveRegion="polite">
                <View style={[styles.mark, styles[`${tone}Mark`]]} />
                <View style={styles.saidWords}>{words()}</View>
              </View>
              {buttons()}
            </View>
          )}
        </View>
      )}
    </CameraAccess>
  );
}

const useStyles = makeStyles((colors, type) => ({
  page: {
    flex: 1,
    backgroundColor: colors.paper,
    padding: spacing.md,
    gap: spacing.md,
  },
  card: {
    flexGrow: 1,
    flexShrink: 1,
    maxHeight: sizes.scanCard,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.cameraBackdrop,
  },
  barePage: { paddingVertical: 0, paddingHorizontal: spacing.lg },
  bareCard: { maxHeight: undefined },
  over: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    // Clear of the light button at the right.
    paddingRight: sizes.minTap + spacing.md,
    paddingLeft: spacing.md,
    paddingVertical: spacing.md,
  },
  overText: { ...type.headline, color: colors.onCamera },
  overlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // A book's barcode is wide and short.
  frame: {
    width: sizes.scanFrame,
    height: sizes.scanFrame / 2,
    borderRadius: radius.md,
    borderWidth: FRAME_BORDER,
    borderColor: colors.onCamera,
  },
  place: {
    flexShrink: 1,
    maxHeight: sizes.scanCard,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  shape: { borderRadius: radius.sm },
  shapeIsbn: { ...type.footnote, color: colors.ink, position: 'absolute' },
  box: {
    backgroundColor: colors.leaf,
    borderRadius: radius.md,
    padding: spacing.card,
    gap: spacing.row,
  },
  said: { flexDirection: 'row', gap: spacing.sm },
  saidWords: { flex: 1 },
  question: { gap: spacing.sm },
  words: { ...type.headline, color: colors.ink },
  line: { ...type.subhead, color: colors.faded },
  mark: {
    width: spacing.sm,
    height: spacing.sm,
    borderRadius: radius.capsule,
    marginTop: spacing.sm,
  },
  normalMark: { backgroundColor: colors.faded },
  struggleMark: { backgroundColor: colors.warning },
  recoveredMark: { backgroundColor: colors.success },
  seekingMark: { backgroundColor: colors.buckram },
  alarmMark: { backgroundColor: colors.danger },
}));
