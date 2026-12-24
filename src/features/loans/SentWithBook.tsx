// SPDX-License-Identifier: AGPL-3.0-or-later
/** What went with a lent book, and how far each part has come (1.2). */
import React from 'react';
import { Modal, ScrollView, Text, View } from 'react-native';

import type { SentLine } from '../../domain/loanFiles';
import { Group } from '../../ui/Group';
import { ProgressBar } from '../../ui/ProgressBar';
import { makeStyles, sizes, spacing } from '../../ui/theme';
import { CopyBar } from '../log/CopyBar';

function stateText({ label, state, percentage }: SentLine, name: string) {
  if (state === 'waiting') return 'Waiting its turn';
  if (state === 'going') return `Going across now, ${percentage}%`;
  const one = label.startsWith('Page ') || label === 'The cover';
  return `${name} has ${one ? 'this' : 'these'}`;
}

export function SentWithBook({
  visible,
  name,
  lines,
  onClose,
}: {
  visible: boolean;
  name: string;
  lines: readonly SentLine[];
  onClose: () => void;
}) {
  const styles = useStyles();
  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={styles.page} onAccessibilityEscape={onClose}>
        <CopyBar title={`Lent to ${name}`} onBack={onClose} />
        <ScrollView contentContainerStyle={styles.content}>
          <Group
            header="Sent with the book"
            footer={
              lines.every(line => line.state === 'there')
                ? null
                : 'Keep both phones close. If you part before it is done, the rest goes when you next meet.'
            }
          >
            {lines.map(line => (
              <View
                key={line.label}
                style={styles.row}
                accessible
                accessibilityLabel={`${line.label}, ${stateText(line, name)}`}
              >
                <Text style={styles.label}>{line.label}</Text>
                <Text style={styles.state}>{stateText(line, name)}</Text>
                <ProgressBar value={line.percentage / 100} thin />
              </View>
            ))}
          </Group>
        </ScrollView>
      </View>
    </Modal>
  );
}

const useStyles = makeStyles((colors, type) => ({
  page: { flex: 1, backgroundColor: colors.paper },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  row: {
    minHeight: sizes.row,
    justifyContent: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.row,
  },
  label: { ...type.body, color: colors.ink },
  state: { ...type.footnote, color: colors.faded },
}));
