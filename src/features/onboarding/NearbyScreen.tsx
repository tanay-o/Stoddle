// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What others see (1.2): the reader's card, and whether it shows nearby. A new phone's name does unless
 * they switch it off here; a phone that is set up keeps what it had. Setup never starts sync, so the
 * phone's own Bluetooth question waits for the first Start sync (2026-12-28).
 */
import React, { useRef, useState } from 'react';
import { Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { profileFromDraft } from '../../domain/profiles';
import { shareCard } from '../../domain/shareCard';
import { useHello } from '../../stores/hello';
import { useOnboardingDraft } from '../../stores/onboardingDraft';
import { useProfiles } from '../../stores/profiles';
import { SwitchRow } from '../../ui/FormRows';
import { haptics } from '../../ui/haptics';
import { makeStyles, useColors } from '../../ui/theme';
import { ShareCardView } from '../ShareCardView';
import type { OnboardingParams } from './OnboardingNavigator';
import { SetupPage } from './SetupPage';
import { useSetupNext } from './useSetupNext';

type Props = NativeStackScreenProps<OnboardingParams, 'Nearby'>;

export function NearbyScreen({ navigation }: Props) {
  const colors = useColors();
  const styles = useStyles();
  const goOn = useSetupNext('nearby');
  const { draft, way } = useOnboardingDraft();
  const restored = useProfiles(state => state.active());
  const profile =
    way === 'restored' && restored
      ? restored
      : profileFromDraft(draft, 'draft', 0);
  const again = way === 'keep' || way === 'new';
  const [visible, setVisible] = useState(
    () => !again || useHello.getState().visible,
  );
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);

  async function next() {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    try {
      await useHello
        .getState()
        .setVisible(visible)
        .catch(error => console.warn('[setup]', error));
      goOn();
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  return (
    <SetupPage
      page="nearby"
      title="This is what others see."
      onBack={() => navigation.goBack()}
      backDisabled={busy}
      busy={busy}
      onNext={() => {
        next().catch(error => console.warn('[setup]', error));
      }}
    >
      <ShareCardView card={shareCard(profile, [])} seed={profile.handle} />
      <View>
        <SwitchRow
          title="Show my name to people nearby"
          value={visible}
          onChange={on => {
            haptics.tick();
            setVisible(on);
          }}
          trackOn={colors.buckram}
        />
      </View>
      <Text style={styles.next}>
        Stoddle looks for friends nearby only once you start sync. That is when
        your phone asks about Bluetooth.
      </Text>
    </SetupPage>
  );
}

const useStyles = makeStyles((colors, type) => ({
  next: { ...type.footnote, color: colors.faded, textAlign: 'center' },
}));
