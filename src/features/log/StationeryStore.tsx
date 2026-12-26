// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Things to stick on a page (1.2, F24; the user's design, 2026-12-25). They come in two packages: a
 * snap pouch of sticky notes and page tabs, and a see-through bag of paper strips. A package turns
 * with a finger and opens with a tap; its colours come out over it, and the one in front is given
 * back. Whoever opened the store puts it on the page and keeps it.
 *
 * Nothing is drawn while nothing moves. With Reduce Motion a package is open or closed at once.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  BackHandler,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import type { AccessibilityActionEvent } from 'react-native';
import {
  Canvas,
  Picture,
  Skia,
  createPicture,
} from '@shopify/react-native-skia';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import {
  ReduceMotion,
  useAnimatedReaction,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import { PACKAGE_MS } from '../../domain/motionValues';
import {
  STEP,
  STORE,
  packageSpot,
  stationerySpot,
  restsOn,
  spotTapped,
} from '../../domain/stationeryStore';
import {
  FINISHES,
  FINISH_NAMES,
  NOTE_SHAPES,
  NOTE_SHAPE_IDS,
  STATIONERY_COLOURS,
  STATIONERY_NAMES,
  STATIONERY_PACKAGES,
  inFinish,
} from '../../domain/stationery';
import type {
  Finish,
  NoteShape,
  Stationery,
  StationeryKind,
} from '../../domain/stationery';
import { EdgeSwipeView, edgeRefs, useEdgeSwipe } from '../../ui/EdgeSwipe';
import { BackBar } from '../../ui/BackButton';
import { Button } from '../../ui/Button';
import { haptics } from '../../ui/haptics';
import { ease, motionTiming } from '../../ui/motion';
import { drawStore } from '../../ui/stationeryScene';
import { makeStationerySkin, stationeryLook } from '../../ui/stationerySkin';
import { SegmentedControl } from '../../ui/SegmentedControl';
import { makeStyles, radius, sizes, spacing, useColors } from '../../ui/theme';

const DRAG_FROM = 6;
/** A package and what comes out of it, as they are tapped, in the stage's points. */
const PACKAGE_SIZE = { width: 130, height: 140 };
const PIECE_SIZE = { width: 90, height: 110 };
/** Below this, a tap on the stage is on the open package. */
const OPEN_FROM = 50;

/**
 * The room for everything under the stage when all of it shows: shapes, name, two rows of choices
 * and the button. It is kept whatever shows, so the package never moves when something goes.
 */
const footHeight = (fontScale: number) =>
  sizes.minTap +
  40 * fontScale +
  2 * Math.max(36, 18 * fontScale + 4) +
  Math.max(sizes.button, 22 * fontScale) +
  4 * spacing.row +
  spacing.md;

const itemOf = (
  kind: StationeryKind,
  i: number,
  shape: NoteShape,
): Stationery => {
  const colour = STATIONERY_COLOURS[i].id;
  return kind === 'note' ? { kind, colour, shape } : { kind, colour };
};

export function StationeryStore({
  first = 0,
  onPick,
  onClose,
}: {
  /** The package in front as it opens. */
  first?: number;
  onPick: (item: Stationery) => void;
  onClose: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  const reduceMotion = useReducedMotion();

  const [front, setFront] = useState(first);
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<StationeryKind>('note');
  const [shape, setShape] = useState<NoteShape>('square');
  const [colour, setColour] = useState(0);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const shown = STATIONERY_PACKAGES[front];

  const packageAt = useSharedValue(first);
  const colourAt = useSharedValue(0);
  const stage = useSharedValue(0);
  const dragFrom = useSharedValue(0);

  const skin = useMemo(makeStationerySkin, []);
  const looks = useMemo(
    () =>
      STATIONERY_COLOURS.map((_, i) => stationeryLook(itemOf(kind, i, shape))),
    [kind, shape],
  );
  const page = useMemo(
    () => Array.from(Skia.Color(colors.paper)),
    [colors.paper],
  );
  const { width, height } = size;
  const scale = Math.min(width / STORE.width, height / STORE.height);

  const picture = useDerivedValue(() => {
    const view = {
      packageAt: packageAt.value,
      chosen: front,
      stage: stage.value,
      colourAt: colourAt.value,
      looks,
      page,
    };
    return createPicture(
      canvas => {
        'worklet';
        canvas.translate(width / 2, height / 2);
        canvas.scale(scale, scale);
        drawStore(canvas, skin, view);
      },
      { width, height },
    );
  }, [front, looks, page, skin, width, height, scale]);

  // The colour in front is felt and named as it passes.
  useAnimatedReaction(
    () => Math.round(colourAt.value),
    (now, before) => {
      if (before !== null && now !== before) scheduleOnRN(setColour, now);
    },
  );
  const fresh = useRef(true);
  useEffect(() => {
    if (fresh.current) fresh.current = false;
    else haptics.tick();
  }, [colour]);

  const settle = motionTiming('standard', 'out', reduceMotion);
  const slide = { duration: 0, reduceMotion: ReduceMotion.Never };
  const moves = reduceMotion ? slide : settle;
  const opens = reduceMotion
    ? slide
    : {
        duration: PACKAGE_MS,
        easing: ease.inOut,
        reduceMotion: ReduceMotion.Never,
      };

  function bringPackage(i: number) {
    if (i !== front) haptics.shelf();
    setFront(i);
    packageAt.value = withTiming(i, moves);
  }
  function bringColour(i: number) {
    colourAt.value = withTiming(i, moves);
  }
  function openPackage() {
    haptics.open();
    if (!shown.kinds.includes(kind)) setKind(shown.kinds[0]);
    setOpen(true);
    stage.value = withTiming(1, opens);
    AccessibilityInfo.announceForAccessibility(`${shown.name} opened`);
  }
  function back() {
    if (!open) return onClose();
    haptics.cancel();
    setOpen(false);
    stage.value = withTiming(0, opens);
  }
  const backNow = useRef(back);
  backNow.current = back;
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      backNow.current();
      return true;
    });
    return () => sub.remove();
  }, []);

  function letGo(at: number) {
    if (open) bringColour(at);
    else bringPackage(at);
  }
  function tapped(x: number, y: number) {
    if (open) {
      const spots = looks.map((_, i) => stationerySpot(i, colour, 1, kind));
      const i = spotTapped(spots, PIECE_SIZE, x, y);
      if (i >= 0) bringColour(i);
      else if (y > OPEN_FROM) back();
      return;
    }
    const spots = STATIONERY_PACKAGES.map((_, i) =>
      packageSpot(i, front, 0, front),
    );
    const i = spotTapped(spots, PACKAGE_SIZE, x, y);
    if (i === front) openPackage();
    else if (i >= 0) bringPackage(i);
  }

  const last = (open ? STATIONERY_COLOURS : STATIONERY_PACKAGES).length - 1;
  const step = (open ? STEP.pieces : STEP.packages) * scale;
  const edge = useEdgeSwipe({
    left: true,
    onSwipe: back,
    after: 'return',
    testID: 'stationery-store',
  });
  const pan = Gesture.Pan()
    .requireExternalGestureToFail(...edgeRefs(edge.gestures))
    .activeOffsetX([-DRAG_FROM, DRAG_FROM])
    .maxPointers(1)
    .onStart(() => {
      dragFrom.value = open ? colourAt.value : packageAt.value;
    })
    .onUpdate(event => {
      const to = dragFrom.value - event.translationX / step;
      // It gives a little at either end.
      const held = Math.max(-0.3, Math.min(last + 0.3, to));
      if (open) colourAt.value = Math.max(0, Math.min(last, held));
      else packageAt.value = held;
    })
    .onEnd(event => {
      const at = open ? colourAt.value : packageAt.value;
      scheduleOnRN(letGo, restsOn(at, -event.velocityX / step, last + 1));
    });
  const tap = Gesture.Tap().onEnd(event => {
    scheduleOnRN(
      tapped,
      (event.x - width / 2) / scale,
      (event.y - height / 2) / scale,
    );
  });

  const { name, finish } = STATIONERY_COLOURS[colour];
  function onAction({ nativeEvent }: AccessibilityActionEvent) {
    if (nativeEvent.actionName === 'activate') {
      if (!open) openPackage();
      return;
    }
    const by = nativeEvent.actionName === 'increment' ? 1 : -1;
    const to = (open ? colour : front) + by;
    if (to >= 0 && to <= last) letGo(to);
  }

  return (
    <EdgeSwipeView
      style={[StyleSheet.absoluteFill, styles.page]}
      edge={edge}
      accessibilityViewIsModal
      onAccessibilityEscape={back}
      testID="stationery-store"
    >
      <BackBar top={insets.top} onPress={back} />
      <GestureDetector gesture={Gesture.Exclusive(pan, tap)}>
        <View
          style={styles.stage}
          collapsable={false}
          onLayout={({ nativeEvent: { layout } }) =>
            setSize({ width: layout.width, height: layout.height })
          }
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={open ? STATIONERY_NAMES[kind] : 'Packages'}
          accessibilityValue={{
            text: open ? name : `${shown.name}, ${shown.holds}`,
          }}
          accessibilityActions={[
            { name: 'increment' },
            { name: 'decrement' },
            ...(open ? [] : [{ name: 'activate', label: 'Open' }]),
          ]}
          onAccessibilityAction={onAction}
          testID="stationery-stage"
        >
          {width > 0 && (
            <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
              <Picture picture={picture} />
            </Canvas>
          )}
        </View>
      </GestureDetector>
      <View
        testID="stationery-foot"
        style={[
          styles.foot,
          {
            minHeight: footHeight(fontScale) + insets.bottom,
            paddingBottom: insets.bottom + spacing.md,
          },
        ]}
      >
        {open && kind === 'note' && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.shapes}
            contentContainerStyle={styles.shapesIn}
          >
            {NOTE_SHAPE_IDS.map(id => (
              <Pressable
                key={id}
                accessibilityRole="button"
                accessibilityLabel={NOTE_SHAPES[id].name}
                accessibilityState={{ selected: id === shape }}
                onPress={() => {
                  haptics.choose();
                  setShape(id);
                }}
                style={[styles.shape, id === shape && styles.chosen]}
              >
                <Svg
                  width={sizes.rowIcon}
                  height={sizes.rowIcon}
                  viewBox="-0.05 -0.05 1.1 1.1"
                >
                  <Path
                    d={NOTE_SHAPES[id].path}
                    fill={id === shape ? colors.buckram : colors.faded}
                  />
                </Svg>
              </Pressable>
            ))}
          </ScrollView>
        )}
        <View style={styles.words}>
          <Text style={styles.name} accessibilityRole="header">
            {open ? name : shown.name}
          </Text>
          <Text style={styles.holds}>
            {open ? STATIONERY_NAMES[kind] : shown.holds}
          </Text>
        </View>
        {open && (
          <>
            {shown.kinds.length > 1 && (
              <SegmentedControl
                options={shown.kinds.map(value => ({
                  value,
                  label: STATIONERY_NAMES[value],
                }))}
                value={kind}
                onChange={setKind}
              />
            )}
            <SegmentedControl<Finish>
              options={FINISHES.map(value => ({
                value,
                label: FINISH_NAMES[value],
              }))}
              value={finish}
              onChange={to => {
                colourAt.value = inFinish(colour, to);
              }}
            />
          </>
        )}
        <Button
          title={open ? 'Add to page' : 'Open'}
          onPress={() =>
            open ? onPick(itemOf(kind, colour, shape)) : openPackage()
          }
        />
      </View>
    </EdgeSwipeView>
  );
}

const useStyles = makeStyles((colors, type) => ({
  page: { zIndex: 4, backgroundColor: colors.paper },
  stage: { flex: 1 },
  foot: {
    justifyContent: 'flex-end',
    paddingHorizontal: spacing.md,
    gap: spacing.row,
  },
  words: { alignItems: 'center' },
  name: { ...type.headline, color: colors.ink, textAlign: 'center' },
  holds: { ...type.footnote, color: colors.faded, textAlign: 'center' },
  shapes: { flexGrow: 0, marginHorizontal: -spacing.md },
  shapesIn: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  shape: {
    width: sizes.minTap,
    height: sizes.minTap,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.capsule,
  },
  chosen: { backgroundColor: colors.buckramSoft },
}));
