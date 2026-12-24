// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The whole crash report, before anything is done with it (spec F17). Opened only from the question
 * after a crash. Leaving the page, by any way, forgets the report.
 */
import React, { useEffect, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { FEEDBACK_EMAIL } from '../../config';
import { crashEmail } from '../../domain/feedback';
import { useCrashReport } from '../../stores/crashReport';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Group';
import { makeStyles, spacing } from '../../ui/theme';
import type { MeParams } from './MeNavigator';
import { openMail } from './openMail';
import { SettingsPage } from './SettingsPage';

const warn = (error: unknown) => console.warn('[crash]', error);

export function CrashReportScreen({
  navigation,
}: NativeStackScreenProps<MeParams, 'CrashReport'>) {
  const styles = useStyles();
  // Kept here too, so the words stay put while the page slides away.
  const [report] = useState(() => useCrashReport.getState().report ?? '');
  useEffect(() => () => useCrashReport.getState().forget(), []);

  async function email() {
    // With no mail app the page stays, so the words can still be copied.
    if (await openMail(crashEmail(FEEDBACK_EMAIL, report))) navigation.goBack();
  }

  return (
    <SettingsPage>
      <Text style={styles.intro}>
        This is everything in the report. It stays on this phone unless you
        email it.
      </Text>
      <View style={styles.part}>
        <Card>
          <Text selectable style={styles.report}>
            {report}
          </Text>
        </Card>
        <Text style={styles.note}>
          Addresses, emails, file names and quoted words are taken out.
        </Text>
      </View>
      <View style={styles.part}>
        <Button
          title="Email the report"
          onPress={() => {
            email().catch(warn);
          }}
        />
        <Button
          title="Don't send"
          variant="plain"
          onPress={() => navigation.goBack()}
        />
      </View>
      <Text style={[styles.note, styles.centred]}>
        Either way, the report is then deleted from this phone.
      </Text>
    </SettingsPage>
  );
}

const useStyles = makeStyles((colors, type) => ({
  intro: { ...type.body, color: colors.ink, paddingHorizontal: spacing.md },
  part: { gap: spacing.sm },
  report: {
    ...type.footnote,
    color: colors.ink,
    fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }),
  },
  note: {
    ...type.footnote,
    color: colors.faded,
    paddingHorizontal: spacing.md,
  },
  centred: { textAlign: 'center' },
}));
