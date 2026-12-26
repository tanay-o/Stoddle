// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Start over (1.2): what comes back and what goes for good, then Save a copy, and only then Hold to
 * erase. Setup opens after it with the copy ready (`BringBackScreen`).
 */
import React, { useEffect, useRef, useState } from 'react';
import { BackHandler, StyleSheet, Text, View } from 'react-native';

import { useCircles } from '../../stores/circles';
import { circlesLeftAlone, useStartOver } from '../../stores/startOver';
import { Button } from '../../ui/Button';
import { EdgeBack } from '../../ui/EdgeSwipe';
import { haptics } from '../../ui/haptics';
import { HoldToConfirm } from '../../ui/HoldToConfirm';
import { CheckIcon } from '../../ui/icons';
import { makeStyles, radius, sizes, spacing, useColors } from '../../ui/theme';
import { SetupPage } from './SetupPage';

const HOLD_MS = 2000;

export function StartOverPage({ onLeave }: { onLeave: () => void }) {
  const styles = useStyles();
  const colors = useColors();
  const saved = useStartOver(state => state.copy !== null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [alone, setAlone] = useState<string[]>([]);
  const circles = useCircles(state => state.circles);
  const erasing = useRef(false);

  useEffect(() => {
    let live = true;
    circlesLeftAlone()
      .then(ids => live && setAlone(ids))
      .catch(e => console.warn('[setup]', e));
    return () => {
      live = false;
    };
  }, []);

  const cancel = () => {
    if (busy) return;
    useStartOver.getState().forget();
    onLeave();
  };
  const leave = useRef(cancel);
  leave.current = cancel;
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      leave.current();
      return true;
    });
    return () => back.remove();
  }, []);

  async function run(job: () => Promise<unknown>, sorry: string) {
    setBusy(true);
    setError(null);
    try {
      await job();
    } catch (e) {
      console.warn('[setup]', e);
      setError(sorry);
    } finally {
      setBusy(false);
    }
  }
  const save = () =>
    run(async () => {
      if (await useStartOver.getState().save()) haptics.saved();
    }, "The copy didn't save. Nothing was erased, so you can try again.");
  const erase = () => {
    if (erasing.current) return;
    erasing.current = true;
    run(
      () => useStartOver.getState().erase(),
      "That didn't work. The copy you saved is safe.",
    ).finally(() => {
      erasing.current = false;
    });
  };

  const names = alone.map(
    id => circles.find(circle => circle.id === id)?.name ?? 'A circle',
  );
  return (
    <EdgeBack
      onBack={cancel}
      disabled={busy}
      style={whole.page}
      testID="start-over"
    >
      <SetupPage
        title="Start over"
        onBack={cancel}
        backDisabled={busy}
        note={error}
        action={
          saved ? (
            <HoldToConfirm
              label="Hold to erase this phone"
              holdMs={HOLD_MS}
              ticks={8}
              danger
              disabled={busy}
              onConfirm={erase}
            />
          ) : (
            <Button
              title="Save a copy first"
              busy={busy}
              onPress={() => {
                save();
              }}
            />
          )
        }
        skip="Cancel"
        onSkip={cancel}
      >
        <View style={styles.box}>
          <Text style={styles.head}>Comes back</Text>
          <Text style={styles.text}>
            Books, sessions, quotes, words, lists, your copies and their photos,
            goals, Bloom and profiles.
          </Text>
        </View>
        <View style={styles.box}>
          <Text style={[styles.head, styles.gone]}>Goes for good</Text>
          <Text style={styles.text}>
            Circles, friends, messages, meetups, and the link to books on loan.
          </Text>
          {names.map((name, i) => (
            <Text key={alone[i]} style={styles.text}>
              {name} would have no admin. Make someone else one first.
            </Text>
          ))}
        </View>
        {saved ? (
          <View style={styles.saved} accessibilityLiveRegion="polite">
            <CheckIcon color={colors.buckram} size={sizes.rowIcon} />
            <Text style={styles.savedText}>Your copy is saved.</Text>
          </View>
        ) : null}
      </SetupPage>
    </EdgeBack>
  );
}

const useStyles = makeStyles((colors, type) => ({
  box: {
    backgroundColor: colors.leaf,
    borderRadius: radius.bubble,
    padding: spacing.md,
    gap: spacing.xs,
  },
  head: { ...type.headline, color: colors.ink },
  gone: { color: colors.danger },
  saved: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  savedText: { ...type.headline, color: colors.buckram, flexShrink: 1 },
  text: { ...type.body, color: colors.faded },
}));

const whole = StyleSheet.create({ page: { flex: 1 } });
