// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import type { ComponentType, ReactNode } from 'react';
import { Text, View } from 'react-native';

import type { IconProps } from './icons';
import { makeStyles, sizes, spacing, useColors } from './theme';

const ICON_STROKE = 1.2;
const TEXT_WIDTH = 290;
const BUTTON_WIDTH = 200;

interface Props {
  icon: ComponentType<IconProps>;
  title: string;
  text?: string;
  /** The buttons, stacked with a gap between them. Log's empty library has three. */
  children?: ReactNode;
}

/** The one empty-state pattern: a line icon, a heading in the book font, one line and its buttons. */
export function EmptyState({ icon: Icon, title, text, children }: Props) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <View style={styles.empty}>
      <View style={styles.icon}>
        <Icon
          color={colors.faded}
          size={sizes.emptyIcon}
          strokeWidth={ICON_STROKE}
        />
      </View>
      <Text style={styles.title} accessibilityRole="header">
        {title}
      </Text>
      {text ? <Text style={styles.text}>{text}</Text> : null}
      {children ? <View style={styles.buttons}>{children}</View> : null}
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.paper,
  },
  icon: { marginBottom: spacing.sm },
  title: { ...type.headline2, color: colors.ink, textAlign: 'center' },
  text: {
    ...type.body,
    color: colors.faded,
    textAlign: 'center',
    maxWidth: TEXT_WIDTH,
  },
  // A gap between stacked buttons, so two never touch (1.0.0 fix).
  buttons: { minWidth: BUTTON_WIDTH, marginTop: spacing.row, gap: spacing.sm },
}));
