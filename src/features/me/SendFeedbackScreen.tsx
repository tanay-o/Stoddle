// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Settings → General → Send feedback (spec F17). Each row opens another app and the app itself
 * sends nothing.
 */
import React from 'react';
import { Linking, Platform, Text } from 'react-native';

import {
  APP_ID,
  FEEDBACK_EMAIL,
  PLAY_REVIEWS_PUBLIC,
  SOURCE_URL,
} from '../../config';
import { feedbackEmail, playStoreUrls } from '../../domain/feedback';
import { appLines } from '../../stores/crashReport';
import { Group, Row } from '../../ui/Group';
import { CodeIcon, MailIcon, PlayIcon } from '../../ui/icons';
import { insets, makeStyles, sizes, spacing, useColors } from '../../ui/theme';
import { openMail } from './openMail';
import { SettingsPage } from './SettingsPage';

const warn = (error: unknown) => console.warn('[feedback]', error);

async function openPlay(): Promise<void> {
  const [inStore, onWeb] = playStoreUrls(APP_ID);
  // A phone without the Play Store has nothing for its own kind of link.
  await Linking.openURL(inStore).catch(() => Linking.openURL(onWeb));
}

export function SendFeedbackScreen() {
  const styles = useStyles();
  const colors = useColors();
  const icon = { color: colors.buckram, size: sizes.rowIcon };
  return (
    <SettingsPage>
      <Text style={styles.intro}>
        Something broken, or something you'd like? Tell us.
      </Text>
      <Group
        inset={insets.icon}
        footer="Each opens another app. Nothing goes until you send it there. The email has your app version, phone and system at the foot, and you can delete them."
      >
        {Platform.OS === 'android' && (
          <Row
            left={<PlayIcon {...icon} />}
            title="Google Play"
            subtitle={
              PLAY_REVIEWS_PUBLIC
                ? 'Reviews there are public'
                : 'Private during the test'
            }
            chevron
            onPress={() => {
              openPlay().catch(warn);
            }}
          />
        )}
        <Row
          left={<MailIcon {...icon} />}
          title="Email"
          subtitle={FEEDBACK_EMAIL}
          chevron
          onPress={() => {
            openMail(feedbackEmail(FEEDBACK_EMAIL, appLines())).catch(warn);
          }}
        />
        <Row
          left={<CodeIcon {...icon} />}
          title="GitHub"
          subtitle="Public, and needs a GitHub account"
          chevron
          onPress={() => {
            Linking.openURL(`${SOURCE_URL}/issues`).catch(warn);
          }}
        />
      </Group>
    </SettingsPage>
  );
}

const useStyles = makeStyles((colors, type) => ({
  intro: {
    ...type.body,
    color: colors.ink,
    paddingHorizontal: spacing.md,
  },
}));
