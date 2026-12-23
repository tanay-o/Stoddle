// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The book view's details bubble (0.10.0, at the user's request): a fourth gem round the dial,
 * there only while a book's details or editions list are missing. Its icon is a down arrow into a
 * tray: still while the details will download (offline, or waiting for you to allow the lookup;
 * a tap looks them up), bouncing while they download, crossed while the last try failed (a tap
 * tries again), and a tick for a moment once they are in. Since 0.11.0: slashed while lookups are
 * off, and a cover with a question mark when no cover was found anywhere for the book (a tap
 * offers to photograph the cover, choose a photo, or find the book by its title).
 */
import React, { useEffect } from 'react';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { Path } from 'react-native-svg';

import type { DetailsState } from '../../domain/detailsState';
import { CheckIcon, Icon } from '../../ui/icons';
import type { IconProps } from '../../ui/icons';

/** How long the tick shows once the details are in. */
export const DETAILS_DONE_MS = 1200;

const TRAY = 'M5 15.5v3h14v-3';

function Tray(props: IconProps & { children?: React.ReactNode }) {
  return (
    <Icon {...props}>
      <Path d={TRAY} />
      {props.children}
    </Icon>
  );
}

/** Will download: the arrow resting over the tray. */
export function DetailsWillIcon(props: IconProps) {
  return (
    <Tray {...props}>
      <Path d="M12 3.5v9" />
      <Path d="m8 9 4 4 4-4" />
    </Tray>
  );
}

/** Failed: the tray with a cross where the arrow was. */
export function DetailsFailedIcon(props: IconProps) {
  return (
    <Tray {...props}>
      <Path d="m9 5.5 6 6M15 5.5l-6 6" />
    </Tray>
  );
}

/** Downloading: the arrow drops into the tray again and again. */
export function DetailsDownloadingIcon(props: IconProps) {
  const reduceMotion = useReducedMotion();
  const drop = useSharedValue(0);
  useEffect(() => {
    if (reduceMotion) return;
    drop.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 450, easing: Easing.in(Easing.quad) }),
        withTiming(0, { duration: 0 }),
      ),
      -1,
    );
  }, [drop, reduceMotion]);
  const arrow = useAnimatedStyle(() => ({
    position: 'absolute',
    opacity: 1 - drop.value * 0.6,
    transform: [{ translateY: drop.value * props.size * 0.18 }],
  }));
  return (
    <>
      <Tray {...props} />
      <Animated.View style={arrow} testID="details-downloading">
        <Icon {...props}>
          <Path d="M12 3.5v9" />
          <Path d="m8 9 4 4 4-4" />
        </Icon>
      </Animated.View>
    </>
  );
}

/** Lookups off: the tray with a slash through it (0.11.0). */
export function DetailsOffIcon(props: IconProps) {
  return (
    <Tray {...props}>
      <Path d="M12 3.5v9" />
      <Path d="M5 4l14 14" />
    </Tray>
  );
}

/** No cover found: a cover's outline with a question mark, to photograph or find one (0.11.0). */
export function NoCoverIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="M6.5 3.5h11a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1z" />
      <Path d="M10 9.5a2 2 0 1 1 2.8 1.8c-.5.3-.8.7-.8 1.2v.5" />
      <Path d="M12 16.2v.1" />
    </Icon>
  );
}

export const DETAILS_ICONS: Record<
  Exclude<DetailsState, 'have'> | 'done',
  (props: IconProps) => React.ReactElement
> = {
  will: DetailsWillIcon,
  downloading: DetailsDownloadingIcon,
  failed: DetailsFailedIcon,
  off: DetailsOffIcon,
  noCover: NoCoverIcon,
  done: CheckIcon,
};

export const DETAILS_LABELS: Record<
  Exclude<DetailsState, 'have'> | 'done',
  string
> = {
  will: 'Details are on their way. Get them now',
  downloading: 'Getting details and covers',
  failed: "The details didn't come through. Try again",
  off: 'Internet lookups are off, so details and covers stay as they are',
  noCover: 'No cover found for this book. Add one',
  done: 'Details are here',
};
