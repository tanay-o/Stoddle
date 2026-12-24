// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * First launch: bring back profiles and books from a Stoddle export (Settings → Export your
 * data) instead of building a profile. The file is read on this phone; the same preview and
 * restore as Import. After a restore it skips the profile builder and goes to the Theme step.
 */
import React, { useState } from 'react';
import { Text } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { pickImportText } from '../../data/pickCsv';
import { looksLikeAppExport } from '../../domain/exportData';
import type { RestorePlan } from '../../domain/exportData';
import { planRestoreFrom, restore } from '../../stores/exportData';
import { useOnboardingDraft } from '../../stores/onboardingDraft';
import { useProfiles } from '../../stores/profiles';
import { Button } from '../../ui/Button';
import { haptics } from '../../ui/haptics';
import { makeStyles, spacing } from '../../ui/theme';
import { RESTORE_ERRORS, RestorePreview } from '../log/RestorePreview';
import { OnboardingLayout } from './OnboardingLayout';
import type { OnboardingParams } from './OnboardingNavigator';

type Props = NativeStackScreenProps<OnboardingParams, 'Restore'>;

type Step =
  | { kind: 'start'; error: string | null }
  | { kind: 'restore'; plan: RestorePlan; text: string };

const UNREADABLE = "Stoddle couldn't read that file.";

export function RestoreScreen({ navigation }: Props) {
  const styles = useStyles();
  const [step, setStep] = useState<Step>({ kind: 'start', error: null });
  const [busy, setBusy] = useState(false);

  async function choose() {
    setBusy(true);
    try {
      const text = await pickImportText();
      if (text === null) return;
      if (!looksLikeAppExport(text)) {
        setStep({ kind: 'start', error: RESTORE_ERRORS.NOT_STODDLE });
        return;
      }
      const planned = await planRestoreFrom(text);
      setStep(
        planned.ok
          ? { kind: 'restore', plan: planned.plan, text }
          : { kind: 'start', error: RESTORE_ERRORS[planned.error] },
      );
    } catch {
      setStep({ kind: 'start', error: UNREADABLE });
    } finally {
      setBusy(false);
    }
  }

  async function chooseMain(text: string, mainId: string) {
    setBusy(true);
    try {
      const planned = await planRestoreFrom(text, mainId);
      if (planned.ok) setStep({ kind: 'restore', plan: planned.plan, text });
    } catch {
      setStep({ kind: 'start', error: UNREADABLE });
    } finally {
      setBusy(false);
    }
  }

  async function runRestore(plan: RestorePlan) {
    setBusy(true);
    try {
      await restore(plan);
      const main = useProfiles.getState().active();
      if (!main) {
        setStep({ kind: 'start', error: 'That export has no profile in it.' });
        return;
      }
      // Onboarding finishes on the restored main profile; no new profile is made.
      useOnboardingDraft.getState().patch({ name: main.name });
      haptics.saved();
      navigation.navigate('Theme', { restored: true });
    } catch {
      setStep({
        kind: 'start',
        error:
          "The restore didn't work. Nothing was added, so you can try again.",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <OnboardingLayout
      onBack={() => navigation.goBack()}
      backDisabled={busy}
      footer={
        step.kind === 'start' ? (
          <>
            <Button
              title="Choose a file"
              busy={busy}
              onPress={() => choose()}
            />
            <Button
              title="Start fresh instead"
              variant="plain"
              onPress={() => navigation.replace('Name')}
            />
          </>
        ) : undefined
      }
    >
      <Text style={styles.title} accessibilityRole="header">
        Bring back your reading.
      </Text>
      {step.kind === 'start' && (
        <>
          <Text style={styles.hint}>
            Choose a file you made with Export your data, on this phone or
            another. It brings back your profiles, books, sessions and words.
            The file is read on your phone and sent nowhere.
          </Text>
          {step.error && <Text style={styles.error}>{step.error}</Text>}
        </>
      )}
      {step.kind === 'restore' && (
        <RestorePreview
          plan={step.plan}
          busy={busy}
          onMain={id => {
            if (busy || id === step.plan.mainId) return;
            chooseMain(step.text, id);
          }}
          onRestore={() => runRestore(step.plan)}
        />
      )}
    </OnboardingLayout>
  );
}

const useStyles = makeStyles((colors, type) => ({
  title: { ...type.ceremony, color: colors.ink, marginTop: spacing.md },
  hint: { ...type.body, color: colors.faded },
  error: { ...type.subhead, color: colors.danger, marginTop: spacing.sm },
}));
