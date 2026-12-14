// SPDX-License-Identifier: AGPL-3.0-or-later
import React, { useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { ABOUT_MAX, cleanAbout } from '../../domain/profile';
import { changeMyProfile } from '../../stores/circles';
import { useIdentity } from '../../stores/identity';
import { PageScroll } from '../../ui/PageScroll';
import { Button } from '../../ui/Button';
import { useDialInset } from '../../ui/dialInset';
import { TextRow } from '../../ui/FormRows';
import { Group } from '../../ui/Group';
import { makeStyles, spacing } from '../../ui/theme';
import type { MeParams } from './MeNavigator';

type Props = NativeStackScreenProps<MeParams, 'About'>;

/** The counter shows once this few characters are left. */
const COUNTER_FROM = 10;

export const ABOUT_FOOTER =
  'One line about you, such as "Slow reader, loves Russian novels". Your circles see it when they next sync with you.';

/** Change your About line, like Name: circles get it when they next sync with this phone. */
export function AboutEditScreen({ navigation }: Props) {
  const styles = useStyles();
  // The dial floats over the screen: the content ends above it.
  const dialPad = useDialInset();
  const current = useIdentity(state => state.about);
  const [about, setAbout] = useState(current);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const changed = cleanAbout(about) !== current;
  const left = ABOUT_MAX - Array.from(about).length;

  function save() {
    setBusy(true);
    setFailed(false);
    changeMyProfile({ about: cleanAbout(about) })
      .then(() => {
        setBusy(false);
        navigation.goBack();
      })
      .catch(error => {
        setBusy(false);
        console.warn('[about]', error);
        setFailed(true);
      });
  }

  return (
    <PageScroll
      style={styles.scroll}
      contentContainerStyle={[styles.content, { paddingBottom: dialPad }]}
      keyboardShouldPersistTaps="handled"
    >
      <Group
        footer={
          failed
            ? 'Unable to save your About. Try again.'
            : left <= COUNTER_FROM
            ? `${Math.max(left, 0)} left`
            : ABOUT_FOOTER
        }
        footerTone={failed ? 'danger' : 'muted'}
      >
        <TextRow
          label="About"
          value={about}
          autoFocus
          autoCapitalize="sentences"
          maxLength={ABOUT_MAX}
          onChangeText={setAbout}
          returnKeyType="done"
          onSubmitEditing={() => changed && save()}
          placeholder="Slow reader, loves Russian novels"
        />
      </Group>
      <Button title="Save" busy={busy} disabled={!changed} onPress={save} />
    </PageScroll>
  );
}

const useStyles = makeStyles(colors => ({
  scroll: { flex: 1, backgroundColor: colors.paper },
  content: { padding: spacing.md, gap: spacing.lg },
}));
