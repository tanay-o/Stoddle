// SPDX-License-Identifier: AGPL-3.0-or-later
import React, { useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { validateDisplayName } from '../../domain/validate';
import { changeMyName } from '../../stores/circles';
import { useIdentity } from '../../stores/identity';
import { PageScroll } from '../../ui/PageScroll';
import { Button } from '../../ui/Button';
import { TextRow } from '../../ui/FormRows';
import { Group } from '../../ui/Group';
import { makeStyles, spacing } from '../../ui/theme';
import type { MeParams } from './MeNavigator';
import { useDialInset } from '../../ui/dialInset';

type Props = NativeStackScreenProps<MeParams, 'Name'>;

/** Change your display name. Circles see the new one when they next sync with this phone. */
export function NameEditScreen({ navigation }: Props) {
  const styles = useStyles();
  // The dial floats over the screen: the content ends above it.
  const dialPad = useDialInset();
  const current = useIdentity(state => state.name) ?? '';
  const [name, setName] = useState(current);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const valid = validateDisplayName(name);
  const changed = name.trim() !== current;

  function save() {
    setBusy(true);
    setFailed(false);
    changeMyName(name)
      .then(saved => {
        setBusy(false);
        if (saved) navigation.goBack();
      })
      .catch(error => {
        setBusy(false);
        console.warn('[name]', error);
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
          name.length > 0 && !valid
            ? 'Use 2 to 32 characters.'
            : failed
            ? "Your name didn't save. Try again."
            : "Your circles see this. They get the new name the next time you're near each other."
        }
        footerTone={failed || (name.length > 0 && !valid) ? 'danger' : 'muted'}
      >
        <TextRow
          label="Name"
          value={name}
          autoFocus
          autoCapitalize="words"
          autoCorrect={false}
          maxLength={32}
          onChangeText={setName}
          returnKeyType="done"
          onSubmitEditing={() => valid && changed && save()}
          placeholder="Name"
        />
      </Group>
      <Button
        title="Save"
        busy={busy}
        disabled={!valid || !changed}
        onPress={save}
      />
    </PageScroll>
  );
}

const useStyles = makeStyles(colors => ({
  scroll: { flex: 1, backgroundColor: colors.paper },
  content: { padding: spacing.md, gap: spacing.lg },
}));
