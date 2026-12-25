// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Setup's last page (1.2, user-approved pictures 2026-12-26): everything is saved, then the Importing
 * page shows until each cover has been looked for, so no book is met without one. With nothing to
 * wait for, no signal or Internet on Never it goes straight to the ending (`Ending`).
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';

import { useEnding } from '../../stores/ending';
import { useOnboardingDraft } from '../../stores/onboardingDraft';
import { useProfiles } from '../../stores/profiles';
import { useImporting } from '../../stores/importing';
import { WaveMist } from '../../ui/WaveMist';
import { makeStyles } from '../../ui/theme';
import { ImportingPage } from '../log/ImportingPage';
import { useImportCovers } from '../log/useImportCovers';
import { saveEverything } from './finishSetup';
import type { Saved } from './finishSetup';
import { SetupPage } from './SetupPage';

export function ClosingScreen() {
  const styles = useStyles();
  const covers = useImportCovers();
  const saved = useRef<Saved>({ profile: false, goals: false, picks: false });
  const running = useRef(false);
  const [wrong, setWrong] = useState(false);

  const end = useCallback(() => {
    const { draft, way } = useOnboardingDraft.getState();
    const active = useProfiles.getState().active();
    const who = way === 'restored' && active ? active : draft;
    useEnding.getState().play({
      name: who.name.trim(),
      handle: who.handle,
      symbol: who.symbol,
      colour: who.colour,
    });
  }, []);

  const run = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    setWrong(false);
    try {
      if (!(await saveEverything(saved.current))) {
        setWrong(true);
        return;
      }
      // Titles and page counts are only for what a file or a list brought in.
      const { broughtBooks } = useOnboardingDraft.getState();
      const not = await covers({ details: broughtBooks });
      // Details refused: the covers still come, by their own rule.
      if (not === '' && broughtBooks) useImporting.getState().begin(false);
      if (!useImporting.getState().open) end();
    } catch (error) {
      console.warn('[setup]', error);
      if (saved.current.picks) end();
      else setWrong(true);
    } finally {
      running.current = false;
    }
  }, [covers, end]);

  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => back.remove();
  }, []);
  useEffect(() => {
    run();
    // Once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (wrong)
    return (
      <SetupPage
        title="That didn't save."
        line="Your answers are still here."
        next="Try again"
        onNext={() => {
          run();
        }}
      />
    );
  return (
    <View style={styles.page} testID="closing">
      <WaveMist />
      <ImportingPage onOpen={end} />
    </View>
  );
}

const useStyles = makeStyles(colors => ({
  page: { ...StyleSheet.absoluteFill, backgroundColor: colors.paper },
}));
