// SPDX-License-Identifier: AGPL-3.0-or-later
/** The QR scanner: the camera fills the screen, with a scan frame and a panel over it. */
import React, { useCallback } from 'react';
import type { ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { useDialInset } from '../../ui/dialInset';
import { CheckIcon } from '../../ui/icons';
import { makeStyles, radius, sizes, spacing, useColors } from '../../ui/theme';
import { CameraAccess, ScanCamera, useScreenCamera } from './ScanCamera';
import { useQrOutput } from './qrOutput';
import type { ScanFrame } from './qrOutput';

const FRAME_BORDER = 3;
const RESULT_ICON = 28;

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
  /** Under the panel, above the dial. */
  foot?: ReactNode;
}

/** The back camera with a scan frame and a panel below it, or why it can't run. */
export function QrScanner({
  onCode,
  onError,
  active,
  busy,
  permissionText,
  children,
  foot,
}: Props) {
  const colors = useColors();
  const styles = useStyles();
  // The camera runs under the floating dial; the panel sits above it.
  const dialPad = useDialInset();
  const { focused, running } = useScreenCamera();
  const onFrame = useCallback(
    (frame: ScanFrame) => {
      if (frame.codes.length > 0) onCode(frame.codes[0]);
    },
    [onCode],
  );
  const scanner = useQrOutput(onFrame, onError, 'qr');

  return (
    <CameraAccess why={permissionText}>
      {device => (
        <View style={styles.container}>
          <ScanCamera
            device={device}
            outputs={[scanner]}
            running={running && active}
            leaving={!focused}
          />
          <View style={styles.overlay} pointerEvents="none">
            <View style={styles.frame}>
              {busy && (
                <ActivityIndicator size="large" color={colors.onCamera} />
              )}
            </View>
          </View>
          <View
            style={[styles.under, { bottom: dialPad }]}
            pointerEvents="box-none"
          >
            <View style={styles.panel} accessibilityLiveRegion="polite">
              {children}
            </View>
            {foot}
          </View>
        </View>
      )}
    </CameraAccess>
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
  under: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    gap: spacing.md,
  },
  panel: {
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
