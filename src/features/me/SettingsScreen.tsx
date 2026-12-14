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
import {
  addDemoCircles,
  addDemoMessages,
  addDemoNotifications,
  demoAdded,
  demoMessagesAdded,
  demoNotificationsAdded,
} from '../../stores/demo';
import { askToNotify } from '../../stores/notifyPermission';
import { useIdentity } from '../../stores/identity';
import { useSyncProblem } from '../../stores/syncHealth';
import { Avatar } from '../../ui/Avatar';
import { Group, Row } from '../../ui/Group';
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
  useColors,
} from '../../ui/theme';
import { allowTitle, confirmLookup, useLookupConsent } from '../lookupConsent';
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

/** What the Demo row offers next: each part is added once. */
type DemoStep =
  | 'hidden'
  | 'ready'
  | 'adding'
  | 'messages'
  | 'addingMessages'
  | 'notifications'
  | 'addingNotifications';

const DEMO_FOOTERS: Partial<Record<DemoStep, string>> = {
  messages:
    'Adds conversations, circle chats and friends so you can try every part of Messages, and words, quotes and notes on Project Hail Mary. Reset this phone to remove them.',
  notifications:
    'Sends one of each kind of notification, a few seconds apart. Lock your phone to see them arrive.',
};
const ADDS_EVERYTHING =
  'Adds demo circles and books with their reading, so you can try every part of the app. Reset this phone to remove them.';

const demoFooter = (step: DemoStep): string =>
  DEMO_FOOTERS[
    step === 'addingMessages'
      ? 'messages'
      : step === 'addingNotifications'
      ? 'notifications'
      : step
  ] ?? ADDS_EVERYTHING;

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
  const [demo, setDemo] = useState<DemoStep>('hidden');
  const consent = useLookupConsent();
  const problem = useSyncProblem();
  const attention =
    problem && problem !== 'starting'
      ? syncProblemText(problem, Platform.OS)
      : null;

  useEffect(() => {
    (async () => {
      if (!(await demoAdded())) return 'ready' as const;
      if (!(await demoMessagesAdded())) return 'messages' as const;
      return (await demoNotificationsAdded())
        ? ('hidden' as const)
        : ('notifications' as const);
    })()
      .then(setDemo)
      .catch(() => setDemo('hidden'));
  }, [address]);

  async function addDemo() {
    const lookups = await confirmLookup(consent, DEMO_CONSENT);
    setDemo('adding');
    addDemoCircles(Date.now(), { lookups })
      .then(() => setDemo('notifications'))
      .catch(error => {
        setDemo('ready');
        console.warn('[demo]', error);
        Alert.alert('Unable to Add Demo Circles', 'Try again.', [
          { text: 'OK' },
        ]);
      });
  }

  function addMessages() {
    setDemo('addingMessages');
    addDemoMessages()
      .then(() => setDemo('notifications'))
      .catch(error => {
        setDemo('messages');
        console.warn('[demo]', error);
        Alert.alert('Unable to Add Demo Messages', 'Try again.', [
          { text: 'OK' },
        ]);
      });
  }

  function addNotifications() {
    setDemo('addingNotifications');
    askToNotify()
      .then(() => addDemoNotifications())
      .then(sent => {
        setDemo(sent ? 'hidden' : 'notifications');
        if (!sent)
          Alert.alert(
            'Notifications Are Off',
            'Turn them on for Stoddle in your phone’s Settings.',
            [{ text: 'OK' }],
          );
      })
      .catch(error => {
        setDemo('notifications');
        console.warn('[demo]', error);
      });
  }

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

          {demo !== 'hidden' && address && (
            <Group header="Demo" footer={demoFooter(demo)}>
              {demo === 'notifications' || demo === 'addingNotifications' ? (
                <Row
                  title={
                    demo === 'addingNotifications'
                      ? 'Adding demo notifications…'
                      : 'Add demo notifications'
                  }
                  centered
                  onPress={
                    demo === 'notifications' ? addNotifications : undefined
                  }
                />
              ) : demo === 'messages' || demo === 'addingMessages' ? (
                <Row
                  title={
                    demo === 'addingMessages'
                      ? 'Adding demo messages…'
                      : 'Add demo messages'
                  }
                  centered
                  onPress={demo === 'messages' ? addMessages : undefined}
                />
              ) : (
                <Row
                  title={
                    demo === 'adding'
                      ? 'Adding the demo…'
                      : 'Add demo circles and books'
                  }
                  centered
                  onPress={
                    demo === 'ready'
                      ? () => addDemo().catch(() => {})
                      : undefined
                  }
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
}));
