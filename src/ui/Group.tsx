// SPDX-License-Identifier: AGPL-3.0-or-later
import React, { Children, Fragment, isValidElement } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import type { ReactNode } from 'react';

import { Badge, Tag } from './Badge';
import { CheckIcon, ChevronRightIcon } from './icons';
import {
  insets,
  makeStyles,
  opacity,
  radius,
  sizes,
  spacing,
  tabular,
  useColors,
} from './theme';
import type { HoldProps } from './hold';

interface GroupProps {
  /** Shown in sentence case, as written. */
  header?: string;
  footer?: string | null;
  footerTone?: 'muted' | 'danger' | 'success';
  /** Where the separators start, so they line up with the row text. One of `insets`. */
  inset?: number;
  children?: ReactNode;
}

/** An inset grouped section: leaf rows on paper, with a quiet header and footer. */
export function Group({
  header,
  footer,
  footerTone = 'muted',
  inset = insets.plain,
  children,
}: GroupProps) {
  const styles = useStyles();
  const rows = Children.toArray(children).filter(isValidElement);
  return (
    <View style={styles.group}>
      {header && (
        <Text style={styles.header} accessibilityRole="header">
          {header}
        </Text>
      )}
      {rows.length > 0 && (
        <View style={styles.card}>
          {rows.map((row, index) => (
            <Fragment key={row.key ?? index}>
              {index > 0 && (
                <View style={[styles.separator, { marginLeft: inset }]} />
              )}
              {row}
            </Fragment>
          ))}
        </View>
      )}
      {footer ? (
        <Text
          style={[
            styles.footer,
            footerTone === 'danger' && styles.footerDanger,
            footerTone === 'success' && styles.footerSuccess,
          ]}
        >
          {footer}
        </Text>
      ) : null}
    </View>
  );
}

/** A leaf card for content that isn't rows. Padded 20, as every card is. */
export function Card({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const styles = useStyles();
  return (
    <View style={[styles.card, styles.cardPadded, style]}>{children}</View>
  );
}

interface RowProps {
  title: string;
  /** Sets the title in the book font, for circle names. */
  serif?: boolean;
  /** One or more quiet lines under the title. */
  subtitle?: string | (string | null | undefined)[] | null;
  /** Faded text on the right, such as a setting's current value. */
  value?: string | null;
  left?: ReactNode;
  right?: ReactNode;
  badge?: number;
  tag?: string | null;
  chevron?: boolean;
  /** One of a set of choices: a radio button, checked when true. */
  selected?: boolean;
  /** accent: a buckram action row. danger: a destructive action row. */
  tone?: 'default' | 'accent' | 'danger';
  centered?: boolean;
  /** Tints the row, for your own place on the board. */
  own?: boolean;
  /** Strikes the title through, for something cancelled. */
  struck?: boolean;
  onPress?: () => void;
  /** What holding the row does (`holdProps`). */
  hold?: HoldProps;
  disabled?: boolean;
  accessibilityLabel?: string;
}

export function Row({
  title,
  serif,
  subtitle,
  value,
  left,
  right,
  badge,
  tag,
  chevron,
  selected,
  tone = 'default',
  centered,
  own,
  struck,
  onPress,
  hold,
  disabled,
  accessibilityLabel,
}: RowProps) {
  const colors = useColors();
  const styles = useStyles();
  const titleColor =
    tone === 'accent'
      ? colors.buckram
      : tone === 'danger'
      ? colors.danger
      : colors.ink;
  const lines = (Array.isArray(subtitle) ? subtitle : [subtitle]).filter(
    (line): line is string => Boolean(line),
  );
  const content = (
    <>
      {left}
      <View style={[styles.text, centered && styles.centered]}>
        <Text
          style={[
            serif ? styles.serifTitle : styles.title,
            { color: titleColor },
            struck && styles.struck,
          ]}
          numberOfLines={2}
        >
          {title}
        </Text>
        {lines.map(line => (
          <Text key={line} style={styles.subtitle} numberOfLines={2}>
            {line}
          </Text>
        ))}
      </View>
      {value ? <Text style={styles.value}>{value}</Text> : null}
      {badge ? <Badge count={badge} /> : null}
      {tag ? <Tag label={tag} /> : null}
      {right}
      {selected && <CheckIcon color={colors.buckram} size={sizes.rowIcon} />}
      {chevron && <ChevronRightIcon color={colors.faint} size={18} />}
    </>
  );
  if (!onPress) {
    return <View style={[styles.row, own && styles.own]}>{content}</View>;
  }
  return (
    <Pressable
      accessibilityRole={selected === undefined ? 'button' : 'radio'}
      accessibilityLabel={
        accessibilityLabel ?? (selected === undefined ? undefined : title)
      }
      accessibilityState={{ disabled, selected }}
      disabled={disabled}
      onPress={onPress}
      {...hold}
      style={({ pressed }) => [
        styles.row,
        own && styles.own,
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      {content}
    </Pressable>
  );
}

const useStyles = makeStyles((colors, type) => ({
  group: { gap: 6 },
  header: {
    ...type.footnote,
    color: colors.faded,
    paddingHorizontal: spacing.md,
  },
  card: {
    backgroundColor: colors.leaf,
    borderRadius: radius.md,
    overflow: 'hidden',
  },
  cardPadded: { padding: spacing.card, gap: spacing.row },
  separator: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.rule,
  },
  footer: {
    ...type.footnote,
    color: colors.faded,
    paddingHorizontal: spacing.md,
  },
  footerDanger: { color: colors.danger },
  footerSuccess: { color: colors.success },
  row: {
    minHeight: sizes.row,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.row,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    backgroundColor: colors.leaf,
  },
  own: { backgroundColor: colors.buckramSoft },
  pressed: { backgroundColor: colors.pressed },
  disabled: { opacity: opacity.disabled },
  text: { flex: 1, gap: 2 },
  centered: { alignItems: 'center' },
  title: { ...type.body },
  serifTitle: { ...type.title3 },
  struck: { textDecorationLine: 'line-through', color: colors.faded },
  subtitle: { ...type.footnote, color: colors.faded },
  value: { ...type.body, ...tabular, color: colors.faded },
}));
