// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Give back (2026-12-02): the borrower tells the lender the book is on its way back, and picks
 * what goes with it. Everything starts off: nothing the reader wrote leaves without their tap.
 * Kinds the book has none of are left out.
 */
import React, { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import type { GiveBackPick } from '../../stores/loans';
import { Button } from '../../ui/Button';
import { SwitchRow } from '../../ui/FormRows';
import { Group } from '../../ui/Group';
import { makeStyles, radius, spacing, useColors } from '../../ui/theme';

const NOTHING: GiveBackPick = {
  rating: false,
  review: false,
  quotes: false,
  notes: false,
  words: false,
};

const TITLES: Record<keyof GiveBackPick, string> = {
  rating: 'Rating',
  review: 'Review',
  quotes: 'Quotes',
  notes: 'Notes',
  words: 'Words',
};

export function GiveBackSheet({
  visible,
  name,
  has,
  onSend,
  onCancel,
}: {
  visible: boolean;
  /** Who the book goes back to. */
  name: string;
  /** Which kinds the book has anything of. */
  has: GiveBackPick;
  onSend: (pick: GiveBackPick) => void;
  onCancel: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const [pick, setPick] = useState<GiveBackPick>(NOTHING);
  useEffect(() => {
    if (visible) setPick(NOTHING);
  }, [visible]);
  const kinds = (Object.keys(TITLES) as (keyof GiveBackPick)[]).filter(
    k => has[k],
  );

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
      statusBarTranslucent
    >
      <Pressable
        accessibilityLabel="Close"
        style={styles.backdrop}
        onPress={onCancel}
      />
      <View style={styles.centre} pointerEvents="box-none">
        <View style={styles.box} accessibilityViewIsModal>
          <Text style={styles.heading} accessibilityRole="header">
            Give back to {name}
          </Text>
          <Text style={styles.line}>
            {name} is asked to confirm they have it back.
          </Text>
          {kinds.length > 0 ? (
            <Group header="Send with the book:">
              {kinds.map(k => (
                <SwitchRow
                  key={k}
                  title={TITLES[k]}
                  value={pick[k]}
                  onChange={on => setPick(p => ({ ...p, [k]: on }))}
                  trackOn={colors.buckram}
                />
              ))}
            </Group>
          ) : null}
          <View style={styles.buttons}>
            <View style={styles.flex}>
              <Button title="Cancel" variant="plain" onPress={onCancel} />
            </View>
            <View style={styles.flex}>
              <Button title="Give Back" onPress={() => onSend(pick)} />
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const useStyles = makeStyles((colors, type) => ({
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: colors.scrim },
  centre: { flex: 1, justifyContent: 'center', padding: spacing.lg },
  box: {
    backgroundColor: colors.paper,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.md,
  },
  heading: { ...type.title3, color: colors.ink, textAlign: 'center' },
  line: { ...type.subhead, color: colors.faded, textAlign: 'center' },
  buttons: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
}));
