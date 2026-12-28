// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The one picture for being found nearby (1.2, user-approved pictures 2026-12-28): rings reach out
 * from you to the people around while they can find you; hidden, a dashed ring closes round you and
 * they fade. Between two phones, dots run from one to the other, or stop short. Screen readers skip
 * it: the words beside it say the same.
 */
import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import type { ReactNode } from 'react';
import Animated, {
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Line } from 'react-native-svg';

import type { ProfileLook } from '../domain/profile';
import { useProfiles } from '../stores/profiles';
import { Avatar } from '../ui/Avatar';
import { motionTiming, spring } from '../ui/motion';
import { nearbyPicture as sizing, makeStyles, useColors } from '../ui/theme';

interface Someone {
  name: string;
  handle: string;
  symbol: ProfileLook['symbol'];
  colour: ProfileLook['colour'];
}

/** Nobody real: who might be around, and who a friend might be. */
const OTHERS: { look: ProfileLook; size: number; x: number; y: number }[] = [
  { look: { symbol: '🦊', colour: 'plum' }, size: 48, x: -108, y: -40 },
  { look: { symbol: 'owl', colour: 'bottleGreen' }, size: 48, x: 104, y: 46 },
  { look: { symbol: '🌷', colour: 'madder' }, size: 38, x: 92, y: -62 },
];

/** The circle round a face, in dashes that meet evenly. */
function Dashed({ r }: { r: number }) {
  const colors = useColors();
  const dashes = Math.round((2 * Math.PI * r) / 15);
  const step = (2 * Math.PI * r) / dashes;
  const box = 2 * r + 2;
  return (
    <Svg width={box} height={box}>
      <Circle
        cx={box / 2}
        cy={box / 2}
        r={r}
        fill="none"
        stroke={colors.faded}
        strokeWidth={2}
        strokeLinecap="round"
        strokeDasharray={[step * 0.46, step * 0.54]}
      />
    </Svg>
  );
}

function Rings({ radii }: { radii: readonly number[] }) {
  const colors = useColors();
  const box = 2 * Math.max(...radii) + 2;
  return (
    <Svg width={box} height={box}>
      {radii.map((r, i) => (
        <Circle
          key={r}
          cx={box / 2}
          cy={box / 2}
          r={r}
          fill={colors.buckram}
          fillOpacity={0.07 - 0.012 * i}
          stroke={colors.buckram}
          strokeOpacity={0.34 - 0.08 * i}
        />
      ))}
    </Svg>
  );
}

function Face({ who, size }: { who: Someone | null; size: number }) {
  const styles = useStyles();
  return (
    <View style={[styles.face, { borderRadius: size / 2 }]}>
      <Avatar
        name={who?.name ?? ''}
        seed={who?.handle ?? ''}
        size={size}
        look={who ? { symbol: who.symbol, colour: who.colour } : undefined}
      />
    </View>
  );
}

function Unspoken({ children }: { children: ReactNode }) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
    >
      {children}
    </View>
  );
}

/** You among the people around: `me` where the profile isn't the one in use, as in setup. */
export function AroundYou({ visible, me }: { visible: boolean; me?: Someone }) {
  const styles = useStyles();
  const reduced = useReducedMotion();
  const active = useProfiles(state => state.active());
  const found = useSharedValue(visible ? 1 : 0);
  useEffect(() => {
    const to = visible ? 1 : 0;
    found.value = reduced
      ? withTiming(to, motionTiming('quick', 'out', true))
      : withSpring(to, spring.glide);
  }, [visible, reduced, found]);
  // The rings grow out of the picture; the dashed one closes in on it.
  const reach = useAnimatedStyle(() => ({
    opacity: found.value,
    transform: [
      { scale: reduced ? 1 : interpolate(found.value, [0, 1], [0.5, 1]) },
    ],
  }));
  const close = useAnimatedStyle(() => ({
    opacity: 1 - found.value,
    transform: [
      { scale: reduced ? 1 : interpolate(found.value, [0, 1], [1, 1.5]) },
    ],
  }));
  const around = useAnimatedStyle(() => ({
    opacity: interpolate(found.value, [0, 1], [0.4, 1]),
  }));
  return (
    <Unspoken>
      <View
        style={styles.scene}
        testID={visible ? 'nearby-found' : 'nearby-hidden'}
      >
        <Animated.View style={[styles.middle, reach]}>
          <Rings radii={sizing.rings} />
        </Animated.View>
        <Animated.View style={[styles.middle, close]}>
          <Dashed r={sizing.dashed} />
        </Animated.View>
        <Face who={me ?? active} size={sizing.you} />
        <Animated.View style={[styles.middle, around]}>
          {OTHERS.map(({ look, size, x, y }) => (
            <View
              key={look.symbol}
              style={[
                styles.other,
                { transform: [{ translateX: x }, { translateY: y }] },
              ]}
            >
              <Face who={{ name: '', handle: '', ...look }} size={size} />
            </View>
          ))}
        </Animated.View>
      </View>
    </Unspoken>
  );
}

/** You and a friend: both hidden, the dots between you stop; both found, they run across. */
export function TwoPhones({ hidden }: { hidden: boolean }) {
  const styles = useStyles();
  const colors = useColors();
  const active = useProfiles(state => state.active());
  const friend = { name: '', handle: '', ...OTHERS[0]!.look };
  const phone = (who: Someone | null) => (
    <View style={styles.phone}>
      <View style={styles.middle}>
        {hidden ? (
          <Dashed r={sizing.pairDashed} />
        ) : (
          <Rings radii={sizing.pairRings} />
        )}
      </View>
      <Face who={who} size={sizing.pairFace} />
    </View>
  );
  return (
    <Unspoken>
      <View
        style={styles.pair}
        testID={hidden ? 'phones-apart' : 'phones-meet'}
      >
        {phone(active)}
        <Svg style={styles.between} height={4}>
          <Line
            x1={4}
            y1={2}
            x2="96%"
            y2={2}
            stroke={colors.buckram}
            strokeWidth={3.2}
            strokeLinecap="round"
            strokeDasharray={[0.01, 9]}
            strokeOpacity={hidden ? 0.28 : 1}
          />
        </Svg>
        {phone(friend)}
      </View>
    </Unspoken>
  );
}

const useStyles = makeStyles(colors => ({
  scene: {
    height: sizing.height,
    alignItems: 'center',
    justifyContent: 'center',
  },
  middle: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  other: { position: 'absolute' },
  face: { boxShadow: colors.bookShade },
  pair: {
    height: sizing.pairHeight,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  phone: {
    width: sizing.pairBox,
    height: sizing.pairBox,
    alignItems: 'center',
    justifyContent: 'center',
  },
  between: { flexShrink: 1, width: sizing.between },
}));
