// SPDX-License-Identifier: AGPL-3.0-or-later
/** One import source's steps, from its (i) on Import a library (1.1). */
import React, { useRef } from 'react';
import { Linking, Text, View } from 'react-native';

import { Button } from '../../ui/Button';
import { Group } from '../../ui/Group';
import { GrowSheet } from '../../ui/GrowSheet';
import { makeStyles, spacing } from '../../ui/theme';
import type { ImportSourceGuide, ImportStep } from './importSources';

export function ImportSourceSheet({
  source,
  onClose,
}: {
  /** Null closes it. */
  source: ImportSourceGuide | null;
  onClose: () => void;
}) {
  const styles = useStyles();
  // Kept while it closes, so it doesn't empty on the way down.
  const last = useRef(source);
  if (source) last.current = source;
  const shown = last.current;
  if (!shown) return null;
  const { page, stays } = shown;
  return (
    <GrowSheet
      visible={source !== null}
      from={null}
      title={shown.name}
      done
      onClose={onClose}
    >
      {page && (
        <Button
          title={page.title}
          variant="plain"
          onPress={() => {
            Linking.openURL(page.url).catch(() => {});
          }}
        />
      )}
      <Steps header="Get your file" steps={shown.get} from={1} />
      <Steps
        header="Bring it into Stoddle"
        steps={shown.bring}
        from={shown.get.length + 1}
      />
      <View style={styles.about}>
        <Text style={styles.heading} accessibilityRole="header">
          What comes with it
        </Text>
        {shown.across.map(text => (
          <Text key={text} style={styles.text}>
            {text}
          </Text>
        ))}
      </View>
      {stays && (
        <View style={styles.about}>
          <Text style={styles.heading} accessibilityRole="header">
            {stays.title}
          </Text>
          <Text style={styles.text}>{stays.text}</Text>
        </View>
      )}
    </GrowSheet>
  );
}

function Steps({
  header,
  steps,
  from,
}: {
  header: string;
  steps: ImportStep[];
  /** The first step's number. */
  from: number;
}) {
  const styles = useStyles();
  return (
    <Group header={header}>
      <View style={styles.steps}>
        {steps.map((step, i) => (
          <View key={step.text} style={styles.step} accessible>
            <Text style={styles.number}>{from + i}</Text>
            <View style={styles.words}>
              <Text style={styles.stepText}>
                {step.text.split('*').map((part, at) =>
                  // Every second part was between asterisks.
                  at % 2 === 1 ? (
                    <Text key={part} style={styles.strong}>
                      {part}
                    </Text>
                  ) : (
                    part
                  ),
                )}
              </Text>
              {step.note && <Text style={styles.note}>{step.note}</Text>}
            </View>
          </View>
        ))}
      </View>
    </Group>
  );
}

const useStyles = makeStyles((colors, type, fonts) => ({
  steps: { padding: spacing.md, gap: spacing.md },
  step: { flexDirection: 'row', gap: spacing.row },
  number: {
    ...type.bodySerif,
    fontFamily: fonts.semiBold,
    color: colors.buckram,
    minWidth: spacing.card,
  },
  words: { flex: 1, gap: spacing.xs },
  stepText: { ...type.bodySerif, color: colors.ink },
  strong: { fontFamily: fonts.semiBold },
  note: { ...type.footnote, color: colors.faded },
  about: { gap: spacing.xs, paddingHorizontal: spacing.md },
  heading: { ...type.heading, color: colors.ink },
  text: { ...type.sheetMessage, color: colors.faded },
}));
