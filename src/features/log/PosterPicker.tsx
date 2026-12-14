// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The cover pull's posters (0.10.0): up to five sealed edition posters and the team's poster, side
 * by side in a row that scrolls sideways and snaps one poster to the middle, with the shelf's
 * haptic each time one arrives there. The poster in the middle rises to full size and shows three
 * facts under it: its year, its pages and the rarity it opens as. A tap on it chooses it; the
 * team's poster says "Coming soon" and can't be chosen. Posters stay sealed (foil, no picture):
 * a cover is only fetched once it is opened. Each is whole, with a rim, and nothing is laid over
 * it; the poster in the middle lights its rim and a soft glow behind it in its rarity's colour.
 */
import React, { useCallback, useRef, useState } from 'react';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedReaction,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { languageName } from '../../domain/bookLookup';
import { TIER_NAMES } from '../../domain/unlocks';
import type { PullChoice } from '../../domain/unlocks';
import { CoverGlow } from '../../ui/CoverGlow';
import { Foil } from '../../ui/Foil';
import { haptics } from '../../ui/haptics';
import { makeStyles, radius, spacing, useColors } from '../../ui/theme';
import { tierColor } from '../../ui/tiers';
import { CARD } from './LockedCard';

const SIDE_SCALE = 0.82;
/**
 * How far the row moves for one poster: half the middle poster, half a shrunk neighbour and a
 * clear gap between them, so five or six posters never touch (0.11.0; they overlapped before).
 */
const STEP = (CARD.width * (1 + SIDE_SCALE)) / 2 + spacing.lg;

/**
 * What a poster shows about its edition: year, pages and rarity always (a dash for what isn't
 * known), then publisher, language and ISBN when the edition gives them (0.11.0).
 */
export function posterFacts(
  choice: PullChoice,
): { label: string; value: string }[] {
  if (choice.kind === 'team')
    return [
      { label: 'Year', value: '—' },
      { label: 'Pages', value: '—' },
      { label: 'Rarity', value: 'Coming soon' },
    ];
  return [
    { label: 'Year', value: choice.year ? String(choice.year) : '—' },
    { label: 'Pages', value: choice.pages ? String(choice.pages) : '—' },
    { label: 'Rarity', value: TIER_NAMES[choice.tier] },
    ...(choice.publisher
      ? [{ label: 'Publisher', value: choice.publisher }]
      : []),
    ...(choice.language
      ? [{ label: 'Language', value: languageName(choice.language) }]
      : []),
    ...(choice.isbn ? [{ label: 'ISBN', value: choice.isbn }] : []),
  ];
}

