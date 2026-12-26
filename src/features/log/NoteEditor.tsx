// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A sticky note being written on (1.2, F24; the user's design, 2026-12-26). It grows from its place on
 * the page to fill the screen, is typed and drawn on, and goes back with the tick. Its words shrink to
 * fit, and nothing goes past its shape. Everything is told as it is changed, so Back loses nothing.
 */
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  BackHandler,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { Canvas, Picture, createPicture } from '@shopify/react-native-skia';
import { KeyboardStickyView } from 'react-native-keyboard-controller';
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { NOTE_GROWS_MS } from '../../domain/motionValues';
import {
  NOTE_LETTERS,
  NOTE_ROOM,
  STUCK_SIZE,
  fitsNote,
  written,
} from '../../domain/stuck';
import type { StuckNote } from '../../domain/stuck';
import { EdgeBack } from '../../ui/EdgeSwipe';
import { NOTE_LINE, noteWordSize, noteWords } from '../../ui/bookPages';
import { ease } from '../../ui/motion';
import { PageField } from '../../ui/PageField';
import type { FieldState, PageFieldHandle } from '../../ui/PageField';
import { drawStationery } from '../../ui/stationeryScene';
import { stationeryLook } from '../../ui/stationerySkin';
import { makeStyles, sizes, spacing } from '../../ui/theme';
import { DrawHere, Drawing } from './DrawOnPage';
import { DrawTools } from './DrawTools';
import { MakingBar } from './MakingBar';
import { RoundButton } from './RoundButton';
import { useStrokes } from './useStrokes';

/** The most of the screen's height it takes, so the keyboard and the tools fit under it. */
const TALL = 0.36;

