// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * One person: their shared card when you share a circle or friendship, Message (0.10.0), friend
 * actions, how you know them, when you last met, Block or Unblock, and Forget this person.
 */
import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { shortAddress } from '../../domain/docs';
import { knownName, personTitle } from '../../domain/people';
import { useDirect } from '../../stores/direct';
import { usePeople } from '../../stores/people';
import { PageScroll } from '../../ui/PageScroll';
import { ChatIcon } from '../../ui/icons';
import { useDialPageGems, useDialScroll } from '../dialPageGems';
import { PersonAvatar, useLookOf } from '../PersonAvatar';
import { AddFriendSheet } from '../me/AddFriendSheet';
import { ShareCardView } from '../ShareCardView';
import { formatDateTime } from '../../ui/format';
import { Group, Row } from '../../ui/Group';
import { makeStyles, spacing } from '../../ui/theme';
import { FriendButton } from './FriendButton';
import type { MessagesParams } from '../messages/MessagesNavigator';
import { usePeopleCircles } from './usePeopleCircles';
import { usePersonCard } from './usePersonCard';
import { useDialInset } from '../../ui/dialInset';
import { useConfirm } from '../../ui/useConfirm';
import { blockConfirmation } from './blockConfirmation';
import { reportConfirmation } from './reportPerson';

type Props = NativeStackScreenProps<MessagesParams, 'Person'>;

const AVATAR = 72;

export function PersonScreen({ route, navigation }: Props) {
  const { address } = route.params;
  const styles = useStyles();
  const { ask, sheet } = useConfirm();
  // The dial floats over the screen: the content ends above it.
  const dialPad = useDialInset();
  const person = usePeople(state =>
    state.people.find(p => p.address === address),
  );
  const circles = usePeopleCircles().get(address) ?? [];
  const blocked = useDirect(state => state.blocked.includes(address));
  const { card, common } = usePersonCard(address);
  const { photo } = useLookOf(address);
  const [friendSheet, setFriendSheet] = useState<{ renewing: boolean } | null>(
    null,
  );

  // Forgotten: nothing left to show.
  useEffect(() => {
    if (!person && navigation.canGoBack()) navigation.goBack();
  }, [person, navigation]);

  // Message is the page's gem (0.12.0); not for someone you blocked.
  const dialScroll = useDialScroll();
  useDialPageGems(
    navigation,
    person && !blocked
      ? [
          {
            key: 'message',
            label: 'Message',
            Icon: ChatIcon,
            onPress: () => navigation.navigate('Direct', { address }),
          },
        ]
      : [],
  );

  if (!person) return <View style={styles.scroll} />;

  const title = personTitle(person);
  const shownCard = card
    ? card.name !== ''
      ? card
      : { ...card, name: title }
    : null;

  function confirmForget() {
    ask({
      message: `${personTitle(
        person!,
      )} will be removed from your people on this phone. Your circles and messages stay, and they return if you meet again.`,
      action: {
        title: 'Forget Person',
        destructive: true,
        onPress: () => {
          usePeople
            .getState()
            .forget(address)
            .catch(error => console.warn('[people]', error));
        },
      },
    });
  }

  function confirmBlock() {
    ask(
      blockConfirmation(personTitle(person!), () => {
        useDirect
          .getState()
          .block(address)
          .catch(error => console.warn('[direct]', error));
      }),
    );
  }

  return (
    <PageScroll
      onScroll={dialScroll}
      style={styles.scroll}
      contentContainerStyle={[styles.content, { paddingBottom: dialPad }]}
    >
      {shownCard ? (
        <View style={styles.cardWrap}>
          <ShareCardView
            card={shownCard}
            seed={address}
            photo={photo}
            common={common}
            aboutTestID="person-about"
          />
          <Text style={styles.address} selectable>
            {shortAddress(address)}
          </Text>
        </View>
      ) : (
        <View style={styles.heading}>
          <PersonAvatar
            name={knownName(person) ?? '?'}
            address={address}
            size={AVATAR}
          />
          <Text style={styles.name} accessibilityRole="header">
            {title}
          </Text>
          {person.about !== '' && (
            <Text testID="person-about" style={styles.about}>
              {person.about}
            </Text>
          )}
          <Text style={styles.address} selectable>
            {shortAddress(address)}
          </Text>
        </View>
      )}

      <FriendButton
        address={address}
        name={title}
        onOpenAddFriend={renewing => setFriendSheet({ renewing })}
      />

      <Group header="Circles together">
        {circles.length > 0 ? (
          circles.map(name => <Row key={name} title={name} serif />)
        ) : (
          <Row title="None" />
        )}
      </Group>

      <Group header="When you met" footer="Kept on this phone only.">
        <Row title="First" value={formatDateTime(person.firstSeen)} />
        <Row
          title="Last message"
          value={
            person.lastMessage === null
              ? 'None'
              : formatDateTime(person.lastMessage)
          }
        />
        <Row
          title="Last nearby"
          value={
            person.lastNear === null
              ? 'Not seen'
              : formatDateTime(person.lastNear)
          }
        />
        <Row title="Times nearby" value={String(person.nearCount)} />
      </Group>

      <Group>
        <Row
          title={blocked ? 'Unblock' : 'Block'}
          tone={blocked ? undefined : 'danger'}
          centered
          onPress={() =>
            blocked
              ? useDirect
                  .getState()
                  .unblock(address)
                  .catch(() => {})
              : confirmBlock()
          }
        />
        <Row
          title="Report"
          tone="danger"
          centered
          onPress={() =>
            ask(reportConfirmation(address, personTitle(person!), blocked))
          }
        />
        <Row
          title="Forget this person"
          tone="danger"
          centered
          onPress={confirmForget}
        />
      </Group>

      {sheet}

      <AddFriendSheet
        visible={friendSheet !== null}
        address={address}
        renewing={friendSheet?.renewing}
        onClose={() => setFriendSheet(null)}
      />
    </PageScroll>
  );
}

const useStyles = makeStyles((colors, type) => ({
  scroll: { flex: 1, backgroundColor: colors.paper },
  content: { padding: spacing.md, gap: spacing.lg, paddingBottom: spacing.xl },
  cardWrap: { gap: spacing.xs, alignItems: 'stretch' },
  heading: { alignItems: 'center', gap: spacing.xs },
  name: { ...type.title2, color: colors.ink, textAlign: 'center' },
  about: { ...type.bodySerif, color: colors.ink, textAlign: 'center' },
  address: { ...type.footnote, color: colors.faded, textAlign: 'center' },
}));
