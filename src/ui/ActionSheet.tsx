// SPDX-License-Identifier: AGPL-3.0-or-later
import React, { useEffect, useRef, useState } from 'react';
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
import type { ReactElement, ReactNode } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from './Button';
import { CheckIcon } from './icons';
import type { IconProps } from './icons';
import { makeStyles, radius, sizes, spacing, useColors } from './theme';

export interface SheetAction {
  title: string;
  /** A quiet line under it, for what isn't clear from the title. */
  detail?: string;
  onPress: () => void;
  destructive?: boolean;
  /** Shown only in a sheet with a `top`: its icon, what it is set to now, and a line over it. */
  Icon?: (props: IconProps) => ReactElement;
  value?: string;
  startsGroup?: boolean;
  /** In the icon's place: a circle's picture, say. */
  picture?: ReactNode;
  /** What is chosen now, with a tick. Left out where nothing is chosen between. */
  chosen?: boolean;
  /** One of a few to choose between: a round mark in the tick's place, empty when it isn't chosen. */
  radio?: boolean;
  /** Stays under the list while the rest of it scrolls. */
  pinned?: boolean;
  /** The menu stays open after it. */
  staysOpen?: boolean;
}

/** What a sheet is about, over its choices, which are then a list with icons (1.2). */
export interface SheetTop {
  /** At the left, standing out of the box by what is taller than the title's room; null for none. */
  picture: ReactNode | null;
  size: { width: number; height: number };
  /** Under the title. */
  line?: string;
}

