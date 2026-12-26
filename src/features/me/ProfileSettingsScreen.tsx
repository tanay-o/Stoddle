// SPDX-License-Identifier: AGPL-3.0-or-later
/** Settings → your profile: how you appear, your profiles, what others see and your Bloom. */
import React, { useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { lettersOf } from '../../domain/profile';
import type { PictureKind, ProfileSymbol } from '../../domain/profile';
import { useBloom } from '../../stores/bloom';
import { useIdentity } from '../../stores/identity';
import { useProfiles } from '../../stores/profiles';
import { Group, Row } from '../../ui/Group';
import type { MeParams } from './MeNavigator';
import { MyCodeSheet } from './MyCodeSheet';
import { SettingsPage } from './SettingsPage';

/** What the Picture row says. */
const pictureLabel = (
  picture: PictureKind,
  symbol: ProfileSymbol | null,
): string =>
  picture === 'initials'
    ? 'Initials'
    : lettersOf(symbol) === null
    ? 'Emoji'
    : 'Letters';

export function ProfileSettingsScreen({
  navigation,
}: NativeStackScreenProps<MeParams, 'ProfileSettings'>) {
  const name = useIdentity(state => state.name);
  const about = useIdentity(state => state.about);
  const picture = useIdentity(state => state.picture);
  const symbol = useIdentity(state => state.symbol);
  const bloom = useBloom(state => state.balance);
  const profileCount = useProfiles(state => state.profiles.length);
  const [showCode, setShowCode] = useState(false);

  return (
    <SettingsPage>
      <MyCodeSheet visible={showCode} onClose={() => setShowCode(false)} />
      <Group>
        <Row
          title="Picture"
          value={pictureLabel(picture, symbol)}
          chevron
          onPress={() => navigation.navigate('Picture')}
        />
        <Row
          title="Name"
          value={name}
          chevron
          onPress={() => navigation.navigate('Name')}
        />
        <Row
          title="About"
          value={about === '' ? 'None' : null}
          chevron
          onPress={() => navigation.navigate('About')}
        />
        <Row title="My code" chevron onPress={() => setShowCode(true)} />
      </Group>
      <Group>
        <Row
          title="Profiles"
          value={String(profileCount)}
          chevron
          onPress={() => navigation.navigate('Profiles')}
        />
        <Row
          title="What others see"
          chevron
          onPress={() => navigation.navigate('Share')}
        />
      </Group>
      <Group>
        <Row
          title="Bloom"
          value={`${bloom}`}
          chevron
          onPress={() => navigation.navigate('Bloom')}
        />
      </Group>
    </SettingsPage>
  );
}
