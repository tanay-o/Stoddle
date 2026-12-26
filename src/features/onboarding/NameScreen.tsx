// SPDX-License-Identifier: AGPL-3.0-or-later
import React, { useCallback, useState } from 'react';
import { BackHandler, Pressable, Text, TextInput } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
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
import { SetupPage } from './SetupPage';
import { useLeaveSetup } from './useLeaveSetup';
import { useSetupNext } from './useSetupNext';

type Props = NativeStackScreenProps<OnboardingParams, 'Name'>;

/** Setup's first question: one large field, with the @handle it makes under it. */
export function NameScreen({ navigation }: Props) {
  const styles = useStyles();
  const colors = useColors();
  const { draft, handleEdited, patch, setHandleEdited } = useOnboardingDraft();
  const [editing, setEditing] = useState(handleEdited);
  const way = useOnboardingDraft(state => state.way);
  const goOn = useSetupNext('name');
  const leave = useLeaveSetup();
  const first = way === 'first';
  useFocusEffect(
    useCallback(() => {
      if (first) return undefined;
      const back = BackHandler.addEventListener('hardwareBackPress', () => {
        leave();
        return true;
      });
      return () => back.remove();
    }, [first, leave]),
  );
  // A profile taken again keeps its own handle, whatever else it is checked against.
  const problem = handleProblem(draft.handle, []);
  const valid = validateDisplayName(draft.name) && problem === null;

  function setName(name: string) {
    // A profile you have keeps its @handle when its name changes.
    patch(
      handleEdited || way === 'keep'
        ? { name }
        : { name, handle: suggestHandle(name, []) },
    );
  }

  function next() {
    if (valid) goOn();
  }

  return (
    <SetupPage
      page="name"
      title="What's your name?"
      onBack={first ? () => navigation.goBack() : leave}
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
        cursorColor={colors.buckram}
        selectionColor={colors.buckram}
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
    </SetupPage>
  );
}

const useStyles = makeStyles((colors, type) => ({
  name: {
    ...type.title2,
    // Its own line height would cut the letters off on Android.
    lineHeight: undefined,
    color: colors.ink,
    textAlign: 'center',
    paddingVertical: spacing.sm,
    marginTop: spacing.xl,
    borderBottomWidth: 1,
    borderBottomColor: colors.rule,
  },
  handle: { ...type.body, color: colors.faded, textAlign: 'center' },
  handleInput: {
    ...type.body,
    color: colors.ink,
    textAlign: 'center',
    borderBottomWidth: 1,
    borderBottomColor: colors.rule,
    paddingVertical: spacing.xs,
  },
  problem: { ...type.footnote, color: colors.danger, textAlign: 'center' },
  note: { ...type.footnote, color: colors.faded, textAlign: 'center' },
}));
