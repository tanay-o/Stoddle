// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Settings, from the gear on Me, laid out as iPhone Settings is: a search field, your profile, then
 * the categories, each a page of its own. The demo and, in development builds, Debug sit last.
 */
import React, { useEffect, useState } from 'react';
import type { ComponentType } from 'react';
import {
  Alert,
  Platform,
  Pressable,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { searchSettings } from '../../domain/settingsSearch';
import { syncProblemText } from '../../domain/syncHealth';
import { addDemo, removeDemo, useDemo } from '../../stores/demo';
import { useIdentity } from '../../stores/identity';
import { useSyncProblem } from '../../stores/syncHealth';
import { Avatar } from '../../ui/Avatar';
import { Group, Row } from '../../ui/Group';
import { ProgressBar } from '../../ui/ProgressBar';
import { useConfirm } from '../../ui/useConfirm';
import {
  BellIcon,
  BluetoothIcon,
  GearIcon,
  LogIcon,
  PaletteIcon,
  SearchIcon,
  HelpIcon,
  ShieldIcon,
  VibrateIcon,
  WrenchIcon,
} from '../../ui/icons';
import type { IconProps } from '../../ui/icons';
import {
  insets,
  makeStyles,
  radius,
  sizes,
  spacing,
  tabular,
  useColors,
} from '../../ui/theme';
import { allowTitle, confirmLookup, useLookupConsent } from '../lookupConsent';
import { usePicks } from '../usePicks';
import type { MeParams } from './MeNavigator';
import { SettingsPage } from './SettingsPage';

/** What adding the demo sends, said before it is sent. */
const DEMO_CONSENT = {
  title: allowTitle('look up the demo books online'),
  message:
    'Their ISBNs, then their Open Library IDs, are sent to Open Library to get covers, details and editions. Nothing else is sent.',
};

type Props = NativeStackScreenProps<MeParams, 'Settings'>;

type CategoryRoute =
  | 'NotificationSettings'
  | 'Appearance'
  | 'Feedback'
  | 'General'
  | 'ReadingSettings'
  | 'Privacy'
  | 'Permissions'
  | 'Help';

interface Category {
  title: string;
  route: CategoryRoute;
  Icon: ComponentType<IconProps>;
}

/** In iPhone Settings' manner: what interrupts and how it looks first, then the rest. */
const CATEGORIES: Category[][] = [
  [
    {
      title: 'Notifications',
      route: 'NotificationSettings',
      Icon: BellIcon,
    },
    {
      title: 'Appearance',
      route: 'Appearance',
      Icon: PaletteIcon,
    },
    {
      title: 'Haptics & Celebrations',
      route: 'Feedback',
      Icon: VibrateIcon,
    },
  ],
  [
    { title: 'General', route: 'General', Icon: GearIcon },
    {
      title: 'Reading',
      route: 'ReadingSettings',
      Icon: LogIcon,
    },
    {
      title: 'Privacy & Security',
      route: 'Privacy',
      Icon: ShieldIcon,
    },
    // Bluetooth, internet and every other access, and how sync is doing.
    {
      title: 'Permissions & Sync',
      route: 'Permissions',
      Icon: BluetoothIcon,
    },
  ],
  // The walkthroughs: start, replay and switch them off (spec F10).
  [{ title: 'Help', route: 'Help', Icon: HelpIcon }],
];

const DEMO_ADDS =
  'The demo adds circles, books with their reading, messages, people and sample notifications, so you can try every part of the app. Stoddle picks are books we love, as examples on your shelves.';
const DEMO_REMOVES =
  'Removing the demo takes away everything it added. Demo books you’ve used stay. So do Stoddle picks, which have their own button.';

export function SettingsScreen({ navigation }: Props) {
  const colors = useColors();
  const styles = useStyles();
  const name = useIdentity(state => state.name);
  const address = useIdentity(state => state.address);
  const picture = useIdentity(state => state.picture);
  const symbol = useIdentity(state => state.symbol);
  const colour = useIdentity(state => state.colour);
  const photo = useIdentity(state => state.photo);
  const [query, setQuery] = useState('');
  const demo = useDemo(state => state.phase);
  const progress = useDemo(state => state.progress);
  const { ask, sheet } = useConfirm();
  const picks = usePicks(ask);
  const consent = useLookupConsent();
  const problem = useSyncProblem();
  const attention =
    problem && problem !== 'starting'
      ? syncProblemText(problem, Platform.OS)
      : null;

  useEffect(() => {
    useDemo
      .getState()
      .load()
      .catch(error => console.warn('[demo]', error));
  }, [address]);

  async function add() {
    const lookups = await confirmLookup(consent, DEMO_CONSENT);
    await addDemo({ lookups }).catch(error => {
      console.warn('[demo]', error);
      Alert.alert(
        'Unable to Add the Demo',
        useDemo.getState().phase === 'added'
          ? 'Only part of it was added. Remove it, then try again.'
          : 'Try again.',
        [{ text: 'OK' }],
      );
    });
  }

  const askToRemove = () =>
    ask({
      message:
        'The demo’s circles, books, messages and people will be removed, with anything you wrote in its circles and conversations. Demo books you’ve used stay, without the made-up reading.',
      action: {
        title: 'Remove Demo',
        destructive: true,
        onPress: () => {
          removeDemo().catch(error => {
            console.warn('[demo]', error);
            Alert.alert('Unable to Remove the Demo', 'Try again.', [
              { text: 'OK' },
            ]);
          });
        },
      },
    });

  const working = demo === 'adding' || demo === 'removing';
  const doing = demo === 'removing' ? 'Removing the demo…' : 'Adding the demo…';
  const percent = Math.round(progress * 100);
  const searching = query.trim() !== '';
  const found = searchSettings(query);

  return (
    <SettingsPage>
      <View style={styles.search}>
        <SearchIcon color={colors.faded} size={sizes.searchIcon} />
        <TextInput
          accessibilityLabel="Search settings"
          placeholder="Search"
          placeholderTextColor={colors.faint}
          selectionColor={colors.buckram}
          value={query}
          onChangeText={setQuery}
          autoCorrect={false}
          returnKeyType="search"
          style={styles.searchInput}
        />
        {query !== '' && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear search"
            hitSlop={12}
            onPress={() => setQuery('')}
          >
            <Text style={styles.clear}>×</Text>
          </Pressable>
        )}
      </View>

      {searching ? (
        found.length === 0 ? (
          <Text style={styles.none}>No Results</Text>
        ) : (
          <Group>
            {found.map(e => (
              <Row
                key={`${e.title}|${e.page}`}
                title={e.title}
                subtitle={e.page}
                chevron
                // None of these pages take params.
                onPress={() => navigation.navigate(e.route as CategoryRoute)}
              />
            ))}
          </Group>
        )
      ) : (
        <>
          {attention && (
            // Only while something stands in sync's way, as iPhone Settings shows what to finish.
            <Group>
              <Row
                title={attention.title}
                subtitle={attention.message}
                tone="danger"
                left={
                  <BluetoothIcon color={colors.danger} size={sizes.rowIcon} />
                }
                chevron
                onPress={() => navigation.navigate('Permissions')}
              />
            </Group>
          )}
          <Group>
            <Row
              title={name ?? ''}
              subtitle="Profile, Bloom"
              left={
                <Avatar
                  name={name ?? '?'}
                  seed={address ?? name ?? ''}
                  size={sizes.avatarInbox}
                  look={{ symbol, colour }}
                  photo={picture === 'photo' ? photo : null}
                />
              }
              chevron
              onPress={() => navigation.navigate('ProfileSettings')}
            />
          </Group>

          {CATEGORIES.map(group => (
            <Group key={group[0].route} inset={insets.icon}>
              {group.map(c => (
                <Row
                  key={c.route}
                  title={c.title}
                  left={<c.Icon color={colors.buckram} size={sizes.rowIcon} />}
                  chevron
                  onPress={() => navigation.navigate(c.route)}
                />
              ))}
            </Group>
          ))}

          {demo !== 'unknown' && address && (
            <Group
              header="Demo"
              footer={
                demo === 'none' || demo === 'adding' ? DEMO_ADDS : DEMO_REMOVES
              }
            >
              {working ? (
                <View
                  style={styles.working}
                  accessible
                  accessibilityRole="progressbar"
                  accessibilityLabel={doing}
                  accessibilityValue={{ min: 0, max: 100, now: percent }}
                >
                  <Text style={styles.workingTitle}>{doing}</Text>
                  <View style={styles.bar}>
                    <View style={styles.track}>
                      <ProgressBar large value={progress} />
                    </View>
                    <Text style={styles.percent}>{percent}%</Text>
                  </View>
                </View>
              ) : demo === 'added' ? (
                <Row
                  title="Remove all demo things"
                  tone="danger"
                  centered
                  onPress={askToRemove}
                />
              ) : (
                <Row
                  title="Add the demo"
                  centered
                  onPress={() => {
                    add().catch(() => {});
                  }}
                />
              )}
              {picks.left > 0 ? (
                <Row
                  title="Remove Stoddle picks"
                  tone="danger"
                  centered
                  disabled={working}
                  onPress={picks.remove}
                />
              ) : (
                <Row
                  title="Add Stoddle picks"
                  centered
                  disabled={working}
                  onPress={picks.add}
                />
              )}
            </Group>
          )}

          {__DEV__ && (
            <Group inset={insets.icon}>
              <Row
                title="Debug"
                chevron
                onPress={() => navigation.navigate('Debug')}
                left={<WrenchIcon color={colors.faded} size={sizes.rowIcon} />}
              />
            </Group>
          )}
        </>
      )}
      {sheet}
    </SettingsPage>
  );
}

const useStyles = makeStyles((colors, type) => ({
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: sizes.minTap,
    paddingHorizontal: spacing.row,
    borderRadius: radius.md,
    backgroundColor: colors.leaf,
  },
  searchInput: { ...type.body, flex: 1, color: colors.ink, padding: 0 },
  clear: { ...type.title3, color: colors.faded },
  none: { ...type.body, color: colors.faded, textAlign: 'center' },
  working: { padding: spacing.md, gap: spacing.sm },
  workingTitle: { ...type.body, color: colors.ink, textAlign: 'center' },
  bar: { flexDirection: 'row', alignItems: 'center', gap: spacing.row },
  track: { flex: 1 },
  percent: { ...type.footnote, ...tabular, color: colors.faded },
}));
