// SPDX-License-Identifier: AGPL-3.0-or-later
import React, { useEffect, useRef } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { makeStyles, radius, spacing } from './theme';

export interface SheetAction {
  title: string;
  /** A quiet line under it, for what isn't clear from the title. */
  detail?: string;
  onPress: () => void;
  destructive?: boolean;
}

interface Props {
  visible: boolean;
  title?: string;
  message?: string;
  actions: SheetAction[];
  cancelTitle?: string;
  onClose: () => void;
  /**
   * Runs once the sheet has fully closed, however it closed. A choice that opens a screen or
   * another sheet waits for this: on iOS the sheet is a native modal, and iOS drops a new screen
   * or sheet presented while it is still on screen or closing, so nothing opens.
   */
  onDismissed?: () => void;
}

/** If iOS never reports the sheet closed, `onDismissed` runs after this. */
export const DISMISS_FALLBACK_MS = 1000;

/**
 * An action sheet drawn the same on both platforms, after the iOS one:
 * the choices in one rounded block, Cancel on its own below.
 */
export function ActionSheet({
  visible,
  title,
  message,
  actions,
  cancelTitle = 'Cancel',
  onClose,
  onDismissed,
}: Props) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const latest = useRef(onDismissed);
  latest.current = onDismissed;
  const waiting = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function settle() {
    if (!waiting.current) return;
    waiting.current = false;
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    latest.current?.();
  }

  /** After the sheet is told to close (and a choice has run), wait for it to be gone. */
  function arm() {
    if (!latest.current) return;
    waiting.current = true;
    if (Platform.OS === 'ios')
      timer.current = setTimeout(settle, DISMISS_FALLBACK_MS);
    // Android's sheet is not a native modal stack: nothing to wait for.
    else settle();
  }

  function close() {
    onClose();
    arm();
  }

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={close}
      onDismiss={settle}
      statusBarTranslucent
    >
      <Pressable
        accessibilityLabel="Close"
        style={styles.backdrop}
        onPress={close}
      />
      <View
        style={[
          styles.sheet,
          {
            paddingBottom: Math.max(insets.bottom, spacing.sm),
            maxHeight: height - insets.top - spacing.sm,
          },
        ]}
      >
        {/* Scrolls once it would pass the top of the screen, at large text sizes say. */}
        <ScrollView style={styles.block} alwaysBounceVertical={false}>
          {(title || message) && (
            <View style={styles.heading}>
              {title && <Text style={styles.title}>{title}</Text>}
              {message && (
                <Text style={[styles.message, !title && styles.alone]}>
                  {message}
                </Text>
              )}
            </View>
          )}
          {actions.map((action, index) => (
            <Pressable
              key={`${index}:${action.title}`}
              accessibilityRole="button"
              accessibilityLabel={action.title}
              accessibilityHint={action.detail}
              onPress={() => {
                onClose();
                action.onPress();
                arm();
              }}
              style={({ pressed }) => [
                styles.action,
                (index > 0 || title || message) && styles.divider,
                pressed && styles.pressed,
              ]}
            >
              <Text
                style={[
                  styles.actionText,
                  action.destructive && styles.destructive,
                ]}
              >
                {action.title}
              </Text>
              {action.detail ? (
                <Text style={styles.detail}>{action.detail}</Text>
              ) : null}
            </Pressable>
          ))}
        </ScrollView>
        <Pressable
          accessibilityRole="button"
          onPress={close}
          style={({ pressed }) => [
            styles.block,
            styles.action,
            pressed && styles.pressed,
          ]}
        >
          <Text style={[styles.actionText, styles.cancel]}>{cancelTitle}</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

const useStyles = makeStyles((colors, type, fonts) => ({
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.scrim,
  },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: spacing.sm,
    gap: spacing.sm,
  },
  block: {
    backgroundColor: colors.leaf,
    borderRadius: radius.lg,
    overflow: 'hidden',
    flexGrow: 0,
    flexShrink: 1,
  },
  heading: {
    paddingTop: spacing.lg,
    paddingBottom: spacing.card,
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
    alignItems: 'center',
  },
  title: { ...type.headline, color: colors.ink, textAlign: 'center' },
  message: { ...type.sheetMessage, color: colors.faded, textAlign: 'center' },
  /** With no title over it, the message is the question itself. */
  alone: { color: colors.ink },
  action: {
    minHeight: 57,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    // Only felt when the words wrap or the text is large.
    paddingVertical: spacing.sm,
  },
  divider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.rule,
  },
  pressed: { backgroundColor: colors.pressed },
  actionText: {
    ...type.action,
    color: colors.buckram,
    textAlign: 'center',
  },
  detail: { ...type.footnote, color: colors.faded, textAlign: 'center' },
  destructive: { color: colors.danger },
  cancel: { fontFamily: fonts.semiBold },
}));
