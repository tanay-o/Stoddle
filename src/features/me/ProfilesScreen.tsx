// SPDX-License-Identifier: AGPL-3.0-or-later
/** Your profiles (0.10.0): up to five. Tap one to edit it; the main one, first, can't be deleted. */
import React, { useState } from 'react';
import { View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { LABEL_MAX, MAX_PROFILES, canAddProfile } from '../../domain/profiles';
import { useProfiles } from '../../stores/profiles';
import { PageScroll } from '../../ui/PageScroll';
import { useDialInset } from '../../ui/dialInset';
import { Group, Row } from '../../ui/Group';
import { TextPrompt } from '../../ui/TextPrompt';
import { pictureColours, insets, makeStyles, spacing } from '../../ui/theme';
import type { MeParams } from './MeNavigator';

type Props = NativeStackScreenProps<MeParams, 'Profiles'>;

const DOT = 12;

export function cleanLabel(text: string): string | null {
  const label = text.trim();
  return label.length >= 1 && label.length <= LABEL_MAX ? label : null;
}

export function ProfilesScreen({ navigation }: Props) {
  const styles = useStyles();
  const dialPad = useDialInset();
  const profiles = useProfiles(state => state.profiles);
  const [naming, setNaming] = useState(false);

  return (
    <PageScroll
      style={styles.scroll}
      contentContainerStyle={[styles.content, { paddingBottom: dialPad }]}
    >
      <Group
        inset={insets.icon}
        footer={`You can have up to ${MAX_PROFILES}. They share this phone, so someone who sees two of them can tell they're both you. The main one can't be deleted.`}
      >
        {profiles.map((p, i) => (
          <Row
            key={p.id}
            title={p.label}
            subtitle={`${p.name} · @${p.handle}`}
            left={
              <View
                style={[
                  styles.dot,
                  { backgroundColor: pictureColours[p.colour].fill },
                ]}
              />
            }
            value={i === 0 ? 'Main' : null}
            chevron
            onPress={() => navigation.navigate('ProfileEdit', { id: p.id })}
          />
        ))}
        {canAddProfile(profiles.length) && (
          <Row
            title="New profile"
            tone="accent"
            onPress={() => setNaming(true)}
          />
        )}
      </Group>
      <TextPrompt
        visible={naming}
        heading="New profile"
        message="Name it for where you use it, like Work or Climbing. Only you see the name."
        label="Name"
        action="Make profile"
        invalid={`A profile needs a name of 1 to ${LABEL_MAX} characters.`}
        parse={cleanLabel}
        onCancel={() => setNaming(false)}
        onSave={async label => {
          const id = await useProfiles.getState().add(label);
          setNaming(false);
          if (id) navigation.navigate('ProfileEdit', { id });
        }}
      />
    </PageScroll>
  );
}

const useStyles = makeStyles(colors => ({
  scroll: { flex: 1, backgroundColor: colors.paper },
  content: { paddingVertical: spacing.md },
  dot: {
    width: DOT,
    height: DOT,
    borderRadius: DOT / 2,
    marginHorizontal: (24 - DOT) / 2,
  },
}));
