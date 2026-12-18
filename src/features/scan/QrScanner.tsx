// SPDX-License-Identifier: AGPL-3.0-or-later
import React, { useCallback, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Linking,
  StyleSheet,
  Text,
  View,
} from 'react-native';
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

import { Button } from '../../ui/Button';
import { EmptyState } from '../../ui/EmptyState';
import { useDialInset } from '../../ui/dialInset';
import { haptics } from '../../ui/haptics';
import { CameraIcon, CheckIcon } from '../../ui/icons';
import { duration, ease } from '../../ui/motion';
import {
  makeStyles,
  opacity,
  radius,
  sizes,
  spacing,
  useColors,
} from '../../ui/theme';
import { useQrOutput } from './qrOutput';
import type { CodeKind, ScanFrame } from './qrOutput';

const FRAME_BORDER = 3;
const RESULT_ICON = 28;
/** If the screen's push never reports its end (no transition), the camera starts after this. */
const SETTLE_FALLBACK_MS = 600;

/**
 * True once the screen has finished sliding in. Starting the camera during the push makes the
 * slide stutter, so the camera waits for it.
 */
function useSettled(): boolean {
  const navigation = useNavigation<NativeStackNavigationProp<ParamListBase>>();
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
  return settled;
}

interface Props {
  /** Called with each code the camera reads. */
  onCode(code: string | undefined): void;
  onError(text: string): void;
  /** False stops the camera, once a code has done its job. */
  active: boolean;
  /** Shows a spinner in the frame while a scanned code is being acted on. */
  busy: boolean;
  /** Why the camera is needed, shown before access is given. */
  permissionText: string;
  /** The panel under the frame: the hint, the result and its buttons. */
  children: ReactNode;
  /** QR codes (the default), or a book's barcode. */
  codes?: CodeKind;
  /**
   * The book scanner (1.0.0): only a small camera card shows, with the hint under it, instead of
   * the camera filling the screen.
   */
  card?: boolean;
  /**
   * With `card`: a code has been read. The camera darkens while it is acted on. No zoom: a
   * Reanimated zoom on Vision Camera 5 needs `react-native-vision-camera-worklets`, and without it
   * the camera throws and the app closes.
   */
  found?: boolean;
}

