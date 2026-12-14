// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * One profile sheet, opened from a name or picture in Chat, Members or a meetup's check-in: their
 * share card, what you have in common, and (opened inside a circle) the circle's books they read
 * with their page and Last read. Includes Friend actions, Message (0.10.0), and View profile.
 */
import React, { useState } from 'react';
import { Text, View } from 'react-native';

import { shortAddress } from '../../domain/docs';
import { lastRead } from '../../domain/lastRead';
import { knownName } from '../../domain/people';
import { useCircle } from '../../stores/circle';
import { usePeople } from '../../stores/people';
import { useProfileSheet } from '../../stores/profileSheet';
import { deviceTimeZone } from '../../stores/stats';
import { BookCover } from '../../ui/BookCover';
import { Button } from '../../ui/Button';
import { GrowSheet } from '../../ui/GrowSheet';
import { makeStyles, spacing, tabular } from '../../ui/theme';
import { lastReadText } from '../log/BookTiles';
import { AddFriendSheet } from '../me/AddFriendSheet';
import { goTo } from '../navigationRef';
import { useLookOf } from '../PersonAvatar';
import { ShareCardView } from '../ShareCardView';
import { FriendButton } from './FriendButton';
import { fallbackCard, usePersonCard } from './usePersonCard';

export function ProfileSheet() {
  const styles = useStyles();
  const address = useProfileSheet(state => state.address);
  const fromCircle = useProfileSheet(state => state.circleId);
  const close = useProfileSheet(state => state.close);
  const circleId = useCircle(state => state.circleId);
  const circleName = useCircle(state => state.name);
  const books = useCircle(state => state.books);
  const covers = useCircle(state => state.covers);
  const member = useCircle(state =>
    state.members.find(m => m.address === address),
  );
  const theirReading = useCircle(state =>
    address ? state.reading[address] : undefined,
  );
  const person = usePeople(state =>
    state.people.find(p => p.address === address),
  );
  const inCircle = fromCircle !== null && fromCircle === circleId;
  const { card, common } = usePersonCard(address, inCircle ? circleId : null);
  const { look, photo } = useLookOf(address ?? '');
  const [pendingFriend, setPendingFriend] = useState<{
    address: string;
    renewing: boolean;
  } | null>(null);
  const [friendSheet, setFriendSheet] = useState<{
    address: string;
    renewing: boolean;
  } | null>(null);

  const name =
    member?.name ?? knownName(person) ?? (address ? shortAddress(address) : '');
  const about = member?.about || person?.about || '';
  const shownCard = card
    ? card.name !== ''
      ? card
      : { ...card, name }
    : fallbackCard(name, about, look);
  // Their circle reading shows only when the sheet was opened from the circle on screen.
  const read = inCircle
    ? (theirReading?.bookIds ?? []).flatMap(id => {
        const b = books.find(each => each.id === id);
        return b ? [b] : [];
      })
    : [];
  const now = Date.now();
  const timeZone = deviceTimeZone();

  function message() {
    if (!address) return;
    close();
    goTo('Messages', 'Direct', { address });
  }

  function viewInPeople() {
    if (!address) return;
    close();
    goTo('Messages', 'Person', { address });
  }

  function openAddFriend(renewing: boolean) {
    if (!address) return;
    setPendingFriend({ address, renewing });
    close();
  }

  return (
    <>
      <GrowSheet
        visible={address !== null}
        from={null}
        title={name}
        onClose={close}
        onClosed={() => {
          if (!pendingFriend) return;
          setFriendSheet(pendingFriend);
          setPendingFriend(null);
        }}
      >
        {address && (
          <View style={styles.body}>
            <ShareCardView
              card={shownCard}
              seed={address}
              photo={photo}
              common={common}
            />

            {inCircle && read.length > 0 && (
              <View style={styles.section}>
                <Text style={styles.header} accessibilityRole="header">
                  {`Reading in ${circleName ?? 'this circle'}`}
                </Text>
                {read.map(b => {
                  const ended = theirReading?.lastEnded[b.id] ?? null;
                  const last = lastReadText(
                    lastRead(ended === null ? [] : [ended], now, timeZone),
                  );
                  return (
                    <View key={b.id} style={styles.book}>
                      <BookCover binding={b.binding} image={covers[b.id]} />
                      <View style={styles.bookText}>
                        <Text style={styles.title} numberOfLines={2}>
                          {b.book.title}
                        </Text>
                        <Text style={styles.detail}>
                          {`p. ${theirReading?.pages[b.id] ?? 0} · ${last}`}
                        </Text>
                      </View>
                    </View>
                  );
                })}
              </View>
            )}

            <View style={styles.actions}>
              <FriendButton
                address={address}
                name={name}
                onOpenAddFriend={openAddFriend}
              />
              <Button title="Message" onPress={message} />
              <Button
                title="View profile"
                variant="plain"
                onPress={viewInPeople}
              />
            </View>
          </View>
        )}
      </GrowSheet>
      <AddFriendSheet
        visible={friendSheet !== null}
        address={friendSheet?.address ?? null}
        renewing={friendSheet?.renewing}
        onClose={() => setFriendSheet(null)}
      />
    </>
  );
}

const useStyles = makeStyles((colors, type) => ({
  body: { gap: spacing.lg },
  actions: { gap: spacing.sm },
  section: { gap: spacing.sm },
  header: { ...type.footnote, color: colors.faded },
  book: { flexDirection: 'row', alignItems: 'center', gap: spacing.row },
  bookText: { flex: 1, gap: 2 },
  title: { ...type.body, color: colors.ink },
  detail: { ...type.footnote, ...tabular, color: colors.faded },
}));
