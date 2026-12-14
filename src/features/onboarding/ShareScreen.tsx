// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { SHARE_FIELDS, SHARE_LABELS, profileFromDraft } from '../../domain/profiles';
import type { ReaderProfile, ShareField } from '../../domain/profiles';
import { shareCard } from '../../domain/shareCard';
import { useOnboardingDraft } from '../../stores/onboardingDraft';
import { SwitchRow } from '../../ui/FormRows';
import { Group } from '../../ui/Group';
import { haptics } from '../../ui/haptics';
import { useColors } from '../../ui/theme';
import { ShareCardView } from '../ShareCardView';
import type { OnboardingParams } from './OnboardingNavigator';
import { StepLayout } from './StepLayout';

type Props = NativeStackScreenProps<OnboardingParams, 'Share'>;

/** Whether a profile has anything in a field, so a switch for it means something. */
export function hasData(p: ReaderProfile, field: ShareField, pastVersions = 0): boolean {
  switch (field) {
    case 'about':
      return p.about !== '';
    case 'pace':
      return p.pace !== null;
    case 'pastVersions':
      return pastVersions > 0;
    default:
      return p[field].length > 0;
  }
}

export function ShareScreen({ navigation }: Props) {
  const colors = useColors();
  const { draft, patch } = useOnboardingDraft();
  const profile = profileFromDraft(draft, 'draft', 0);
  const fields = SHARE_FIELDS.filter(field => hasData(profile, field));

  return (
    <StepLayout
      step={7}
      title="Who sees what."
      hint="Change it any time in Me."
      onNext={() => navigation.navigate('Permissions')}
    >
      <ShareCardView
        card={shareCard(profile, [])}
        seed={draft.handle}
        photo={draft.picture === 'photo' ? draft.photo : null}
      />
      {fields.length > 0 && (
        <Group footer="Your name, @handle and look are always shown.">
          {fields.map(field => (
            <SwitchRow
              key={field}
              title={SHARE_LABELS[field]}
              value={draft.shares[field]}
              trackOn={colors.buckram}
              onChange={on => {
                haptics.tick();
                patch({ shares: { ...draft.shares, [field]: on } });
              }}
            />
          ))}
        </Group>
      )}
    </StepLayout>
  );
}