export function PosterPicker({
  choices,
  onPick,
}: {
  choices: PullChoice[];
  /** The poster in the middle was tapped. Never the team's poster. */
  onPick: (choice: Extract<PullChoice, { kind: 'edition' }>) => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const { width } = useWindowDimensions();
  const x = useSharedValue(0);
  const [index, setIndex] = useState(0);
  const indexRef = useRef(0);
  const side = (width - STEP) / 2;

  const onScroll = useAnimatedScrollHandler(event => {
    x.value = event.contentOffset.x;
  });
  // Each poster that reaches the middle ticks, as on the shelves.
  const settle = useCallback((next: number) => {
    if (next === indexRef.current) return;
    indexRef.current = next;
    haptics.shelf();
    setIndex(next);
  }, []);

  useAnimatedReaction(
    () => Math.max(0, Math.min(choices.length - 1, Math.round(x.value / STEP))),
    (next, previous) => {
      if (previous !== null && next !== previous) scheduleOnRN(settle, next);
    },
    [choices.length],
  );

  const centred = choices[index];
  return (
    <View style={styles.box} testID="poster-picker">
      {centred?.kind === 'edition' ? (
        <View style={styles.glowSlot} pointerEvents="none">
          <CoverGlow
            key={centred.tier}
            binding={null}
            color={tierColor(colors, centred.tier)}
            width={CARD.width}
            height={CARD.height}
          />
        </View>
      ) : null}
      <Animated.ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={STEP}
        decelerationRate="fast"
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingHorizontal: side }}
        style={styles.row}
      >
        {choices.map((choice, i) => (
          <Poster
            key={choice.key}
            choice={choice}
            index={i}
            x={x}
            centred={i === index}
            rim={
              choice.kind === 'edition' && i === index
                ? tierColor(colors, choice.tier)
                : null
            }
            onPress={() => {
              if (i !== indexRef.current) return;
              if (choice.kind === 'team') {
                haptics.notEnough();
                return;
              }
              haptics.choose();
              onPick(choice);
            }}
          />
        ))}
      </Animated.ScrollView>
      {centred ? (
        <View style={styles.facts} accessibilityLiveRegion="polite">
          {posterFacts(centred).map(f => (
            <View key={f.label} style={styles.fact}>
              <Text style={styles.factLabel}>{f.label}</Text>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.7}
                style={[
                  styles.factValue,
                  f.label === 'Rarity' && centred.kind === 'edition'
                    ? { color: tierColor(colors, centred.tier) }
                    : null,
                ]}
              >
                {f.value}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
      <Text style={styles.hint}>
        {centred?.kind === 'team'
          ? 'A cover from the Stoddle team. Coming soon.'
          : 'Tap the poster in the middle to open it'}
      </Text>
    </View>
  );
}

function Poster({
  choice,
  index,
  x,
  centred,
  rim,
  onPress,
}: {
  choice: PullChoice;
  index: number;
  x: SharedValue<number>;
  centred: boolean;
  /** The rarity's colour for the rim of the poster in the middle; none for the rest. */
  rim: string | null;
  onPress: () => void;
}) {
  const styles = useStyles();
  const pose = useAnimatedStyle(() => {
    const d = index - x.value / STEP;
    return {
      transform: [
        {
          scale: interpolate(
            Math.abs(d),
            [0, 1],
            [1, SIDE_SCALE],
            Extrapolation.CLAMP,
          ),
        },
        {
          translateY: interpolate(
            Math.abs(d),
            [0, 1],
            [-spacing.md, spacing.sm],
            Extrapolation.CLAMP,
          ),
        },
      ],
      opacity: interpolate(Math.abs(d), [0, 2], [1, 0.5], Extrapolation.CLAMP),
    };
  });
  const team = choice.kind === 'team';
  return (
    <Animated.View style={[styles.slot, pose]}>
      <Pressable
        testID={`poster-${choice.key}`}
        accessibilityRole="button"
        accessibilityLabel={
          team
            ? 'A cover from the Stoddle team, coming soon'
            : `Poster ${index + 1}. ${posterFacts(choice)
                .map(f => `${f.label} ${f.value}`)
                .join(', ')}`
        }
        accessibilityState={{ disabled: team, selected: centred }}
        onPressIn={() => {
          if (centred && !team) haptics.hold(0);
        }}
        onPress={onPress}
        style={({ pressed }) => [
          styles.poster,
          rim ? { borderColor: rim } : null,
          pressed && centred && !team && styles.pressed,
        ]}
      >
        <Foil width={CARD.width} height={CARD.height} rx={radius.fore} />
        <View style={[styles.posterFace, team && styles.team]}>
          <Text style={styles.posterMark}>{team ? '✧' : '✦'}</Text>
          <Text style={styles.posterLine} numberOfLines={1}>
            {team ? 'Coming soon' : `No. ${index + 1}`}
          </Text>
        </View>
      </Pressable>
    </Animated.View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  box: { alignItems: 'center', gap: spacing.md },
  // The glow sits behind the row, level with the poster in the middle.
  glowSlot: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: CARD.height + spacing.xl * 2,
  },
  row: { flexGrow: 0, height: CARD.height + spacing.xl * 2 },
  slot: {
    width: STEP,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xl,
  },
  poster: {
    width: CARD.width,
    height: CARD.height,
    borderRadius: radius.fore,
    overflow: 'hidden',
    backgroundColor: colors.leaf,
    // The rim: a pale edge on every poster, lit in the rarity's colour on the one in the middle.
    borderWidth: 2,
    borderColor: colors.onBindingSoft,
  },
  pressed: { transform: [{ scale: 0.97 }] },
  posterFace: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  team: { backgroundColor: colors.scrim },
  posterMark: { ...type.title1, color: colors.onBinding },
  posterLine: { ...type.headline, color: colors.onBinding },
  facts: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  fact: {
    width: 104,
    alignItems: 'center',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.row,
    borderRadius: radius.md,
    backgroundColor: colors.leaf,
  },
  factLabel: { ...type.caption, color: colors.faded },
  factValue: { ...type.headline, color: colors.ink },
  hint: { ...type.footnote, color: colors.faded, textAlign: 'center' },
}));
