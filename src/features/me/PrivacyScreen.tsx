// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Settings → Privacy & Security: whether the app may look books up on the internet, whether people
 * nearby see your name (Visible nearby, 0.12.0), whether People keeps the phones that come near,
 * who is blocked, and what the phone allows.
 */
import React from 'react';
import { View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import type { InternetChoice } from '../../domain/look';
import { useAppearance } from '../../stores/appearance';
import { useDirect } from '../../stores/direct';
import { useHello } from '../../stores/hello';
import { usePeople } from '../../stores/people';
import { useProfiles } from '../../stores/profiles';
import { PageScroll } from '../../ui/PageScroll';
import { CheckIcon } from '../../ui/icons';
import { SwitchRow } from '../../ui/FormRows';
import { Group, Row } from '../../ui/Group';
import { SegmentedControl } from '../../ui/SegmentedControl';
import { makeStyles, sizes, spacing, useColors } from '../../ui/theme';
import type { MeParams } from './MeNavigator';
import { useDialInset } from '../../ui/dialInset';
import { useConfirm } from '../../ui/useConfirm';
import type { Confirmation } from '../../ui/useConfirm';

const INTERNET_OPTIONS: { value: InternetChoice; label: string }[] = [
  { value: 'ask', label: 'Ask Each Time' },
  { value: 'always', label: 'Always Allow' },
  { value: 'never', label: 'Never' },
];

/** Exactly what an internet lookup sends, for the footer. */
export const INTERNET_FOOTER =
  "A lookup sends a book's ISBN to Open Library, or its title and author when it has no ISBN, including for a list you paste, then fetches its cover, or its details when you ask. Nothing else leaves your phone. Never keeps the app off the internet.";

/** Exactly what Visible nearby sends, for the footer. */
export const VISIBLE_NEARBY_FOOTER =
  "On, each phone that comes near yours gets one encrypted message: the profile's name, emoji and colour, and the time. Not friends or circle mates, who know you already, and not people you blocked. You see others' names only while yours is on. Off, their names are forgotten.";

const warn = (error: unknown) => console.warn('[privacy]', error);

const CLEAR_NEARBY: Confirmation = {
  message:
    'Phones you only saw nearby are removed from your people. People from your circles and chats stay, without their nearby times.',
  action: {
    title: 'Clear History',
    destructive: true,
    onPress: () => {
      usePeople.getState().clearNearby().catch(warn);
    },
  },
};

export function PrivacyScreen({
  navigation,
}: NativeStackScreenProps<MeParams, 'Privacy'>) {
  const blockedCount = useDirect(state => state.blocked.length);
  const styles = useStyles();
  const { ask, sheet } = useConfirm();
  // The dial floats over the screen: the content ends above it.
  const dialPad = useDialInset();
  const colors = useColors();
  const internet = useAppearance(state => state.internet);
  const setInternet = useAppearance(state => state.setInternet);
  const rememberNearby = usePeople(state => state.rememberNearby);
  const visible = useHello(state => state.visible);
  const chosenProfile = useHello(state => state.profileId);
  const profiles = useProfiles(state => state.profiles);
  const activeId = useProfiles(state => state.activeId);
  const helloProfile =
    profiles.find(p => p.id === chosenProfile)?.id ?? activeId;

  return (
    <PageScroll
      style={styles.scroll}
      contentContainerStyle={[styles.content, { paddingBottom: dialPad }]}
    >
      <Group header="Internet lookups" footer={INTERNET_FOOTER}>
        <View style={styles.padded}>
          <SegmentedControl
            options={INTERNET_OPTIONS}
            value={internet}
            onChange={choice => setInternet(choice).catch(warn)}
          />
        </View>
      </Group>

      <Group header="Visible nearby" footer={VISIBLE_NEARBY_FOOTER}>
        <SwitchRow
          title="Show my name to people nearby"
          value={visible}
          onChange={on => useHello.getState().setVisible(on).catch(warn)}
          trackOn={colors.buckram}
        />
        {visible &&
          profiles.length > 1 &&
          profiles.map(p => (
            <Row
              key={p.id}
              title={p.label}
              subtitle={p.name}
              accessibilityLabel={`Show ${p.label}`}
              right={
                p.id === helloProfile ? (
                  <CheckIcon color={colors.buckram} size={sizes.rowIcon} />
                ) : null
              }
              onPress={() => useHello.getState().setProfile(p.id).catch(warn)}
            />
          ))}
      </Group>

      <Group
        header="People nearby"
        footer="This phone keeps the phones that come near yours, with when, on this phone only. Off, new ones aren't kept."
      >
        <SwitchRow
          title="Remember people nearby"
          value={rememberNearby}
          onChange={on =>
            usePeople.getState().setRememberNearby(on).catch(warn)
          }
          trackOn={colors.buckram}
        />
        <Row
          title="Clear nearby history"
          tone="danger"
          centered
          onPress={() => ask(CLEAR_NEARBY)}
        />
      </Group>

      <Group>
        <Row
          title="Blocked people"
          value={String(blockedCount)}
          chevron
          onPress={() => navigation.navigate('Blocked')}
        />
        <Row
          title="Permissions"
          chevron
          onPress={() => navigation.navigate('Permissions')}
        />
      </Group>
      {sheet}
    </PageScroll>
  );
}

const useStyles = makeStyles(colors => ({
  scroll: { flex: 1, backgroundColor: colors.paper },
  content: { padding: spacing.md, gap: spacing.lg, paddingBottom: spacing.xl },
  padded: { padding: spacing.sm },
}));
