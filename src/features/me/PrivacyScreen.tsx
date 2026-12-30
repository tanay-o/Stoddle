// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Settings → Privacy & Security: whether the app may look books up on the internet, whether people
 * nearby can find you and see your name (Visible nearby), whether People keeps the phones that come near,
 * who is blocked, and what the phone allows.
 */
import React from 'react';
import { Text, View } from 'react-native';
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
import { FindMeRow } from '../FindMeRow';
import { AroundYou } from '../NearbyPicture';
import type { MeParams } from './MeNavigator';
import { useDialInset } from '../../ui/dialInset';
import { useConfirm } from '../../ui/useConfirm';
import type { Confirmation } from '../../ui/useConfirm';

const INTERNET_OPTIONS: { value: InternetChoice; label: string }[] = [
  { value: 'ask', label: 'Ask each time' },
  { value: 'always', label: 'Always allow' },
  { value: 'never', label: 'Never' },
];

/** Exactly what an internet lookup sends, for the footer. */
export const INTERNET_FOOTER =
  'To find a book, Stoddle sends Open Library its ISBN, or its title and author, and the numbers Open Library has for it. For a book it lacks, Inventaire and the national libraries of Germany and France get the ISBN, or the title and author, or the words you searched for. That goes for lists you paste too. Lookups send nothing else. With Never, Stoddle stays off the internet.';

/** Exactly what Visible nearby does, for the words under the switch. */
export const VISIBLE_FOOTER =
  "Phones that don't know you yet get one hello: this profile's name, emoji or letters, colour, and the time. People you blocked get nothing. You see others' names only while this is on.";
export const HIDDEN_FOOTER =
  "Your phone says no hello, and others can't find it. It still finds a friend who isn't hidden. Two hidden phones never find each other, even when you're friends.\n\nWhile sync is on it still looks for others, and a Stoddle phone it connects to learns your code.";

const warn = (error: unknown) => console.warn('[privacy]', error);

const CLEAR_NEARBY: Confirmation = {
  message:
    'Phones you only saw nearby will go from your people. People from your circles and chats stay, without the times they were near.',
  action: {
    title: 'Clear history',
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

  const shownAs = profiles.find(p => p.id === helloProfile);

  return (
    <PageScroll
      style={styles.scroll}
      contentContainerStyle={[styles.content, { paddingBottom: dialPad }]}
    >
      <View>
        <AroundYou visible={visible} me={shownAs} />
        <Text style={styles.state} accessibilityRole="header">
          {visible ? 'People nearby can find you' : "You're hidden"}
        </Text>
      </View>
      <Group footer={visible ? VISIBLE_FOOTER : HIDDEN_FOOTER}>
        <FindMeRow />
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
        footer="Your phone remembers which phones came near, and when. The list stays here. Off, it stops adding new ones."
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

      <Group header="Internet lookups" footer={INTERNET_FOOTER}>
        <View style={styles.padded}>
          <SegmentedControl
            options={INTERNET_OPTIONS}
            value={internet}
            onChange={choice => setInternet(choice).catch(warn)}
          />
        </View>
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

const useStyles = makeStyles((colors, type) => ({
  scroll: { flex: 1, backgroundColor: colors.paper },
  content: { padding: spacing.md, gap: spacing.lg, paddingBottom: spacing.xl },
  padded: { padding: spacing.sm },
  state: { ...type.headline2, color: colors.ink, textAlign: 'center' },
}));
