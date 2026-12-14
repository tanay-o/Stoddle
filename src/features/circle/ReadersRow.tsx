// SPDX-License-Identifier: AGPL-3.0-or-later
/** Under a circle book's title page: the members reading it, as small avatars and "4 reading". */
import React from 'react';
import { Text, View } from 'react-native';

import { makeStyles, sizes, spacing, tabular } from '../../ui/theme';
import { PersonAvatar } from '../PersonAvatar';

/** How many avatars show before "+N". */
export const MAX_READERS = 5;
/** How far each avatar tucks under the one before it. */
const OVERLAP = sizes.avatarSmall / 3;

export function ReadersRow({
  readers,
}: {
  readers: { address: string; name: string }[];
}) {
  const styles = useStyles();
  if (readers.length === 0) return null;
  const more = readers.length - MAX_READERS;
  return (
    <View
      style={styles.row}
      accessible
      accessibilityLabel={`${readers.length} reading`}
    >
      <View style={styles.faces}>
        {readers.slice(0, MAX_READERS).map((r, i) => (
          <View
            key={r.address}
            style={[styles.face, i > 0 && { marginLeft: -OVERLAP }]}
          >
            <PersonAvatar
              address={r.address}
              name={r.name}
              size={sizes.avatarSmall}
            />
          </View>
        ))}
      </View>
      {more > 0 && <Text style={styles.count}>{`+${more}`}</Text>}
      <Text style={styles.count}>{`${readers.length} reading`}</Text>
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  faces: { flexDirection: 'row' },
  face: {
    borderRadius: sizes.avatarSmall / 2 + 2,
    borderWidth: 2,
    borderColor: colors.paper,
  },
  count: { ...type.footnote, ...tabular, color: colors.faded },
}));
