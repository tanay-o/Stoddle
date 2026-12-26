// SPDX-License-Identifier: AGPL-3.0-or-later
/** Setup's picture, last question (1.2): its colour, dragged round the picture (`ColourRing`). */
import React from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { useOnboardingDraft } from '../../stores/onboardingDraft';
import { Avatar } from '../../ui/Avatar';
import { ColourRing } from './ColourRing';
import type { OnboardingParams } from './OnboardingNavigator';
import { SetupPage } from './SetupPage';
import { useSetupNext } from './useSetupNext';

type Props = NativeStackScreenProps<OnboardingParams, 'LookColour'>;

export function LookColourScreen({ navigation }: Props) {
  const { draft, patch } = useOnboardingDraft();
  const goOn = useSetupNext('look');
  return (
    <SetupPage
      page="look"
      title="Now a colour."
      line="Drag it round."
      onBack={() => navigation.goBack()}
      onNext={goOn}
      fill
    >
      <ColourRing
        colour={draft.colour}
        onPick={colour => patch({ colour })}
        drawPicture={size => (
          <Avatar
            name={draft.name}
            seed={draft.handle}
            size={size}
            look={{ symbol: draft.symbol, colour: draft.colour }}
          />
        )}
      />
    </SetupPage>
  );
}
