// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { Alert, Text } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { useIdentity } from '../../stores/identity';
import { Button } from '../../ui/Button';
import { Group, Row } from '../../ui/Group';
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

  async function next() {
    if (starting) return;
    if (await startMesh()) {
      navigation.navigate('Done');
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
      [{ text: 'OK', onPress: () => navigation.navigate('Done') }],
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
        Your phone will ask you two things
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
    </OnboardingLayout>
  );
}

const useStyles = makeStyles((colors, type) => ({
  title: { ...type.title1, color: colors.ink, marginTop: spacing.lg },
}));
