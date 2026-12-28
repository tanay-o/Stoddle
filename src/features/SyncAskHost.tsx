// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What is said once about sync (1.2, user-approved pictures 2026-12-28). `FindMeAsk` draws the question
 * before the first Start sync; a sheet that can start sync holds one too, as iOS shows nothing over an
 * open sheet but its own. `SyncNoteHost` shows the note to a reader who had Stoddle before.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';

import { useIdentity } from '../stores/identity';
import { invitationDue, useSetupAgain } from '../stores/setupAgain';
import { useSyncAsk } from '../stores/syncAsk';
import { ActionSheet } from '../ui/ActionSheet';
import { makeStyles, spacing } from '../ui/theme';
import { wordsTop } from './me/friendParts';
import { TwoPhones } from './NearbyPicture';
import { beginSync } from './nearbyGate';
import { useQuiet } from './useQuiet';

const warn = (error: unknown) => console.warn('[sync]', error);
/** How long nothing else may be showing before the note opens. */
export const SYNC_NOTE_MS = 1200;

export function FindMeAsk() {
  const styles = useStyles();
  const [id, setId] = useState<number | null>(null);
  const asking = useSyncAsk(state => state.asking);
  const mine = useSyncAsk(
    state => id !== null && state.hosts[state.hosts.length - 1] === id,
  );
  useEffect(() => {
    const own = useSyncAsk.getState().addHost();
    setId(own);
    return () => useSyncAsk.getState().dropHost(own);
  }, []);
  const answer = (visible: boolean) => {
    useSyncAsk.getState().answer(visible).catch(warn);
  };
  return (
    <ActionSheet
      visible={asking && mine}
      title="Let people nearby find you?"
      top={wordsTop("You're hidden now")}
      actions={[]}
      confirm={{ title: 'Let them find me', onPress: () => answer(true) }}
      cancelTitle="Stay hidden"
      onCancel={() => answer(false)}
      // `confirm` closes first, then answers: a tap outside answers here, once that has had its turn.
      onClose={() => setTimeout(() => answer(false), 0)}
    >
      <TwoPhones hidden />
      <Text style={styles.words}>
        Two hidden phones never find each other, even when you're friends. If
        you say yes, people nearby see your name and picture too.
      </Text>
    </ActionSheet>
  );
}

export function SyncNoteHost({ wait }: { wait: boolean }) {
  const styles = useStyles();
  const noted = useSyncAsk(state => state.noted);
  const syncOff = useIdentity(state => state.sync === 'off');
  // The new setup's invitation comes first, and alone in its launch.
  const invited = useSetupAgain(
    state => !state.loaded || state.invited || invitationDue(state),
  );
  const quiet = useQuiet(wait);
  const [open, setOpen] = useState(false);
  const start = useRef(false);
  const due = noted === false && !invited;
  useEffect(() => {
    if (!due || open) return undefined;
    // They found Start sync by themselves.
    if (!syncOff) {
      useSyncAsk.getState().noteHandled().catch(warn);
      return undefined;
    }
    if (!quiet) return undefined;
    const timer = setTimeout(() => {
      setOpen(true);
      useSyncAsk.getState().noteHandled().catch(warn);
    }, SYNC_NOTE_MS);
    return () => clearTimeout(timer);
  }, [due, quiet, open, syncOff]);
  return (
    <ActionSheet
      visible={open}
      title="Sync waits for you now"
      top={wordsTop('New in this version')}
      actions={[]}
      confirm={{
        title: 'Start sync',
        onPress: () => {
          start.current = true;
        },
      }}
      cancelTitle="Not now"
      onClose={() => setOpen(false)}
      onDismissed={() => {
        if (!start.current) return;
        start.current = false;
        beginSync().catch(warn);
      }}
    >
      <View>
        <TwoPhones hidden={false} />
        <Text style={styles.words}>
          Stoddle no longer looks for phones nearby by itself. Start sync when
          you're with friends, and ask them to do the same. What you write waits
          on your phone until then.
        </Text>
      </View>
    </ActionSheet>
  );
}

const useStyles = makeStyles((colors, type) => ({
  words: {
    ...type.subhead,
    color: colors.faded,
    textAlign: 'center',
    paddingHorizontal: spacing.card,
    paddingBottom: spacing.card,
  },
}));
