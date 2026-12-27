// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Setup: which of the reader's answers go on the card others see (back in 1.2, user-approved
 * 2026-12-27). Each switch shows the answer itself; what was left empty isn't listed. A restored
 * profile is saved already, so its switches are saved as they are tapped.
 */
import React from 'react';
import { Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import {
  FORMAT_LABELS,
  PACE_LABELS,
  SHARE_FIELDS,
  SHARE_LABELS,
  profileFromDraft,
} from '../../domain/profiles';
import type { ReaderProfile, ShareField } from '../../domain/profiles';
import { useOnboardingDraft } from '../../stores/onboardingDraft';
import { useProfiles } from '../../stores/profiles';
import { Avatar } from '../../ui/Avatar';
import { SwitchRow } from '../../ui/FormRows';
import { Group } from '../../ui/Group';
import { haptics } from '../../ui/haptics';
import { makeStyles, sizes, spacing, useColors } from '../../ui/theme';
import { hasData } from '../me/hasData';
import type { OnboardingParams } from './OnboardingNavigator';
import { SetupPage } from './SetupPage';
import { useSetupNext } from './useSetupNext';

type Props = NativeStackScreenProps<OnboardingParams, 'Share'>;

const FEW = 3;

/** The first few, the first word's capital kept: "Hiking, coffee, film and 2 more". */
function few(items: readonly string[]): string {
  const words = items
    .slice(0, FEW)
    .map((item, i) => (i === 0 ? item : item.toLowerCase()))
    .join(', ');
  return items.length > FEW ? `${words} and ${items.length - FEW} more` : words;
}

/** The reader's own answer, where it is short enough to stand for itself. */
function answerOf(p: ReaderProfile, field: ShareField): string {
  if (field === 'formats') return few(p.formats.map(f => FORMAT_LABELS[f]));
  if (field === 'pace' && p.pace) return PACE_LABELS[p.pace];
  if (field === 'languages')
    return p.languages.length > FEW
      ? `${p.languages.slice(0, FEW).join(', ')} and ${
          p.languages.length - FEW
        } more`
      : p.languages.join(', ');
  if (field === 'interests') return few(p.interests);
  return SHARE_LABELS[field];
}

export function ShareScreen({ navigation }: Props) {
  const colors = useColors();
  const styles = useStyles();
  const { draft, way, patch } = useOnboardingDraft();
  const active = useProfiles(state => state.active());
  const restored = way === 'restored' ? active : null;
  const profile = restored ?? profileFromDraft(draft, 'draft', 0);

  function share(field: ShareField, on: boolean) {
    haptics.tick();
    const shares = { ...profile.shares, [field]: on };
    if (restored)
      useProfiles
        .getState()
        .update(restored.id, { shares })
        .catch(error => console.warn('[setup]', error));
    else patch({ shares });
  }

  return (
    <SetupPage
      page="share"
      title="Who sees what?"
      line="Your name and picture always show."
      onBack={() => navigation.goBack()}
      onNext={useSetupNext('share')}
    >
      <Group footer="Change it any time on Me.">
        <View style={styles.head} accessible>
          <Avatar
            name={profile.name}
            seed={profile.handle}
            size={sizes.avatarLarge}
            look={{ symbol: profile.symbol, colour: profile.colour }}
          />
          <View style={styles.names}>
            <Text style={styles.name}>{profile.name}</Text>
            <Text style={styles.handle}>@{profile.handle}</Text>
          </View>
        </View>
        {SHARE_FIELDS.filter(field => hasData(profile, field)).map(field => (
          <SwitchRow
            key={field}
            title={answerOf(profile, field)}
            value={profile.shares[field]}
            onChange={on => share(field, on)}
            trackOn={colors.buckram}
          />
        ))}
      </Group>
    </SetupPage>
  );
}

const useStyles = makeStyles((colors, type) => ({
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
  },
  names: { flex: 1 },
  name: { ...type.headline, color: colors.ink },
  handle: { ...type.footnote, color: colors.faded },
}));
