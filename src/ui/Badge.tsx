// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { Text, View } from 'react-native';

import { makeStyles, tabular } from './theme';

const BADGE = 22;
const TAG = 20;

/** The one unread-count style: a buckram capsule with leaf text. */
export function Badge({ count }: { count: number }) {
  const styles = useStyles();
  if (count <= 0) return null;
  return (
    <View style={styles.badge}>
      <Text style={styles.badgeText}>{count > 99 ? '99+' : count}</Text>
    </View>
  );
}

/** A small label on a row, such as an RSVP: buckram on its soft tint. */
export function Tag({ label }: { label: string }) {
  const styles = useStyles();
  return (
    <View style={styles.tag}>
      <Text style={styles.tagText}>{label}</Text>
    </View>
  );
}

const useStyles = makeStyles((colors, type, fonts) => ({
  badge: {
    minWidth: BADGE,
    height: BADGE,
    borderRadius: BADGE / 2,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.buckram,
  },
  badgeText: {
    ...type.footnote,
    ...tabular,
    fontFamily: fonts.semiBold,
    color: colors.onAccent,
  },
  tag: {
    height: TAG,
    borderRadius: TAG / 2,
    paddingHorizontal: 7,
    justifyContent: 'center',
    backgroundColor: colors.buckramSoft,
  },
  tagText: {
    ...type.caption,
    fontFamily: fonts.semiBold,
    color: colors.buckram,
  },
}));