interface Props {
  visible: boolean;
  title?: string;
  message?: string;
  top?: SheetTop;
  /** Over the choices of a sheet with a `top`, in a group of its own: a bar to slide, say. */
  children?: ReactNode;
  actions: SheetAction[];
  /**
   * A filled button over Cancel, for a sheet whose choices only set what it does (1.2). One that
   * deletes is in red words, on leaf as Cancel is.
   */
  confirm?: { title: string; onPress: () => void; destructive?: boolean };
  cancelTitle?: string;
  /** What the last button does besides closing, where leaving another way must not do it. */
  onCancel?: () => void;
  /** Room under the sheet for the keyboard, when `children` has a field. */
  lift?: number;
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
const VALUE_BESIDE_UP_TO = 1.4;
/** A list that goes on below fades out at its foot, in bands: no gradient package. */
const FADE_BANDS = 10;

/**
 * An action sheet drawn the same on both platforms, after the iOS one:
 * the choices in one rounded block, Cancel on its own below.
 */
export function ActionSheet({
  visible,
  title,
  message,
  top,
  children,
  actions,
  confirm,
  cancelTitle = 'Cancel',
  onCancel,
  lift = 0,
  onClose,
  onDismissed,
}: Props) {
  const styles = useStyles();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { height, fontScale } = useWindowDimensions();
  const rise = top ? Math.max(0, top.size.height - sizes.menuTop) : 0;
  /** Large text has no room for both on one line. */
  const valueUnder = fontScale > VALUE_BESIDE_UP_TO;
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
  const [view, setView] = useState(0);
  const [content, setContent] = useState(0);
  const [scrolled, setScrolled] = useState(0);
  const goesOn = view > 0 && content - view - scrolled > 1;
  useEffect(() => {
    if (!visible) setScrolled(0);
  }, [visible]);

  function choose(action: SheetAction) {
    if (action.staysOpen) {
      action.onPress();
      return;
    }
    onClose();
    action.onPress();
    arm();
  }

  const row = (action: SheetAction, index: number) => (
    <Pressable
      key={`${index}:${action.title}`}
      accessibilityRole={action.radio ? 'radio' : 'button'}
      accessibilityLabel={action.title}
      accessibilityHint={action.detail}
      accessibilityValue={action.value ? { text: action.value } : undefined}
      accessibilityState={
        action.chosen === undefined
          ? undefined
          : action.radio
          ? { checked: action.chosen }
          : { selected: action.chosen }
      }
      onPress={() => choose(action)}
      style={({ pressed }) => [
        styles.row,
        (index === 0 || action.startsGroup) && styles.divider,
        pressed && styles.pressed,
      ]}
    >
      {action.picture ??
        (action.Icon ? (
          <action.Icon
            size={sizes.menuIcon}
            color={action.destructive ? colors.danger : colors.buckram}
          />
        ) : null)}
      <View style={styles.words}>
        <Text
          style={[styles.rowText, action.destructive && styles.destructive]}
        >
          {action.title}
        </Text>
        {action.detail ? (
          <Text style={styles.rowDetail}>{action.detail}</Text>
        ) : null}
        {action.value && valueUnder ? (
          <Text style={styles.value}>{action.value}</Text>
        ) : null}
      </View>
      {action.value && !valueUnder ? (
        <Text style={styles.value}>{action.value}</Text>
      ) : null}
      {action.radio ? (
        <View style={[styles.radio, action.chosen && styles.radioOn]}>
          {action.chosen ? <View style={styles.dot} /> : null}
        </View>
      ) : action.chosen ? (
        <CheckIcon size={sizes.menuIcon} color={colors.buckram} />
      ) : null}
    </Pressable>
  );

  const pinned = actions.filter(action => action.pinned);

  /** A menu: its picture and title, then its choices as a list with icons. */
  const list = (about: SheetTop) => (
    <View style={styles.box}>
      <View style={styles.top}>
        <View style={styles.picture}>{about.picture}</View>
        <View
          style={[
            styles.about,
            about.picture !== null && {
              marginLeft: about.size.width + spacing.md,
            },
          ]}
        >
          <Text
            style={styles.topTitle}
            numberOfLines={2}
            accessibilityRole="header"
          >
            {title}
          </Text>
          {about.line ? (
            <Text style={styles.line} numberOfLines={2}>
              {about.line}
            </Text>
          ) : null}
        </View>
      </View>
      <View style={[styles.scrolls, pinned.length === 0 && styles.foot]}>
        <ScrollView
          testID="menu-list"
          style={styles.shrinks}
          alwaysBounceVertical={false}
          scrollEventThrottle={32}
          onLayout={e => setView(e.nativeEvent.layout.height)}
          onContentSizeChange={(_, tall) => setContent(tall)}
          onScroll={e => setScrolled(e.nativeEvent.contentOffset.y)}
        >
          {/* In the list, so large text can never cut it off. */}
          {message ? <Text style={styles.under}>{message}</Text> : null}
          {children ? <View style={styles.divider}>{children}</View> : null}
          {actions.filter(action => !action.pinned).map(row)}
        </ScrollView>
        {goesOn ? (
          <View
            testID="menu-fade"
            pointerEvents="none"
            style={styles.fade}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            {Array.from({ length: FADE_BANDS }, (_, i) => (
              <View
                key={i}
                style={[styles.band, { opacity: (i + 1) / FADE_BANDS }]}
              />
            ))}
          </View>
        ) : null}
      </View>
      {pinned.length > 0 ? (
        <View style={styles.foot}>{pinned.map(row)}</View>
      ) : null}
    </View>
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
            paddingBottom: Math.max(insets.bottom, lift, spacing.sm),
            maxHeight: height - insets.top - spacing.sm - rise,
          },
        ]}
      >
        {top ? (
          list(top)
        ) : (
          // Scrolls once it would pass the top of the screen, at large text sizes say.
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
                onPress={() => choose(action)}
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
        )}
        {confirm ? (
          <Button
            title={confirm.title}
            variant={confirm.destructive ? 'danger' : 'primary'}
            onPress={() => {
              onClose();
              confirm.onPress();
              arm();
            }}
          />
        ) : null}
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            onCancel?.();
            close();
          }}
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
  /** Not clipped: the picture stands out of it. */
  box: {
    backgroundColor: colors.leaf,
    borderRadius: radius.lg,
    flexShrink: 1,
  },
  top: { padding: spacing.md },
  scrolls: { flexShrink: 1 },
  shrinks: { flexGrow: 0, flexShrink: 1 },
  foot: {
    borderBottomLeftRadius: radius.lg,
    borderBottomRightRadius: radius.lg,
    overflow: 'hidden',
  },
  fade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: sizes.row,
  },
  band: { flex: 1, backgroundColor: colors.leaf },
  picture: { position: 'absolute', left: spacing.md, bottom: spacing.md },
  about: {
    minHeight: sizes.menuTop,
    justifyContent: 'center',
    gap: spacing.xs,
  },
  topTitle: { ...type.headline, color: colors.ink },
  line: { ...type.subhead, color: colors.faded },
  under: {
    ...type.subhead,
    color: colors.faded,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
  },
  row: {
    minHeight: sizes.row,
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.row,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  radio: {
    width: sizes.menuIcon,
    height: sizes.menuIcon,
    borderRadius: radius.capsule,
    borderWidth: 1.5,
    borderColor: colors.faded,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOn: { borderColor: colors.buckram },
  dot: {
    width: sizes.menuIcon / 2,
    height: sizes.menuIcon / 2,
    borderRadius: radius.capsule,
    backgroundColor: colors.buckram,
  },
  words: { flex: 1, gap: 2 },
  rowText: { ...type.body, color: colors.ink },
  rowDetail: { ...type.subhead, color: colors.faded },
  value: { ...type.subhead, color: colors.faded },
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
