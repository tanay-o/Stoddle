// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Your copy as the book it is (1.2, F27): its front, spine, back and page edges, thicker with more
 * pages and more worn with its condition. It rests turned so the spine shows; a sideways drag turns
 * it, a tap opens your copy's page, and a tap on the page edges opens the book. The shape is `domain/book3d`, what covers it `bookSkin`, and every frame is
 * drawn on the UI thread. Until it is ready, or if it can't be drawn, the flat cover (`children`)
 * stands in its place.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Canvas, Picture, createPicture } from '@shopify/react-native-skia';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import {
  cancelAnimation,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withDecay,
  withTiming,
} from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import {
  BOOK,
  asTurned,
  drawOrder,
  partTapped,
  tiltAt,
} from '../domain/book3d';
import type { BookPose } from '../domain/book3d';
import type { BookTab } from '../domain/bookTabs';
import type { CopyCondition } from '../domain/bookCopy';
import { NO_WORDS } from '../domain/backWords';
import type { BackWords } from '../domain/backWords';
import { bookShape } from '../domain/bookBox';
import type { Box } from '../domain/bookBox';
import type { PrintedSize } from '../domain/editionFacts';
import { pictureShape } from '../domain/pictureShape';
import { edgeRefs, useWaitForEdges } from './EdgeSwipe';
import { drawBook, tabMeshes } from './bookMesh';
import type { BookParts } from './bookMesh';
import { keptParts, partsFor } from './bookPartsKept';
import { coverBox } from './coverBox';
import { motionTiming } from './motion';
import { book3dRoom } from './theme';
import { holdGesture } from './holdGesture';

/** Degrees for each point dragged: across the cover is half a turn. */
const PER_POINT = 0.9;
/** A sideways drag is the book's before the carousel round it takes it; an upright one scrolls. */
const DRAG_FROM = 6;
const SCROLL_FROM = 12;

const SIDES = [
  { name: 'spine', label: 'Turn to spine', shown: 'Spine', turn: 70 },
  { name: 'back', label: 'Turn to back', shown: 'Back', turn: 152 },
  { name: 'front', label: 'Turn to front', shown: 'Front', turn: BOOK.rest },
];

/** How the closed book lies on its canvas when turned by `turn` degrees. */
const poseAt = (turn: number, box: Box): BookPose => {
  'worklet';
  const scale = box.height / BOOK.height;
  return {
    turn,
    tilt: tiltAt(turn),
    scale,
    x: box.width / 2 + book3dRoom.x,
    y: box.height / 2 + book3dRoom.y,
    wide: box.width / (BOOK.width * scale),
  };
};

/** The book as it was when its pages were opened. */
export interface OpenedFrom {
  parts: BookParts;
  /** Degrees, from -180 to 180. */
  turn: number;
  /** How large it is: 1 for an ordinary book. */
  scale: number;
}

const NO_TABS: readonly BookTab[] = [];

