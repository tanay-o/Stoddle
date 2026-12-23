// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Your code, opened from the QR badge on your picture on Me: the code people scan (People, Scan a
 * code) to add you as a friend, message you or invite you to a circle; your address, and Copy
 * address.
 */
import React, { useEffect, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Clipboard from '@react-native-clipboard/clipboard';
import QRCode from 'react-native-qrcode-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { inviteCode } from '../../domain/docs';
import { useIdentity } from '../../stores/identity';
import { Button } from '../../ui/Button';
import { CheckIcon, CopyIcon } from '../../ui/icons';
import { Skeleton } from '../../ui/Skeleton';
import { StatusLine } from '../../ui/StatusLine';
import { makeStyles, radius, sizes, spacing, useColors } from '../../ui/theme';

const QR_QUIET_ZONE = 14;

export function MyCodeSheet({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const address = useIdentity(state => state.address);
  const meshFailed = useIdentity(state => state.meshStatus === 'failed');
  const retryMesh = useIdentity(state => state.retryMesh);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  function copy() {
    if (!address) return;
    Clipboard.setString(address);
    setCopied(true);
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <Pressable
        accessibilityLabel="Close"
        style={styles.backdrop}
        onPress={onClose}
      />
      <View
        style={[
          styles.sheet,
          { paddingBottom: Math.max(insets.bottom, spacing.md) },
        ]}
        accessibilityViewIsModal
      >
        <Text accessibilityRole="header" style={styles.title}>
          Your code
        </Text>
        {address ? (
          <>
            <View style={styles.qr}>
              <QRCode
                value={inviteCode(address)}
                size={sizes.qr}
                color={colors.qrInk}
                backgroundColor={colors.qrPaper}
                // A light margin round the code, so cameras find its edge on the dark sheet too.
                quietZone={QR_QUIET_ZONE}
              />
            </View>
            <Text style={styles.caption}>
              Scan this to add me, write to me, or invite me to a circle.
            </Text>
            <Text selectable style={styles.address}>
              {address}
            </Text>
            <Button
              compact
              variant="plain"
              title={copied ? 'Copied' : 'Copy address'}
              accessibilityLabel="Copy address"
              icon={
                copied ? (
                  <CheckIcon color={colors.buckram} size={18} />
                ) : (
                  <CopyIcon color={colors.buckram} size={18} />
                )
              }
              onPress={copy}
            />
          </>
        ) : (
          <>
            <Skeleton
              width={sizes.qr}
              height={sizes.qr}
              style={styles.qrSkeleton}
            />
            {meshFailed ? (
              <Text style={styles.failed}>
                Stoddle couldn't make your code yet.
              </Text>
            ) : (
              <StatusLine text="Looking for phones nearby…" busy bare />
            )}
            {meshFailed && (
              <Button
                compact
                title="Try again"
                variant="plain"
                onPress={() => retryMesh()}
              />
            )}
          </>
        )}
        <Button title="Done" variant="plain" onPress={onClose} />
      </View>
    </Modal>
  );
}

const useStyles = makeStyles((colors, type) => ({
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: colors.scrim },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.leaf,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    alignItems: 'center',
    gap: spacing.sm,
    paddingTop: spacing.lg,
    paddingHorizontal: spacing.md,
  },
  title: { ...type.title3, color: colors.ink },
  qr: {
    backgroundColor: colors.qrPaper,
    borderRadius: radius.sm,
    overflow: 'hidden',
  },
  qrSkeleton: { borderRadius: radius.md },
  caption: { ...type.subhead, color: colors.ink, textAlign: 'center' },
  failed: { ...type.subhead, color: colors.danger, textAlign: 'center' },
  address: {
    ...type.footnote,
    color: colors.faded,
    textAlign: 'center',
    fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }),
  },
}));
