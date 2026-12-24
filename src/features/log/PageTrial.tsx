// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * TEMPORARY (1.2, step 7a): two sample pages, to try the text field on a phone before the rest is
 * built. Nothing here is saved. It goes when pages can be added.
 */
import React, { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { makeStyles, radius, sizes, spacing } from '../../ui/theme';
import { PageEditor } from './PageEditor';
import type { EditedPage } from './PageEditor';

const SAMPLES: readonly (EditedPage & { name: string })[] = [
  {
    name: 'Handwriting',
    key: 'trial-hand',
    page: 84,
    heading: 'You thought',
    hand: 'written',
    text: 'The first worm! Read this bit aloud to Theo.\nयह पन्ना दोबारा पढ़ना है।',
    marks: [{ start: 4, end: 15, colour: 'pink' }],
  },
  {
    name: 'Printed',
    key: 'trial-print',
    page: 8,
    heading: 'You kept this',
    hand: 'printed',
    text: '“Fear is the mind-killer.”',
    marks: [{ start: 1, end: 5, colour: 'yellow' }],
  },
];

export function PageTrial({
  seed,
  onDone,
}: {
  seed: string;
  onDone: () => void;
}) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const [at, setAt] = useState(0);
  return (
    <View style={[StyleSheet.absoluteFill, styles.all]}>
      <PageEditor
        key={at}
        page={SAMPLES[at]}
        seed={seed}
        onChange={() => {}}
        onAction={(id, words) =>
          Alert.alert(id === 'quote' ? 'Keep Quote' : 'Save Word', words)
        }
        onDone={onDone}
      />
      <View style={[styles.foot, { bottom: insets.bottom + spacing.md }]}>
        {SAMPLES.map(({ name }, i) => (
          <Pressable
            key={name}
            accessibilityRole="button"
            accessibilityState={{ selected: i === at }}
            onPress={() => setAt(i)}
            style={[styles.choice, i === at && styles.chosen]}
          >
            <Text style={styles.name}>{name}</Text>
          </Pressable>
        ))}
        <Text style={styles.note}>A trial: nothing here is saved.</Text>
      </View>
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  all: { zIndex: 2 },
  foot: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    zIndex: 3,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  choice: {
    minHeight: sizes.minTap,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderRadius: radius.capsule,
  },
  chosen: { backgroundColor: colors.leaf },
  name: { ...type.headline, color: colors.ink },
  note: {
    ...type.footnote,
    color: colors.faded,
    width: '100%',
    textAlign: 'center',
  },
}));
