// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The camera every scanner shares (1.1): access, the fade as it starts, and, for books and pages,
 * tap to focus, the light and close focus. It knows nothing of screens: `running` says when it may
 * run, so it also works in a page that opens over the others. Nothing from it is saved or sent.
 */
import React, { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Linking, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import type { ParamListBase } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import {
  Camera,
  useCameraDevice,
  useCameraPermission,
} from 'react-native-vision-camera';
import type { CameraDevice, CameraOutput } from 'react-native-vision-camera';

import { Button } from '../../ui/Button';
import { EmptyState } from '../../ui/EmptyState';
import { haptics } from '../../ui/haptics';
import { CameraIcon, TorchIcon } from '../../ui/icons';
import { duration, ease } from '../../ui/motion';
import { makeStyles, sizes, spacing, useColors } from '../../ui/theme';

/** If the screen's push never reports its end (no transition), the camera starts after this. */
const SETTLE_FALLBACK_MS = 600;

/**
 * Whether a navigation screen's camera may run: the screen shows, and has finished sliding in.
 * Starting the camera during the push makes the slide stutter.
 */
export function useScreenCamera(): { focused: boolean; running: boolean } {
  const navigation = useNavigation<NativeStackNavigationProp<ParamListBase>>();
  const focused = useIsFocused();
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(true), SETTLE_FALLBACK_MS);
    const off = navigation.addListener('transitionEnd', event => {
      if (!event.data.closing) setSettled(true);
    });
    return () => {
      clearTimeout(timer);
      off();
    };
  }, [navigation]);
  return { focused, running: focused && settled };
}

/**
 * An iPhone with an ultra-wide lens uses both lenses as one camera, so it can switch to the one
 * that focuses close up. Android chooses for itself.
 */
const CLOSE_UP = Platform.select({
  ios: {
    physicalDevices: ['ultra-wide-angle' as const, 'wide-angle' as const],
  },
});

/** Where the two lenses meet: the normal lens's view, not the ultra-wide's. */
const usualZoom = (device: CameraDevice): number | undefined =>
  device.isVirtualDevice ? device.zoomLensSwitchFactors[0] : undefined;

/** The back camera for `children`, or why it can't run. */
export function CameraAccess({
  why,
  closeUp = false,
  extra,
  children,
}: {
  /** Why the camera is needed, shown before access is given. */
  why: string;
  /** For a barcode or a page held near the phone. */
  closeUp?: boolean;
  /** Other ways on, under whatever keeps the camera from running. */
  extra?: ReactNode;
  children: (device: CameraDevice) => ReactNode;
}) {
  const device = useCameraDevice('back', closeUp ? CLOSE_UP : undefined);
  const { hasPermission, requestPermission, canRequestPermission } =
    useCameraPermission();

  if (!hasPermission) {
    return (
      <EmptyState
        icon={CameraIcon}
        title={
          canRequestPermission
            ? 'Stoddle needs the camera'
            : "Stoddle can't use the camera"
        }
        text={
          canRequestPermission ? why : `${why} You can allow it in Settings.`
        }
      >
        {canRequestPermission ? (
          // iOS asks next, so this button may not say Allow (HIG, Privacy).
          <Button title="Continue" onPress={() => requestPermission()} />
        ) : (
          <Button
            title="Open Settings"
            onPress={() => Linking.openSettings()}
          />
        )}
        {extra}
      </EmptyState>
    );
  }
  if (!device) {
    return (
      <EmptyState
        icon={CameraIcon}
        title="No camera"
        text="This phone has no camera to scan with."
      >
        {extra}
      </EmptyState>
    );
  }
  return <>{children(device)}</>;
}

/** The camera's picture, filling its parent. It fades in once it shows, and out with the screen. */
export function ScanCamera({
  device,
  outputs,
  running,
  leaving = false,
  closeUp = false,
}: {
  device: CameraDevice;
  outputs: CameraOutput[];
  running: boolean;
  /** The screen is going: fade out instead of popping. */
  leaving?: boolean;
  /** Tap to focus, the light button, and the lens that focuses close up. */
  closeUp?: boolean;
}) {
  const shown = useSharedValue(0);
  const [light, setLight] = useState(false);
  const hasLight = closeUp && device.hasTorch;

  useEffect(() => {
    if (leaving)
      shown.value = withTiming(0, {
        duration: duration.quick,
        easing: ease.out,
      });
  }, [leaving, shown]);

  const shownStyle = useAnimatedStyle(() => ({ opacity: shown.value }));

  return (
    <View style={StyleSheet.absoluteFill}>
      <Animated.View style={[StyleSheet.absoluteFill, shownStyle]}>
        <Camera
          style={StyleSheet.absoluteFill}
          device={device}
          isActive={running}
          outputs={outputs}
          enableNativeTapToFocusGesture={closeUp}
          zoom={closeUp ? usualZoom(device) : undefined}
          torchMode={hasLight ? (light && running ? 'on' : 'off') : undefined}
          onPreviewStarted={() => {
            shown.value = withTiming(1, {
              duration: duration.standard,
              easing: ease.out,
            });
          }}
        />
      </Animated.View>
      {hasLight ? (
        <LightButton on={light} onPress={() => setLight(!light)} />
      ) : null}
    </View>
  );
}

function LightButton({ on, onPress }: { on: boolean; onPress: () => void }) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: on }}
      accessibilityLabel={on ? 'Turn off the light' : 'Turn on the light'}
      hitSlop={spacing.sm}
      onPress={() => {
        haptics.choose();
        onPress();
      }}
      style={[styles.light, on && styles.lightOn]}
    >
      <TorchIcon
        size={sizes.rowIcon}
        color={on ? colors.cameraBackdrop : colors.onCamera}
      />
    </Pressable>
  );
}

const useStyles = makeStyles(colors => ({
  light: {
    position: 'absolute',
    right: spacing.sm,
    bottom: spacing.sm,
    width: sizes.minTap,
    height: sizes.minTap,
    borderRadius: sizes.minTap / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.cameraBackdrop,
  },
  lightOn: { backgroundColor: colors.onCamera },
}));
