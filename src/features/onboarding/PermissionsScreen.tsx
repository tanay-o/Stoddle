// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Setup's last question but one: what the phone will ask for, and whether people nearby see your name (1.2). That
 * switch starts on here and is saved on Continue, so only a phone being set up is ever switched on.
 */
import React, { useRef, useState } from 'react';
import { Alert, Text } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { coversAllowed } from '../../domain/look';
import { useAppearance } from '../../stores/appearance';
import { useHello } from '../../stores/hello';
import { useIdentity } from '../../stores/identity';
import { useOnboardingDraft } from '../../stores/onboardingDraft';
import { useProfiles } from '../../stores/profiles';
import { Avatar } from '../../ui/Avatar';
import { Button } from '../../ui/Button';
import { SwitchRow } from '../../ui/FormRows';
import { Group, Row } from '../../ui/Group';
import { haptics } from '../../ui/haptics';
import { BluetoothIcon, CameraIcon } from '../../ui/icons';
import { StatusLine } from '../../ui/StatusLine';
import { insets, makeStyles, sizes, spacing, useColors } from '../../ui/theme';
import { OnboardingLayout } from './OnboardingLayout';
import type { OnboardingParams } from './OnboardingNavigator';

type Props = NativeStackScreenProps<OnboardingParams, 'Permissions'>;

export function PermissionsScreen({ navigation }: Props) {
  const colors = useColors();
  const styles = useStyles();
  const startMesh = useIdentity(state => state.startMesh);
  const starting = useIdentity(state => state.meshStatus === 'starting');

  const draft = useOnboardingDraft(state => state.draft);
  // A restored phone has its profile already; a new one is still a draft.
  const restored = useProfiles(state => state.active());
  const { name, handle, symbol, colour } = restored ?? draft;
  const [visible, setVisible] = useState(true);
  const saving = useRef(false);

  // Picks need their covers: with Internet on Never there are none to offer.
  const goOn = () =>
    navigation.navigate(
      restored || !coversAllowed(useAppearance.getState().internet)
        ? 'Done'
        : 'Picks',
    );

  async function next() {
    if (starting || saving.current) return;
    saving.current = true;
    // Before the phone starts to look, so the first ones it meets hear it.
    await useHello
      .getState()
      .setVisible(visible)
      .catch(error => console.warn('[setup]', error));
    saving.current = false;
    if (await startMesh()) {
      goOn();
      return;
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
    <OnboardingLayout
      onBack={() => navigation.goBack()}
      backDisabled={starting}
      footer={
        <>
          {starting && <StatusLine text="Looking for phones nearby…" bare />}
          <Button title="Continue" busy={starting} onPress={() => next()} />
        </>
      }
    >
      <Text style={styles.title} accessibilityRole="header">
        Your phone will ask for access
      </Text>
      <Group
        inset={insets.icon}
        footer="You can change your mind in Settings → Permissions & sync."
      >
        <Row
          title="Bluetooth"
          subtitle="To find your friends' phones nearby. No internet needed."
          left={<BluetoothIcon color={colors.buckram} size={sizes.rowIcon} />}
        />
        <Row
          title="Camera"
          subtitle="To scan friends' codes and your books."
          left={<CameraIcon color={colors.buckram} size={sizes.rowIcon} />}
        />
      </Group>
      <Group
        header="People nearby"
        footer="Only your name, emoji and colour, and only to phones close by. With it off, nobody sees them and you don't see theirs."
      >
        <SwitchRow
          title="Show my name to people nearby"
          value={visible}
          onChange={on => {
            haptics.tick();
            setVisible(on);
          }}
          trackOn={colors.buckram}
        />
        <Row
          title={name}
          subtitle="What phones near you see"
          left={<Avatar name={name} seed={handle} look={{ symbol, colour }} />}
        />
      </Group>
    </OnboardingLayout>
  );
}

const useStyles = makeStyles((colors, type) => ({
  title: { ...type.headline1, color: colors.ink, marginTop: spacing.lg },
}));
