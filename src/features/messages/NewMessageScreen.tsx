// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * New message (1.0.0), as in iMessage: a To: field that filters, Add friend and Scan a code, then
 * everyone this phone has met in sections (`contactSections`): All, Nearby, Friends or Circles.
 * A tap opens the conversation in this screen's place, so Back returns to Messages; ⓘ opens
 * their page. Opened from the strip's See all, it starts on Nearby.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { contactSections } from '../../domain/contacts';
import type { ContactTab } from '../../domain/contacts';
import { useDirect } from '../../stores/direct';
import { useFriends } from '../../stores/friends';
import { useHello } from '../../stores/hello';
import { useIdentity } from '../../stores/identity';
import { useNearby } from '../../stores/nearby';
import { usePeople } from '../../stores/people';
import { PageScroll } from '../../ui/PageScroll';
import { Group, Row } from '../../ui/Group';
import { PersonAddIcon, QrCodeIcon } from '../../ui/icons';
import { SegmentedControl } from '../../ui/SegmentedControl';
import { makeStyles, radius, sizes, spacing, useColors } from '../../ui/theme';
import { AddFriendSheet } from '../me/AddFriendSheet';
import { FindMeRow } from '../FindMeRow';
import { AroundYou } from '../NearbyPicture';
import { usePeopleCircles } from '../people/usePeopleCircles';
import { PersonAvatar } from '../PersonAvatar';
import type { MessagesParams } from './MessagesNavigator';
import { NearbyFix, useNearbyProblemText } from '../SyncLine';

type Props = NativeStackScreenProps<MessagesParams, 'NewMessage'>;

const TABS: { value: ContactTab; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'nearby', label: 'Nearby' },
  { value: 'friends', label: 'Friends' },
  { value: 'circles', label: 'Circles' },
];

export function NewMessageScreen({ navigation, route }: Props) {
  const nearbyProblem = useNearbyProblemText();
  const styles = useStyles();
  const colors = useColors();
  const me = useIdentity(state => state.address);
  const people = usePeople(state => state.people);
  const present = useNearby(state => state.present);
  const friends = useFriends(state => state.friends);
  const blocked = useDirect(state => state.blocked);
  const visibleNearby = useHello(state => state.visible);
  // The switch stays once used, so it doesn't go from under the thumb.
  const [hiddenAtFirst] = useState(() => !useHello.getState().visible);
  const circlesOf = usePeopleCircles();
  const [tab, setTab] = useState<ContactTab>(
    route.params?.show === 'nearby' ? 'nearby' : 'all',
  );
  const [query, setQuery] = useState('');
  const [befriend, setBefriend] = useState(false);

  // A conversation's first step gets the whole screen: no dial.
  useEffect(() => {
    const tabs = navigation.getParent();
    tabs?.setOptions({ tabBarStyle: { display: 'none' } });
    return () => tabs?.setOptions({ tabBarStyle: undefined });
  }, [navigation]);

  const now = Date.now();
  const sections = useMemo(
    () =>
      contactSections({
        people,
        present,
        friends,
        circlesOf,
        blocked,
        me,
        query,
        tab,
        now,
      }),
    // `now` moves every render; the lists only change with their inputs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [people, present, friends, circlesOf, blocked, me, query, tab],
  );

  return (
    <PageScroll
      style={styles.scroll}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.to}>
        <Text style={styles.toLabel}>To:</Text>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Name or address"
          placeholderTextColor={colors.faint}
          selectionColor={colors.buckram}
          accessibilityLabel="To"
          autoFocus
          autoCapitalize="none"
          autoCorrect={false}
          clearButtonMode="while-editing"
          style={styles.toInput}
        />
      </View>

      <Group>
        <Row
          title="Add friend"
          tone="accent"
          left={<PersonAddIcon color={colors.buckram} size={sizes.rowIcon} />}
          onPress={() => setBefriend(true)}
        />
        <Row
          title="Scan a code"
          tone="accent"
          left={<QrCodeIcon color={colors.buckram} size={sizes.rowIcon} />}
          onPress={() => navigation.navigate('ScanCode')}
        />
      </Group>

      <View style={styles.pad}>
        <SegmentedControl options={TABS} value={tab} onChange={setTab} />
      </View>

      {sections.length === 0 ? (
        tab === 'nearby' ? (
          <View style={styles.empty}>
            {hiddenAtFirst ? <AroundYou visible={visibleNearby} /> : null}
            <Text style={styles.emptyTitle} accessibilityRole="header">
              Nobody nearby just now
            </Text>
            <Text style={styles.emptyText}>
              {nearbyProblem ??
                `Phones show here when they come close, once they start sync too.${
                  visibleNearby ? '' : " Other hidden phones won't."
                }`}
            </Text>
            <NearbyFix />
            {hiddenAtFirst ? (
              <Group>
                <FindMeRow />
              </Group>
            ) : null}
          </View>
        ) : (
          <Text style={styles.emptyText}>
            Nobody yet. People from your circles, people who write to you and
            phones that come near yours show here. The list stays on this phone.
          </Text>
        )
      ) : (
        sections.map(section => (
          <Group key={`${section.key}:${section.title}`} header={section.title}>
            {section.rows.map(contact => (
              <Row
                key={contact.address}
                title={contact.title}
                subtitle={contact.subtitle}
                left={
                  <PersonAvatar
                    name={contact.title}
                    address={contact.address}
                    size={sizes.avatar}
                  />
                }
                right={
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`About ${contact.title}`}
                    hitSlop={10}
                    onPress={() =>
                      navigation.navigate('Person', {
                        address: contact.address,
                      })
                    }
                    style={styles.info}
                  >
                    <Text style={styles.infoText}>ⓘ</Text>
                  </Pressable>
                }
                onPress={() =>
                  navigation.replace('Direct', { address: contact.address })
                }
              />
            ))}
          </Group>
        ))
      )}

      <AddFriendSheet
        visible={befriend}
        address={null}
        onClose={() => setBefriend(false)}
      />
    </PageScroll>
  );
}

const useStyles = makeStyles((colors, type) => ({
  scroll: { flex: 1, backgroundColor: colors.paper },
  content: { paddingVertical: spacing.md, gap: spacing.md },
  pad: { paddingHorizontal: spacing.md },
  to: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginHorizontal: spacing.md,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.leaf,
    borderRadius: radius.md,
    minHeight: sizes.minTap,
  },
  toLabel: { ...type.body, color: colors.faded },
  toInput: { ...type.body, color: colors.ink, flex: 1 },
  empty: { gap: spacing.md },
  emptyTitle: { ...type.headline1, color: colors.ink, textAlign: 'center' },
  emptyText: {
    ...type.subhead,
    color: colors.faded,
    textAlign: 'center',
    paddingHorizontal: spacing.lg,
  },
  info: {
    minWidth: sizes.minTap,
    minHeight: sizes.minTap,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoText: { ...type.title3, color: colors.buckram },
}));
