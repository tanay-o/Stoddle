// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Setup's picture (1.2): yours in the middle, large, with others to either side. A swipe or a tap
 * changes it; Emoji and colour opens every choice.
 */
import React, { useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import type { ComponentRef } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { BINDING_NAMES } from '../../domain/bindings';
import type { BindingName } from '../../domain/bindings';
import { lookLine } from '../../domain/lookLine';
import type { ProfileSymbol } from '../../domain/profile';
import { suggestLooks } from '../../domain/profiles';
import { useOnboardingDraft } from '../../stores/onboardingDraft';
import { Avatar } from '../../ui/Avatar';
import { GrowSheet } from '../../ui/GrowSheet';
import { haptics } from '../../ui/haptics';
import { CheckIcon } from '../../ui/icons';
import {
  makeStyles,
  pictureColours,
  sizes,
  spacing,
  useColors,
} from '../../ui/theme';
import { EmojiPicker } from '../EmojiPicker';
import type { OnboardingParams } from './OnboardingNavigator';
import { SetupPage } from './SetupPage';
import { useSetupNext } from './useSetupNext';

type Props = NativeStackScreenProps<OnboardingParams, 'Look'>;

const DISC = 44;
const PICTURE = 172;
/** From one picture's middle to the next. */
export const LOOK_STEP = 180;
const SIDE_SCALE = 0.54;

interface Look {
  symbol: ProfileSymbol | null;
  colour: BindingName;
}
const same = (a: Look, b: Look) =>
  a.symbol === b.symbol && a.colour === b.colour;

export function LookScreen({ navigation }: Props) {
  const styles = useStyles();
  const colors = useColors();
  const { width } = useWindowDimensions();
  const { draft, patch } = useOnboardingDraft();
  const goOn = useSetupNext('look');
  const row = useRef<ComponentRef<typeof ScrollView>>(null);
  const [choosing, setChoosing] = useState(false);
  /** Yours first, then others; kept while the page is open, so nothing moves under the thumb. */
  const [looks, setLooks] = useState<Look[]>(() => {
    const mine: Look = { symbol: draft.symbol, colour: draft.colour };
    const others = [0, 1, 2].flatMap(seed =>
      suggestLooks(draft.name, draft.interests, seed),
    );
    return [mine, ...others].filter(
      (look, i, all) => all.findIndex(other => same(other, look)) === i,
    );
  });
  const [at, setAt] = useState(0);
  const x = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler(event => {
    x.value = event.contentOffset.x;
  });

  function wear(look: Look) {
    patch({
      symbol: look.symbol,
      colour: look.colour,
      picture: look.symbol ? 'symbol' : 'initials',
    });
  }
  function rest(event: NativeSyntheticEvent<NativeScrollEvent>) {
    const next = Math.max(
      0,
      Math.min(
        looks.length - 1,
        Math.round(event.nativeEvent.contentOffset.x / LOOK_STEP),
      ),
    );
    if (next === at) return;
    haptics.choose();
    setAt(next);
    wear(looks[next]);
  }
  function goTo(index: number) {
    row.current?.scrollTo({ x: index * LOOK_STEP, animated: true });
    if (index === at) return;
    haptics.choose();
    setAt(index);
    wear(looks[index]);
  }
  /** A choice from the sheet takes the middle one's place. */
  function change(look: Look) {
    haptics.choose();
    setLooks(all => all.map((old, i) => (i === at ? look : old)));
    wear(look);
  }

  const look: Look = { symbol: draft.symbol, colour: draft.colour };
  return (
    <SetupPage
      page="look"
      title="Pick a look."
      onBack={() => navigation.goBack()}
      onNext={goOn}
    >
      <Animated.ScrollView
        ref={row as never}
        testID="looks"
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={LOOK_STEP}
        decelerationRate="fast"
        onScroll={onScroll}
        scrollEventThrottle={16}
        onMomentumScrollEnd={rest}
        style={styles.row}
        contentContainerStyle={{ paddingHorizontal: (width - LOOK_STEP) / 2 }}
      >
        {looks.map((each, i) => (
          <Place key={i} index={i} x={x}>
            <Pressable
              accessibilityRole="radio"
              accessibilityState={{ checked: i === at }}
              accessibilityLabel={`${pictureColours[each.colour].label}, ${
                each.symbol ?? 'your initials'
              }`}
              onPress={() => goTo(i)}
            >
              <Avatar
                name={draft.name}
                seed={draft.handle}
                size={PICTURE}
                look={each}
              />
            </Pressable>
          </Place>
        ))}
      </Animated.ScrollView>
      <Text style={styles.line} maxFontSizeMultiplier={1.3}>
        {lookLine(draft.symbol)}
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => setChoosing(true)}
        style={styles.more}
      >
        <Text style={styles.moreText}>Emoji and colour</Text>
      </Pressable>
      <GrowSheet
        visible={choosing}
        from={null}
        title="Emoji and colour"
        done
        onClose={() => setChoosing(false)}
      >
        <View style={styles.preview}>
          <Avatar
            name={draft.name}
            seed={draft.handle}
            size={sizes.avatarLarge}
            look={look}
          />
        </View>
        <EmojiPicker
          symbol={draft.symbol}
          colour={draft.colour}
          onPick={symbol => change({ ...look, symbol })}
        />
        <View style={styles.grid}>
          {BINDING_NAMES.map(colour => (
            <Pressable
              key={colour}
              accessibilityRole="radio"
              accessibilityState={{ checked: draft.colour === colour }}
              accessibilityLabel={pictureColours[colour].label}
              onPress={() => change({ ...look, colour })}
              style={[
                styles.swatch,
                { backgroundColor: pictureColours[colour].fill },
              ]}
            >
              {draft.colour === colour && (
                <CheckIcon color={colors.onPicture} size={18} />
              )}
            </Pressable>
          ))}
        </View>
      </GrowSheet>
    </SetupPage>
  );
}

/** One picture: whole in the middle, small and faint a step away. */
function Place({
  index,
  x,
  children,
}: {
  index: number;
  x: SharedValue<number>;
  children: React.ReactNode;
}) {
  const styles = useStyles();
  const pose = useAnimatedStyle(() => {
    const away = Math.abs(x.value / LOOK_STEP - index);
    return {
      opacity: interpolate(away, [0, 1], [1, 0.55], Extrapolation.CLAMP),
      transform: [
        {
          scale: interpolate(
            away,
            [0, 1],
            [1, SIDE_SCALE],
            Extrapolation.CLAMP,
          ),
        },
      ],
    };
  });
  return <Animated.View style={[styles.place, pose]}>{children}</Animated.View>;
}

const useStyles = makeStyles((colors, type) => ({
  // Edge to edge, over the page's own margins.
  row: { flexGrow: 0, marginHorizontal: -spacing.lg, marginTop: spacing.lg },
  place: { width: LOOK_STEP, alignItems: 'center' },
  line: {
    ...type.caption,
    color: colors.faded,
    maxWidth: 110,
    marginTop: spacing.md,
  },
  more: {
    alignSelf: 'center',
    minHeight: sizes.minTap,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  moreText: { ...type.headline, color: colors.buckram },
  preview: { alignItems: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  swatch: {
    width: DISC,
    height: DISC,
    borderRadius: DISC / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
