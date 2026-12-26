// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What others see (1.2): the reader's card, and two switches. A new phone's name shows nearby unless
 * they switch it off here; a phone that is set up keeps what it had. Next brings up the phone's own
 * Bluetooth question.
 */
import React, { useRef, useState } from 'react';
import { Alert, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { profileFromDraft } from '../../domain/profiles';
import { shareCard } from '../../domain/shareCard';
import { useHello } from '../../stores/hello';
import { useIdentity } from '../../stores/identity';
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
  const startMesh = useIdentity(state => state.startMesh);
  const status = useIdentity(state => state.meshStatus);
  const { draft, way, patch } = useOnboardingDraft();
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

  function showReading(on: boolean) {
    haptics.tick();
    const shares = { ...profile.shares, genres: on };
    if (way === 'restored' && restored)
      useProfiles
        .getState()
        .update(restored.id, { shares })
        .catch(error => console.warn('[setup]', error));
    else patch({ shares });
  }

  async function next() {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    try {
      // Before the phone starts to look, so the first ones it meets hear it.
      await useHello
        .getState()
        .setVisible(visible)
        .catch(error => console.warn('[setup]', error));
      if (status === 'running' || (await startMesh())) {
        goOn();
        return;
      }
    } finally {
      saving.current = false;
      setBusy(false);
    }
    // Sync isn't needed for the library: say so once, then go on. The sync line, the dialog on a
    // nearby action and Settings → Permissions & Sync lead back to it.
    const denied = useIdentity.getState().meshStatus === 'bluetooth_denied';
    Alert.alert(
      denied
        ? 'Stoddle has no Bluetooth yet'
        : "Stoddle can't look for phones yet",
      denied
        ? "Your shelf works without it. When you'd like to read with others, allow Bluetooth in Settings → Permissions & sync."
        : "Your shelf works without it. Stoddle keeps trying, and Settings → Permissions & sync shows how it's going.",
      [{ text: 'OK', onPress: goOn }],
      { cancelable: false },
    );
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
        {profile.genres.length > 0 ? (
          <SwitchRow
            title="Show what I read"
            value={profile.shares.genres}
            onChange={showReading}
            trackOn={colors.buckram}
          />
        ) : null}
      </View>
      <Text style={styles.next}>
        Next, your phone asks about Bluetooth. That is how it finds friends
        nearby.
      </Text>
    </SetupPage>
  );
}

const useStyles = makeStyles((colors, type) => ({
  next: { ...type.footnote, color: colors.faded, textAlign: 'center' },
}));
