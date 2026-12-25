// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Give back (2026-12-02): the borrower tells the lender the book is on its way back, and picks
 * what goes with it. Everything starts off: nothing the reader wrote leaves without their tap.
 * Kinds the book has none of are left out.
 */
import React, { useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';

import type { OwnPage } from '../../domain/bookPages';
import type { LoanPass } from '../../domain/loans';
import type { GiveBackPick } from '../../stores/loans';
import { Button } from '../../ui/Button';
import { SwitchRow } from '../../ui/FormRows';
import { Group, Row } from '../../ui/Group';
import { makeStyles, radius, spacing, useColors } from '../../ui/theme';
import { PickPages } from './PickPage';

const NOTHING: GiveBackPick = {
  rating: false,
  review: false,
  quotes: false,
  notes: false,
  words: false,
};

const NO_PASS: LoanPass = { later: false, name: false };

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
  pages,
  toLater,
  onSend,
  onCancel,
}: {
  visible: boolean;
  /** Who the book goes back to. */
  name: string;
  /** Which kinds the book has anything of. */
  has: GiveBackPick;
  /** The pages the reader added; none when the other phone can't take them. */
  pages: readonly OwnPage[];
  /** The other phone knows what later readers may see (1.2). */
  toLater: boolean;
  onSend: (
    pick: GiveBackPick,
    more: { pages: string[]; pass: LoanPass },
  ) => void;
  onCancel: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const { height } = useWindowDimensions();
  const [pick, setPick] = useState<GiveBackPick>(NOTHING);
  const [chosen, setChosen] = useState<string[]>([]);
  const [choosing, setChoosing] = useState(false);
  const [pass, setPass] = useState<LoanPass>(NO_PASS);
  useEffect(() => {
    if (!visible) return;
    setPick(NOTHING);
    setChosen([]);
    setPass(NO_PASS);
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
          <Text style={styles.line}>{name} confirms when they have it.</Text>
          <ScrollView style={{ maxHeight: height * 0.55 }}>
            <View style={styles.groups}>
              {kinds.length > 0 || pages.length > 0 ? (
                <Group header="Send along with it">
                  {pages.length > 0 ? (
                    <Row
                      title="Your pages"
                      value={
                        chosen.length > 0
                          ? `${chosen.length} of ${pages.length}`
                          : 'None'
                      }
                      onPress={() => setChoosing(true)}
                    />
                  ) : null}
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
              {toLater && (kinds.length > 0 || pages.length > 0) ? (
                <Group header="Later readers">
                  <SwitchRow
                    title="Let later readers see these"
                    detail={`When ${name} lends the book again`}
                    value={pass.later}
                    onChange={later => setPass({ later, name: false })}
                    trackOn={colors.buckram}
                  />
                  {pass.later ? (
                    <SwitchRow
                      title="With my name"
                      detail="Otherwise it says “an earlier reader”"
                      value={pass.name}
                      onChange={on => setPass({ later: true, name: on })}
                      trackOn={colors.buckram}
                    />
                  ) : null}
                </Group>
              ) : null}
            </View>
          </ScrollView>
          <View style={styles.buttons}>
            <View style={styles.flex}>
              <Button title="Cancel" variant="plain" onPress={onCancel} />
            </View>
            <View style={styles.flex}>
              <Button
                title="Give back"
                onPress={() => onSend(pick, { pages: chosen, pass })}
              />
            </View>
          </View>
        </View>
      </View>
      <PickPages
        visible={choosing}
        pages={pages}
        chosen={chosen}
        onChange={setChosen}
        onClose={() => setChoosing(false)}
      />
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
  groups: { gap: spacing.md },
  buttons: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
}));
