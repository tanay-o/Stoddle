// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * TEMPORARY (1.2, step 7a): two sample pages, to try the text field and the things to stick on a
 * page before the rest is built. Nothing here is saved. It goes when pages can be added.
 */
import React, { useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { stickOn } from '../../domain/stuck';
import type { Stuck } from '../../domain/stuck';
import { makeStyles, radius, sizes, spacing } from '../../ui/theme';
import { PageEditor } from './PageEditor';
import type { EditedPage } from './PageEditor';
import { StationeryStore } from './StationeryStore';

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
  const [adding, setAdding] = useState(false);
  const [stuck, setStuck] = useState<readonly (readonly Stuck[])[]>([[], []]);
  const count = useRef(0);
  const stick = (next: readonly Stuck[]) =>
    setStuck(all => all.map((here, i) => (i === at ? next : here)));
  return (
    <View style={[StyleSheet.absoluteFill, styles.all]}>
      <PageEditor
        key={at}
        page={SAMPLES[at]}
        seed={seed}
        stuck={stuck[at]}
        onStuck={stick}
        onAdd={() => setAdding(true)}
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
      {adding && (
        <StationeryStore
          onPick={item => {
            count.current += 1;
            stick([
              ...stuck[at],
              stickOn(stuck[at], item, `trial-${count.current}`),
            ]);
            setAdding(false);
          }}
          onClose={() => setAdding(false)}
        />
      )}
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
