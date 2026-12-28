// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What others see (1.2): the reader's picture and name, and whether people nearby can find them. A new
 * phone is found unless they switch it off here; a phone that is set up keeps what it had. Setup never starts sync, so the
 * phone's own Bluetooth question waits for the first Start sync (2026-12-28).
 */
import React, { useRef, useState } from 'react';
import { Text } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { profileFromDraft } from '../../domain/profiles';
import { useHello } from '../../stores/hello';
import { useOnboardingDraft } from '../../stores/onboardingDraft';
import { useProfiles } from '../../stores/profiles';
import { Avatar } from '../../ui/Avatar';
import { Group, Row } from '../../ui/Group';
import { haptics } from '../../ui/haptics';
import { makeStyles, sizes } from '../../ui/theme';
import { FindMeRow } from '../FindMeRow';
import { AroundYou } from '../NearbyPicture';
import type { OnboardingParams } from './OnboardingNavigator';
import { SetupPage } from './SetupPage';
import { useSetupNext } from './useSetupNext';

type Props = NativeStackScreenProps<OnboardingParams, 'Nearby'>;

export function NearbyScreen({ navigation }: Props) {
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
      <AroundYou visible={visible} me={profile} />
      <Group>
        <Row
          title={profile.name}
          subtitle={profile.handle ? `@${profile.handle}` : null}
          left={
            <Avatar
              name={profile.name}
              seed={profile.handle}
              size={sizes.avatarInbox}
              look={{ symbol: profile.symbol, colour: profile.colour }}
            />
          }
        />
        <FindMeRow
          value={visible}
          onChange={on => {
            haptics.tick();
            setVisible(on);
          }}
        />
      </Group>
      <Text style={styles.next}>
        {visible
          ? 'People nearby see your name and picture, once you both start sync.'
          : "You're hidden. If a friend is hidden too, your phones won't find each other."}
      </Text>
    </SetupPage>
  );
}

const useStyles = makeStyles((colors, type) => ({
  next: { ...type.footnote, color: colors.faded, textAlign: 'center' },
}));
