// SPDX-License-Identifier: AGPL-3.0-or-later
import React, { useState } from 'react';
import { Pressable, Text, TextInput } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import {
  cleanHandle,
  handleProblem,
  suggestHandle,
} from '../../domain/profiles';
import { validateDisplayName } from '../../domain/validate';
import { useOnboardingDraft } from '../../stores/onboardingDraft';
import { makeStyles, spacing, useColors } from '../../ui/theme';
import type { OnboardingParams } from './OnboardingNavigator';
import { StepLayout } from './StepLayout';

type Props = NativeStackScreenProps<OnboardingParams, 'Name'>;

export function NameScreen({ navigation }: Props) {
  const styles = useStyles();
  const colors = useColors();
  const { draft, handleEdited, patch, setHandleEdited } = useOnboardingDraft();
  const [editing, setEditing] = useState(handleEdited);
  const problem = handleProblem(draft.handle, []);
  const valid = validateDisplayName(draft.name) && problem === null;

  function setName(name: string) {
    patch(handleEdited ? { name } : { name, handle: suggestHandle(name, []) });
  }

  function next() {
    if (valid) navigation.navigate('Look');
  }

  return (
    <StepLayout
      step={1}
      title="What's your name?"
      hint="The people you read with see this."
      onBack={() => navigation.goBack()}
      onNext={next}
      nextDisabled={!valid}
    >
      <TextInput
        accessibilityLabel="Your name"
        autoFocus
        autoCapitalize="words"
        autoCorrect={false}
        maxLength={32}
        onChangeText={setName}
        onSubmitEditing={next}
        placeholder="Name"
        placeholderTextColor={colors.faint}
        returnKeyType="next"
        style={styles.name}
        textContentType="givenName"
        value={draft.name}
      />
      {editing ? (
        <TextInput
          accessibilityLabel="Handle"
          autoCapitalize="none"
          autoCorrect={false}
          autoFocus
          maxLength={20}
          onChangeText={text => patch({ handle: cleanHandle(text) })}
          style={styles.handleInput}
          value={draft.handle}
        />
      ) : (
        draft.name.trim() !== '' && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Edit handle"
            onPress={() => {
              setHandleEdited(true);
              setEditing(true);
            }}
            hitSlop={spacing.sm}
          >
            <Text style={styles.handle}>@{draft.handle}</Text>
          </Pressable>
        )
      )}
      {editing && problem && draft.handle !== '' && (
        <Text style={styles.problem}>{problem}</Text>
      )}
      {editing && problem === null && (
        <Text style={styles.note}>
          Your @handle. Letters, numbers and _ work.
        </Text>
      )}
    </StepLayout>
  );
}

const useStyles = makeStyles((colors, type) => ({
  name: {
    ...type.title1,
    color: colors.ink,
    borderBottomWidth: 1,
    borderBottomColor: colors.rule,
    paddingVertical: spacing.sm,
    marginTop: spacing.lg,
  },
  handle: { ...type.body, color: colors.faded },
  handleInput: {
    ...type.body,
    color: colors.ink,
    borderBottomWidth: 1,
    borderBottomColor: colors.rule,
    paddingVertical: spacing.xs,
  },
  problem: { ...type.footnote, color: colors.danger },
  note: { ...type.footnote, color: colors.faded },
}));