/** The back camera with a scan frame and a panel below it, or why it can't run. */
export function QrScanner({
  onCode,
  onError,
  active,
  busy,
  permissionText,
  children,
  codes = 'qr',
  card = false,
  found = false,
}: Props) {
  const colors = useColors();
  const styles = useStyles();
  const device = useCameraDevice('back');
  // The camera runs under the floating dial; the panel sits above it.
  const dialPad = useDialInset();
  const { hasPermission, requestPermission, canRequestPermission } =
    useCameraPermission();
  const focused = useIsFocused();
  const settled = useSettled();
  const running = focused && settled;
  // The preview fades in once it shows and out as the screen leaves, instead of popping.
  const shown = useSharedValue(0);
  const onFrame = useCallback(
    (frame: ScanFrame) => {
      if (frame.codes.length > 0) onCode(frame.codes[0]);
    },
    [onCode],
  );
  const scanner = useQrOutput(onFrame, onError, codes);
  const dark = useSharedValue(0);

  useEffect(() => {
    if (!card) return;
    if (found) haptics.choose();
    dark.value = withTiming(found ? 1 : 0, {
      duration: found ? duration.standard : duration.quick,
      easing: ease.out,
    });
  }, [card, found, dark]);

  useEffect(() => {
    if (!focused)
      shown.value = withTiming(0, { duration: duration.quick, easing: ease.out });
  }, [focused, shown]);

  const previewStarted = () => {
    shown.value = withTiming(1, {
      duration: duration.standard,
      easing: ease.out,
    });
  };

  const shownStyle = useAnimatedStyle(() => ({ opacity: shown.value }));

  const darkStyle = useAnimatedStyle(() => ({
    opacity: dark.value * opacity.scanFound,
  }));

  if (!hasPermission) {
    return (
      <EmptyState
        icon={CameraIcon}
        title={canRequestPermission ? 'Camera Access' : 'Camera Access Is Off'}
        text={
          canRequestPermission
            ? permissionText
            : `${permissionText} Allow camera access in Settings.`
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
      </EmptyState>
    );
  }

  if (!device) {
    return (
      <EmptyState
        icon={CameraIcon}
        title="No camera"
        text="This phone has no camera to scan with."
      />
    );
  }

  const frame = (
    <View style={styles.overlay} pointerEvents="none">
      <View style={[styles.frame, codes === 'isbn' && styles.barcodeFrame]}>
        {busy && <ActivityIndicator size="large" color={colors.onCamera} />}
      </View>
    </View>
  );

  if (card) {
    return (
      <View style={styles.page}>
        <View style={styles.card} testID="scan-card">
          <Animated.View style={[StyleSheet.absoluteFill, shownStyle]}>
            <Camera
              style={StyleSheet.absoluteFill}
              device={device}
              isActive={running && (active || found)}
              outputs={[scanner]}
              onPreviewStarted={previewStarted}
            />
          </Animated.View>
          <Animated.View
            testID="scan-dark"
            pointerEvents="none"
            style={[styles.dark, darkStyle]}
          />
          {frame}
        </View>
        <View
          style={[styles.panelFlow, { marginBottom: dialPad }]}
          accessibilityLiveRegion="polite"
        >
          {children}
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Animated.View style={[StyleSheet.absoluteFill, shownStyle]}>
        <Camera
          style={StyleSheet.absoluteFill}
          device={device}
          isActive={running && active}
          outputs={[scanner]}
          onPreviewStarted={previewStarted}
        />
      </Animated.View>
      {frame}
      <View
        style={[styles.panel, { bottom: dialPad }]}
        accessibilityLiveRegion="polite"
      >
        {children}
      </View>
    </View>
  );
}

/** A line in the scanner's panel: the hint, or what went wrong. */
export function ScanMessage({
  text,
  tone = 'plain',
}: {
  text: string;
  tone?: 'plain' | 'danger';
}) {
  const styles = useStyles();
  return (
    <Text style={tone === 'danger' ? styles.panelError : styles.panelText}>
      {text}
    </Text>
  );
}

/** A tick with a title and a line: the scan did its job, or is waiting on the other phone. */
export function ScanOutcome({
  title,
  line,
  waiting = false,
}: {
  title: string;
  line: string;
  waiting?: boolean;
}) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <View style={styles.outcome}>
      <CheckIcon
        color={waiting ? colors.warning : colors.success}
        size={RESULT_ICON}
      />
      <View style={styles.outcomeText}>
        <Text style={styles.outcomeTitle}>{title}</Text>
        <Text style={styles.outcomeLine}>{line}</Text>
      </View>
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  container: { flex: 1, backgroundColor: colors.cameraBackdrop },
  // The book scanner: only the camera's card, the hint under it.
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
  dark: { ...StyleSheet.absoluteFill, backgroundColor: colors.cameraBackdrop },
  panelFlow: {
    backgroundColor: colors.leaf,
    borderRadius: radius.md,
    padding: spacing.card,
    gap: spacing.row,
  },
  overlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  frame: {
    width: sizes.scanFrame,
    height: sizes.scanFrame,
    borderRadius: radius.md,
    borderWidth: FRAME_BORDER,
    borderColor: colors.onCamera,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // A book barcode is wide and short.
  barcodeFrame: { height: sizes.scanFrame / 2 },
  panel: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    bottom: spacing.md,
    backgroundColor: colors.leaf,
    borderRadius: radius.md,
    padding: spacing.card,
    gap: spacing.row,
  },
  panelText: { ...type.subhead, color: colors.ink, textAlign: 'center' },
  panelError: { ...type.subhead, color: colors.danger, textAlign: 'center' },
  outcome: { flexDirection: 'row', alignItems: 'flex-start', gap: 14 },
  outcomeText: { flex: 1, gap: 2 },
  outcomeTitle: { ...type.headline, color: colors.ink },
  outcomeLine: { ...type.subhead, color: colors.faded },
}));