export function Book3D({
  title,
  author,
  front,
  spine,
  back,
  pages,
  printed,
  words = NO_WORDS,
  condition,
  seed,
  pickFor = null,
  ready = true,
  onCover,
  onPages,
  onHold,
  away = false,
  tabs = NO_TABS,
  turned,
  onDrawn,
  opener,
  hint,
  children,
}: {
  title: string;
  author: string;
  /** The copy's sides, `data:` URIs; a side with no photo is drawn. */
  front: string;
  spine: string | null;
  back: string | null;
  /** The book's page count, for how thick it is. */
  pages: number;
  /** Its printed size, when it is known: it has the shape and size of its flat cover. */
  printed?: PrintedSize | null;
  /** What its back says while it isn't photographed (2026-12-30). */
  words?: BackWords;
  condition: CopyCondition | null;
  /** The book's own, so its wear is always the same: its id. */
  seed: string;
  /** Whom a Stoddle pick is for, on its back ('' without a name); null for any other book. */
  pickFor?: string | null;
  /** False while the cover flies into place, so nothing is painted under it. */
  ready?: boolean;
  onCover: (from: OpenedFrom) => void;
  /** Its page edges were tapped: the book opens. */
  onPages?: (from: OpenedFrom) => void;
  /** It was held: its Edit menu opens. Left out for a book that isn't on your shelf yet. */
  onHold?: () => void;
  /** Lifted off the page, while it is open over it. */
  away?: boolean;
  /** What sticks out of its pages. */
  tabs?: readonly BookTab[];
  /** How far it is turned, when the page round it needs to know: for its flight. */
  turned?: SharedValue<number>;
  /** It can be seen now. The page round it brings it in, so it doesn't turn to rest by itself. */
  onDrawn?: () => void;
  /** Filled with how the book lies now, for a button on the page that opens it; null until drawn. */
  opener?: React.RefObject<(() => OpenedFrom | null) | null>;
  hint?: string;
  /** The flat cover. */
  children: React.ReactNode;
}) {
  const reduceMotion = useReducedMotion();
  const shape = useMemo(
    () => bookShape(printed, pictureShape(front)),
    [printed, front],
  );
  const box = useMemo(
    () => coverBox('large', front, printed),
    [front, printed],
  );
  const canvasSize = useMemo(
    () => ({
      width: box.width + book3dRoom.x * 2,
      height: box.height + book3dRoom.y * 2,
    }),
    [box],
  );
  const look = useMemo(
    () => ({
      title,
      author,
      front,
      spine,
      back,
      pages,
      wide: shape.wide,
      thick: shape.thick,
      condition,
      seed,
      pickFor,
      genre: words.genre,
      about: words.about,
      publisher: words.publisher,
      isbn: words.isbn,
    }),
    [
      title,
      author,
      front,
      spine,
      back,
      pages,
      shape.wide,
      shape.thick,
      condition,
      seed,
      pickFor,
      words.genre,
      words.about,
      words.publisher,
      words.isbn,
    ],
  );
  const [parts, setParts] = useState<BookParts | null>(() => keptParts(look));
  const stuck = useMemo(() => tabMeshes(tabs), [tabs]);
  const ownTurn = useSharedValue(0);
  const turn = turned ?? ownTurn;
  const dragFrom = useSharedValue(0);
  const [shown, setShown] = useState('Front');

  useEffect(() => {
    if (!ready) return;
    try {
      setParts(partsFor(look));
    } catch (error) {
      console.warn('[book3d]', error);
      setParts(null);
    }
  }, [ready, look]);

  // A flat cover lands flat, and turns to show its spine; one that flew in 3D is turned already.
  const drawn = parts !== null;
  const onDrawnRef = useRef(onDrawn);
  onDrawnRef.current = onDrawn;
  useEffect(() => {
    if (!drawn) return;
    if (onDrawnRef.current) onDrawnRef.current();
    else
      turn.value = withTiming(
        BOOK.rest,
        motionTiming('standard', 'inOut', reduceMotion),
      );
  }, [drawn, turn, reduceMotion]);

  const picture = useDerivedValue(() => {
    const pose = poseAt(turn.value, box);
    return createPicture(canvas => {
      'worklet';
      if (parts) drawBook(canvas, parts, pose, 0, drawOrder(0), stuck);
    }, canvasSize);
  }, [parts, stuck, box, canvasSize]);

  const scale = box.height / BOOK.height;
  useEffect(() => {
    if (!opener) return;
    opener.current = () =>
      parts ? { parts, turn: asTurned(turn.value), scale } : null;
    return () => {
      opener.current = null;
    };
  }, [opener, parts, turn, scale]);

  const edges = useWaitForEdges();
  if (!drawn) return <>{children}</>;

  const asItLies = (at: number): OpenedFrom => ({
    parts,
    turn: asTurned(at),
    scale,
  });
  const openPages = (at: number) => onPages?.(asItLies(at));
  const openCover = (at: number) => onCover(asItLies(at));
  const turnTo = (name: string) => {
    if (name === 'longpress') {
      onHold?.();
      return;
    }
    if (name === 'pages') {
      openPages(turn.value);
      return;
    }
    const side = SIDES.find(s => s.name === name);
    if (!side) return;
    setShown(side.shown);
    turn.value = withTiming(
      side.turn,
      motionTiming('standard', 'inOut', reduceMotion),
    );
  };
  const pan = Gesture.Pan()
    .requireExternalGestureToFail(...edgeRefs(edges))
    .activeOffsetX([-DRAG_FROM, DRAG_FROM])
    .failOffsetY([-SCROLL_FROM, SCROLL_FROM])
    .onStart(() => {
      cancelAnimation(turn);
      dragFrom.value = turn.value;
    })
    .onUpdate(event => {
      turn.value = dragFrom.value + event.translationX * PER_POINT;
    })
    .onEnd(event => {
      if (!reduceMotion)
        turn.value = withDecay({
          velocity: event.velocityX * PER_POINT,
          deceleration: 0.994,
        });
    });
  const opens = onPages !== undefined;
  const held = holdGesture(() => onHold?.());
  const tap = Gesture.Tap().onEnd(event => {
    const part = opens
      ? partTapped(
          parts.model,
          poseAt(turn.value, box),
          event.x + book3dRoom.x,
          event.y + book3dRoom.y,
        )
      : 'cover';
    if (part === 'pages') scheduleOnRN(openPages, turn.value);
    else scheduleOnRN(openCover, turn.value);
  });

  return (
    <GestureDetector
      gesture={
        onHold ? Gesture.Exclusive(pan, held, tap) : Gesture.Exclusive(pan, tap)
      }
    >
      <View
        testID="book-3d"
        style={box}
        accessible
        accessibilityRole="imagebutton"
        accessibilityLabel={`${title}, cover`}
        accessibilityHint={hint}
        accessibilityValue={{ text: shown }}
        accessibilityActions={[
          ...SIDES.map(({ name, label }) => ({ name, label })),
          ...(opens ? [{ name: 'pages', label: 'Open the pages' }] : []),
          ...(onHold ? [{ name: 'longpress', label: 'Actions' }] : []),
        ]}
        onAccessibilityAction={event => turnTo(event.nativeEvent.actionName)}
        onAccessibilityTap={() => openCover(turn.value)}
      >
        <Canvas
          style={[styles.canvas, canvasSize, away && styles.away]}
          pointerEvents="none"
        >
          <Picture picture={picture} />
        </Canvas>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  away: { opacity: 0 },
  canvas: {
    position: 'absolute',
    left: -book3dRoom.x,
    top: -book3dRoom.y,
  },
});
