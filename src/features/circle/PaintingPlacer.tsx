// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Where the circle's painting sits (0.11.1, at the user's request): a preview of each place it
 * shows, Reading now on Log, the circle's card and the chat's header, picked with a segmented
 * control. Drag the painting in a preview to place it there; Centre puts it back. The place is
 * saved when the finger lifts, and the whole circle sees it.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Svg, { Path } from 'react-native-svg';

import {
  CENTRE,
  PAINTING_VIEWS,
  PAINTING_VIEW_LABELS,
  dragFocus,
  withFocus,
} from '../../domain/paintingPlace';
import type {
  Focus,
  PaintingPlace,
  PaintingView,
} from '../../domain/paintingPlace';
import { bendPath } from '../../domain/shelf';
import { backgroundSize } from '../../ui/circleBackgrounds';
import { haptics } from '../../ui/haptics';
import { PaintingBackdrop } from '../../ui/PaintingBackdrop';
import { SegmentedControl } from '../../ui/SegmentedControl';
import {
  coverSizes,
  fonts,
  makeStyles,
  painting,
  radius,
  shelfBend,
  spacing,
  useColors,
} from '../../ui/theme';

export function PaintingPlacer({
  id,
  name,
  place,
  onPlace,
}: {
  /** The painting, by number. */
  id: number;
  /** The circle's name, as its card and chat show it. */
  name: string;
  place: PaintingPlace;
  onPlace: (place: PaintingPlace) => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const [view, setView] = useState<PaintingView>('reading');
  /** The place as the finger moves it; the saved one otherwise. */
  const [draft, setDraft] = useState(place);
  const dragging = useRef(false);
  useEffect(() => {
    if (!dragging.current) setDraft(place);
  }, [place]);
  const [box, setBox] = useState({ width: 0, height: 0 });
  const start = useRef<Focus>(CENTRE);
  const focus = draft[view];
  const image = backgroundSize(id);

  const pan = Gesture.Pan()
    .withTestId('painting-drag')
    .runOnJS(true)
    .minDistance(4)
    .onStart(() => {
      dragging.current = true;
      start.current = draft[view];
    })
    .onUpdate(event => {
      setDraft(current =>
        withFocus(
          current,
          view,
          dragFocus(
            start.current,
            event.translationX,
            event.translationY,
            box,
            image,
          ),
        ),
      );
    })
    .onEnd(event => {
      dragging.current = false;
      haptics.choose();
      onPlace(
        withFocus(
          draft,
          view,
          dragFocus(
            start.current,
            event.translationX,
            event.translationY,
            box,
            image,
          ),
        ),
      );
    });

  const height = painting.preview[view];
  return (
    <View style={styles.wrap} testID="painting-placer">
      <SegmentedControl
        options={PAINTING_VIEWS.map(v => ({
          value: v,
          label: PAINTING_VIEW_LABELS[v],
        }))}
        value={view}
        onChange={setView}
      />
      <GestureDetector gesture={pan}>
        <View
          testID={`painting-preview-${view}`}
          accessible
          accessibilityLabel={`${PAINTING_VIEW_LABELS[view]} preview. Drag to place the painting.`}
          style={[
            styles.preview,
            { height },
            view === 'card' && styles.card,
            view === 'reading' && { backgroundColor: colors.paper },
          ]}
          onLayout={event => {
            const { width, height: h } = event.nativeEvent.layout;
            setBox({ width, height: h });
          }}
        >
          <PaintingBackdrop
            id={id}
            focus={focus}
            foot={view === 'reading' ? PREVIEW_FOOT : undefined}
            style={view === 'chat' && styles.chatFaint}
          />
          {view === 'card' && (
            <View style={[StyleSheet.absoluteFill, styles.cardShade]} />
          )}
          <Mock view={view} name={name} width={box.width} />
        </View>
      </GestureDetector>
      <View style={styles.foot}>
        <Text style={styles.hint}>Drag the painting to place it.</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Centre the painting in ${PAINTING_VIEW_LABELS[view]}`}
          hitSlop={spacing.sm}
          onPress={() => {
            haptics.choose();
            const next = withFocus(draft, view, CENTRE);
            setDraft(next);
            onPlace(next);
          }}
        >
          <Text style={styles.link}>Centre</Text>
        </Pressable>
      </View>
    </View>
  );
}

/** The preview's bend, half the size of Reading now's, over the `spacing.xs` under it. */
const PREVIEW_FOOT = {
  rise: shelfBend.height / 2 + spacing.xs - 1,
  dip: shelfBend.dip / 2,
};

/** What lies over the painting in each place, drawn plainly so the painting reads. */
function Mock({
  view,
  name,
  width,
}: {
  view: PaintingView;
  name: string;
  width: number;
}) {
  const styles = useStyles();
  const colors = useColors();
  if (view === 'card')
    return (
      <Text style={styles.cardName} numberOfLines={1}>
        {name}
      </Text>
    );
  if (view === 'chat')
    return (
      <View style={styles.chatLines}>
        <View style={[styles.line, styles.lineLong]} />
        <View style={[styles.line, styles.lineShort]} />
      </View>
    );
  const cover = {
    width: coverSizes.shelf.width / 2,
    height: coverSizes.shelf.height / 2,
  };
  return (
    <View style={styles.reading} pointerEvents="none">
      <Text style={styles.readingHead}>Reading now</Text>
      <View style={styles.covers}>
        <View style={[styles.cover, styles.coverSide, cover]} />
        <View style={[styles.cover, cover]} />
        <View style={[styles.cover, styles.coverSide, cover]} />
      </View>
      {width > 0 ? (
        <Svg width={width} height={shelfBend.height / 2}>
          <Path
            d={bendPath(width, 1, PREVIEW_FOOT.dip)}
            stroke={colors.rule}
            strokeWidth={1}
            fill="none"
          />
        </Svg>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  wrap: { gap: spacing.sm, padding: spacing.sm },
  preview: {
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: colors.leaf,
    justifyContent: 'flex-end',
  },
  card: { borderRadius: radius.lg },
  cardShade: { backgroundColor: colors.scrim },
  cardName: {
    ...type.title3,
    fontFamily: fonts.semiBold,
    color: colors.giltBright,
    padding: spacing.md,
  },
  chatFaint: { opacity: 0.22 },
  chatLines: { padding: spacing.md, gap: spacing.xs },
  line: { height: 8, borderRadius: 4, backgroundColor: colors.rule },
  lineLong: { width: '70%' },
  lineShort: { width: '40%' },
  reading: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: spacing.xs,
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: spacing.sm,
  },
  readingHead: {
    ...type.footnote,
    color: colors.faded,
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.md,
  },
  covers: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  cover: { borderRadius: radius.sm, backgroundColor: colors.ink, opacity: 0.7 },
  coverSide: { transform: [{ scale: 0.85 }], opacity: 0.45 },
  foot: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  hint: { ...type.footnote, color: colors.faded },
  link: { ...type.footnote, color: colors.buckram },
}));
