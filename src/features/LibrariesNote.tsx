// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The other libraries, said once to a reader who chose Always allow before they came (2026-12-30,
 * user-approved pictures): until then only Open Library is asked. It opens by itself when nothing
 * else is going on, after anything else that is new. Those who are asked each time read it in the
 * question instead.
 */
import React, { useEffect, useState } from 'react';
import { BackHandler, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, {
  ReduceMotion,
  SlideInDown,
  SlideOutDown,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppearance } from '../stores/appearance';
import { useOtherLibraries } from '../stores/otherLibraries';
import { invitationDue, useSetupAgain } from '../stores/setupAgain';
import { useSyncAsk } from '../stores/syncAsk';
import { Button } from '../ui/Button';
import { Group, Row } from '../ui/Group';
import { duration } from '../ui/motion';
import { makeStyles, spacing } from '../ui/theme';
import { goTo } from './navigationRef';
import { useQuiet } from './useQuiet';

export const LIBRARIES_NOTE_MS = 1500;

const warn = (error: unknown) => console.warn('[libraries]', error);

export function LibrariesNoteHost({ wait }: { wait: boolean }) {
  const styles = useStyles();
  const always = useAppearance(
    state => state.restored && state.internet === 'always',
  );
  const told = useOtherLibraries(state => state.told);
  // One new thing at a launch: the setup's invitation and the note about sync come first.
  const others = useSetupAgain(
    state => !state.loaded || state.invited || invitationDue(state),
  );
  const syncNoted = useSyncAsk(state => state.noted);
  /** The note about sync was still to come when the app opened: this one waits for the next launch. */
  const [later, setLater] = useState(false);
  useEffect(() => {
    if (syncNoted === false) setLater(true);
  }, [syncNoted]);
  const quiet = useQuiet(wait);
  const [open, setOpen] = useState(false);
  const due =
    always && told === false && !others && !later && syncNoted === true;
  useEffect(() => {
    if (!due || !quiet || open) return undefined;
    const timer = setTimeout(() => setOpen(true), LIBRARIES_NOTE_MS);
    return () => clearTimeout(timer);
  }, [due, quiet, open]);
  if (!open) return null;
  const close = () => {
    setOpen(false);
    useOtherLibraries.getState().tell().catch(warn);
  };
  return (
    <Animated.View
      entering={SlideInDown.duration(duration.emphasized).reduceMotion(
        ReduceMotion.System,
      )}
      exiting={SlideOutDown.duration(duration.standard).reduceMotion(
        ReduceMotion.System,
      )}
      style={styles.page}
      accessibilityViewIsModal
      testID="libraries-note"
    >
      <Note
        onClose={close}
        onSettings={() => {
          close();
          goTo('Me', 'Privacy');
        }}
      />
    </Animated.View>
  );
}

function Note({
  onClose,
  onSettings,
}: {
  onClose: () => void;
  onSettings: () => void;
}) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => back.remove();
  });
  return (
    <View
      style={[
        styles.inside,
        { paddingTop: insets.top, paddingBottom: insets.bottom + spacing.md },
      ]}
    >
      <ScrollView contentContainerStyle={styles.words}>
        <Text style={styles.title} accessibilityRole="header">
          More libraries to ask
        </Text>
        <Text style={styles.text}>
          When Open Library doesn't know a book, Stoddle can now ask three
          others.
        </Text>
        <Group>
          <Row title="Inventaire" subtitle="Books from many countries" />
          <Row
            title="German National Library"
            subtitle="Books published in Germany"
          />
          <Row
            title="National Library of France"
            subtitle="Books published in France"
          />
        </Group>
        <Text style={styles.text}>
          They get the book's ISBN, or its title and author, or the words you
          type in Search. Nothing else is sent.
        </Text>
        <Text style={styles.text}>
          You chose Always allow, so this is on from now. You can change it in
          Settings, under Privacy & security.
        </Text>
      </ScrollView>
      <Button title="All right" onPress={onClose} />
      <Button title="Open Settings" variant="plain" onPress={onSettings} />
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  page: { ...StyleSheet.absoluteFill, backgroundColor: colors.paper },
  inside: { flex: 1, paddingHorizontal: spacing.md, gap: spacing.sm },
  words: { flexGrow: 1, justifyContent: 'center', gap: spacing.md },
  title: { ...type.ceremony, color: colors.ink },
  text: { ...type.body, color: colors.ink },
}));