export function NoteEditor({
  note,
  from,
  onChange,
  onDone,
}: {
  note: StuckNote;
  /** Where its middle is on the screen, and how wide it is there. */
  from: { x: number; y: number; width: number };
  /** The note with what is on it now, at every letter and stroke. */
  onChange: (note: StuckNote) => void;
  onDone: () => void;
}) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const window = useWindowDimensions();
  const { shape } = note.item;

  const wide = Math.min(
    window.width - spacing.lg * 2,
    (window.height * TALL * NOTE_ROOM.width) / NOTE_ROOM.height,
  );
  const scale = wide / NOTE_ROOM.width;
  const tall = NOTE_ROOM.height * scale;
  const top = insets.top + sizes.minTap + spacing.lg;

  const field = useRef<PageFieldHandle>(null);
  const [state, setState] = useState<FieldState | null>(null);
  const [text, setText] = useState(note.text ?? '');
  const [strokes, setStrokes] = useState(note.drawing ?? []);
  // A note that has only a drawing opens to be drawn on.
  const [typing, setTyping] = useState(!note.drawing || Boolean(note.text));
  const drawing = useStrokes(
    strokes,
    next => {
      setStrokes(next);
      onChange(written(note, { text, drawing: next }));
    },
    NOTE_ROOM,
  );
  const letters = useMemo(() => noteWordSize(text, shape), [text, shape]);
  const words = noteWords(shape);

  const grown = useSharedValue(reduceMotion ? 1 : 0);
  const grow = useCallback(
    (to: 0 | 1, then?: () => void) => {
      if (reduceMotion) return then?.();
      grown.value = withTiming(
        to,
        {
          duration: NOTE_GROWS_MS,
          easing: ease.inOut,
          reduceMotion: ReduceMotion.Never,
        },
        () => {
          if (then) scheduleOnRN(then);
        },
      );
    },
    [grown, reduceMotion],
  );
  // An empty note is ready to type on once it is there.
  const [empty] = useState(!note.text && !note.drawing);
  useEffect(() => {
    grow(1, empty ? () => field.current?.focus() : undefined);
  }, [grow, empty]);
  const leaving = useRef(false);
  function leave() {
    if (leaving.current) return;
    leaving.current = true;
    field.current?.blur();
    grow(0, onDone);
  }
  const leaveNow = useRef(leave);
  leaveNow.current = leave;
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      leaveNow.current();
      return true;
    });
    return () => sub.remove();
  }, []);

  const growing = useAnimatedStyle(() => {
    const left = 1 - grown.value;
    return {
      transform: [
        { translateX: left * (from.x - window.width / 2) },
        { translateY: left * (from.y - top - tall / 2) },
        { scale: 1 + left * (from.width / wide - 1) },
      ],
    };
  });
  const showing = useAnimatedStyle(() => ({ opacity: grown.value }));

  const picture = useMemo(() => {
    const look = stationeryLook(note.item);
    return createPicture(
      canvas =>
        drawStationery(canvas, look, {
          x: wide / 2,
          y: tall / 2,
          scale: wide / look.piece.width,
        }),
      { width: wide, height: tall },
    );
  }, [note.item, wide, tall]);

  const said =
    text.length > NOTE_LETTERS
      ? `A note holds ${NOTE_LETTERS} letters. The rest won't be kept.`
      : drawing.full
      ? 'This note is full. Rub something out first.'
      : null;
  const tools = (
    <DrawTools
      held={drawing.held}
      onHold={held => {
        field.current?.blur();
        setTyping(false);
        drawing.setHeld(held);
      }}
      typing={typing}
      onType={() => {
        setTyping(true);
        field.current?.focus();
      }}
    />
  );
  const tick = <RoundButton sign="tick" label="Done" onPress={leave} />;

  return (
    <EdgeBack
      onBack={leave}
      after="return"
      style={[StyleSheet.absoluteFill, styles.all]}
      accessibilityViewIsModal
      onAccessibilityEscape={leave}
      testID="note-editor"
    >
      <Animated.View style={[StyleSheet.absoluteFill, styles.paper, showing]} />
      <Animated.View style={[{ paddingTop: insets.top }, showing]}>
        <MakingBar
          title="Sticky note"
          onBack={leave}
          undoes={
            typing
              ? {
                  undo: () => field.current?.undo(),
                  redo: () => field.current?.redo(),
                  canUndo: state?.canUndo ?? false,
                  canRedo: state?.canRedo ?? false,
                }
              : drawing
          }
        />
      </Animated.View>
      <Animated.View
        style={[
          styles.note,
          { top, left: (window.width - wide) / 2, width: wide, height: tall },
          growing,
        ]}
      >
        <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
          <Picture picture={picture} />
        </Canvas>
        <View
          style={[
            styles.words,
            {
              left: words.x * scale,
              top: words.y * scale,
              width: words.width * scale,
              height: words.height * scale,
            },
          ]}
          pointerEvents={typing ? 'auto' : 'none'}
        >
          <PageField
            ref={field}
            style={StyleSheet.absoluteFill}
            text={note.text ?? ''}
            label="Sticky note"
            hand="written"
            size={letters * scale}
            lineHeight={letters * NOTE_LINE * scale}
            actions={NO_ACTIONS}
            onChange={next => {
              setText(next);
              onChange(
                written(note, { text: fitsNote(next), drawing: strokes }),
              );
            }}
            onState={setState}
          />
        </View>
        <Drawing
          strokes={strokes}
          tool={drawing.ink}
          live={drawing.live}
          scale={scale}
          room={NOTE_ROOM}
          note={shape}
        />
        {!typing && (
          <DrawHere
            label="Sticky note"
            live={drawing.live}
            scale={scale}
            erasing={drawing.ink === null}
            onDrawn={drawing.drawn}
          />
        )}
      </Animated.View>
      <Animated.View style={[styles.rest, { top: top + tall }, showing]}>
        <Text style={styles.said} accessibilityLiveRegion="polite">
          {said}
        </Text>
        <KeyboardStickyView
          offset={{ closed: 0, opened: insets.bottom }}
          style={[
            typing ? styles.row : styles.column,
            { paddingBottom: insets.bottom + spacing.md },
          ]}
        >
          {tools}
          {tick}
        </KeyboardStickyView>
      </Animated.View>
    </EdgeBack>
  );
}

const NO_ACTIONS: { id: string; title: string }[] = [];
/** How large a note is on a page `scale` times its own points. */
export const noteWide = (scale: number) => STUCK_SIZE.note.width * scale;

const useStyles = makeStyles((colors, type) => ({
  all: { zIndex: 3 },
  paper: { backgroundColor: colors.paper },
  note: { position: 'absolute', zIndex: 1 },
  words: { position: 'absolute' },
  rest: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'space-between',
  },
  said: {
    ...type.subhead,
    color: colors.faded,
    textAlign: 'center',
    marginTop: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  // Beside each other while typing, so they fit over the keyboard.
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
  },
  column: { alignItems: 'center', gap: spacing.md },
}));
