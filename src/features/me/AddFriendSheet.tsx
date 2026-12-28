// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Add a friend, in person (0.10.0; laid out as the menus are in 1.2, user-approved pictures
 * 2026-12-27): who, from the people nearby or by a code; then, on one page, what they will see, as
 * which of your profiles, and for how long; then the wait for their yes. Renewing is that same page.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { useKeyboardState } from 'react-native-keyboard-controller';

import {
  CUSTOM_DAYS_MAX,
  DEFAULT_FRIEND_DAYS,
  FRIEND_DAYS,
  daysLabel,
} from '../../domain/friends';
import { shareCard } from '../../domain/shareCard';
import { knownName } from '../../domain/people';
import { useEvents } from '../../stores/events';
import { useFriends } from '../../stores/friends';
import { useHello } from '../../stores/hello';
import { useNearby } from '../../stores/nearby';
import { useNotices } from '../../stores/notices';
import { usePeople } from '../../stores/people';
import { useProfiles } from '../../stores/profiles';
import { ActionSheet } from '../../ui/ActionSheet';
import { Button } from '../../ui/Button';
import { Group } from '../../ui/Group';
import { haptics } from '../../ui/haptics';
import { CameraIcon, QrCodeIcon } from '../../ui/icons';
import {
  pictureColours,
  makeStyles,
  radius,
  sizes,
  spacing,
} from '../../ui/theme';
import { FindMeRow, HIDDEN_PAIR } from '../FindMeRow';
import { TwoPhones } from '../NearbyPicture';
import { PersonAvatar } from '../PersonAvatar';
import { FindMeAsk } from '../SyncAskHost';
import { personTop } from '../menuTop';
import { goTo } from '../navigationRef';
import { ensureNearby } from '../nearbyGate';
import { NoticeRow } from '../notices/NoticeRow';
import { NearbyFix, useNearbyProblemText } from '../SyncLine';
import {
  CardLines,
  TwoFaces,
  friendActions,
  friendsTitle,
  untilLine,
  wordsTop,
} from './friendParts';

interface Props {
  visible: boolean;
  /** Who; null lets you pick someone nearby. */
  address: string | null;
  /** Renewing an ended friendship: only How long, then Renew. */
  renewing?: boolean;
  onClose(): void;
}

type Step = 'who' | 'ask' | 'sent';

const warn = (error: unknown) => console.warn('[friends]', error);

export function AddFriendSheet({ visible, address, renewing, onClose }: Props) {
  const nearbyProblem = useNearbyProblemText();
  const requests = useNotices().filter(n => n.kind === 'friend_request');
  const styles = useStyles();
  const profiles = useProfiles(state => state.profiles);
  const activeId = useProfiles(state => state.activeId);
  const versions = useProfiles(state => state.versions);
  const present = useNearby(state => state.present);
  const people = usePeople(state => state.people);
  const byCircle = useEvents(state => state.byCircle);
  const friends = useFriends(state => state.friends);
  const keyboard = useKeyboardState(state => state.height);
  const [who, setWho] = useState<string | null>(address);
  const [step, setStep] = useState<Step>('who');
  const [profileId, setProfileId] = useState<string | null>(activeId);
  const [days, setDays] = useState<number>(DEFAULT_FRIEND_DAYS);
  const [custom, setCustom] = useState<string | null>(null);
  const [seenAs, setSeenAs] = useState<string[]>([]);

  const visibleNearby = useHello(state => state.visible);
  // The switch stays once used, so it doesn't go from under the thumb.
  const [hiddenAtFirst, setHiddenAtFirst] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setHiddenAtFirst(!useHello.getState().visible);
    setWho(address);
    setProfileId((renewing && friend?.profileId) || activeId);
    setDays(DEFAULT_FRIEND_DAYS);
    setCustom(null);
    setStep(address ? 'ask' : 'who');
    // On opening only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  // The profiles this person already sees, through circles you share.
  useEffect(() => {
    if (!who) return;
    const shared = Object.entries(byCircle)
      .filter(([, circle]) => circle.members.some(m => m.address === who))
      .map(([id]) => id);
    Promise.all(shared.map(id => useProfiles.getState().forCircle(id)))
      .then(found =>
        setSeenAs([...new Set(found.filter(Boolean).map(p => p!.id))]),
      )
      .catch(warn);
  }, [who, byCircle]);

  const person = people.find(p => p.address === who);
  const name = knownName(person) ?? 'Them';
  const friend = friends.find(f => f.address === who);
  const theirCard = friend?.card;
  const mine = profiles.find(p => p.id === profileId) ?? profiles[0];
  const linked = seenAs.some(id => id !== profileId);
  const nearbyPeople = useMemo(
    () =>
      present.map(a => ({
        address: a,
        name: knownName(people.find(p => p.address === a)),
      })),
    [present, people],
  );
  const customDays = custom === null ? null : Number(custom);
  const chosenDays =
    customDays !== null &&
    Number.isInteger(customDays) &&
    customDays >= 1 &&
    customDays <= CUSTOM_DAYS_MAX
      ? customDays
      : custom === null
      ? days
      : null;

  async function send() {
    if (!who || !mine || chosenDays === null) return;
    // In person: with sync in the way, the request wouldn't reach them.
    if (!(await ensureNearby())) return;
    haptics.choose();
    if (renewing) {
      await useFriends.getState().renew(who, chosenDays).catch(warn);
      onClose();
      return;
    }
    await useFriends.getState().ask(who, mine.id, chosenDays).catch(warn);
    setStep('sent');
  }

  if (step === 'who')
    return (
      <ActionSheet
        visible={visible}
        title="Add a friend"
        top={wordsTop(
          nearbyPeople.length > 0
            ? 'People nearby with Stoddle open'
            : visibleNearby
            ? undefined
            : "You're hidden",
        )}
        actions={[
          {
            title: 'Scan their code',
            Icon: CameraIcon,
            onPress: () => goTo('Messages', 'ScanCode'),
          },
          {
            title: 'Show my code',
            Icon: QrCodeIcon,
            onPress: () => goTo('Messages', 'ScanCode', { side: 'mine' }),
          },
        ]}
        onClose={onClose}
      >
        <FindMeAsk />
        {/* Requests that wait can be answered here too (2026-12-28). */}
        {requests.length > 0 ? (
          <View style={styles.requests}>
            {requests.map(n => (
              <NoticeRow key={n.id} notice={n} onOpen={onClose} />
            ))}
          </View>
        ) : null}
        {nearbyPeople.length > 0 ? (
          <View style={styles.near}>
            {nearbyPeople.map(p => (
              <Pressable
                key={p.address}
                accessibilityRole="button"
                accessibilityLabel={p.name ?? 'Someone nearby'}
                onPress={() => {
                  haptics.choose();
                  setWho(p.address);
                  setStep('ask');
                }}
                style={({ pressed }) => [
                  styles.person,
                  pressed && styles.pressed,
                ]}
              >
                <PersonAvatar
                  address={p.address}
                  name={p.name ?? '?'}
                  size={sizes.avatarLarge}
                />
                <Text style={styles.personName} numberOfLines={2}>
                  {p.name ?? 'Someone nearby'}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : (
          <View style={styles.body}>
            {hiddenAtFirst ? (
              <>
                {visibleNearby ? null : <TwoPhones hidden />}
                <Text style={[styles.note, styles.centred]}>
                  {visibleNearby
                    ? 'People nearby can find you now.'
                    : HIDDEN_PAIR}
                </Text>
                <Group>
                  <FindMeRow />
                </Group>
              </>
            ) : null}
            <Text style={styles.note}>
              {nearbyProblem ??
                'Nobody nearby yet. Ask your friend to start sync too. Then their phone shows here, or scan their code.'}
            </Text>
            <NearbyFix />
          </View>
        )}
      </ActionSheet>
    );

  if (step === 'sent' && who) {
    const active = friend?.state === 'active';
    // Gone while this was open: they said not now.
    const refused = friend === undefined;
    return (
      <ActionSheet
        visible={visible}
        title={
          active
            ? friendsTitle(name)
            : refused
            ? `${name} said not now`
            : `Waiting for ${name}…`
        }
        top={wordsTop(
          active
            ? untilLine(friend.lapsesAt)
            : refused
            ? 'You can ask again another time.'
            : 'Stay near each other.',
        )}
        actions={active ? friendActions(who, name) : []}
        cancelTitle={active || refused ? 'Done' : 'Take it back'}
        onCancel={() => {
          if (!active && !refused)
            useFriends.getState().takeBack(who).catch(warn);
        }}
        onClose={onClose}
      >
        {refused ? null : (
          <TwoFaces address={who} name={name} together={active} />
        )}
      </ActionSheet>
    );
  }

  return (
    <ActionSheet
      visible={visible && who !== null}
      title={name}
      top={
        who
          ? personTop(
              who,
              name,
              renewing ? 'Stay friends for longer' : 'Add as a friend',
            )
          : undefined
      }
      actions={[]}
      lift={keyboard}
      onClose={onClose}
    >
      <View style={styles.body}>
        <FindMeAsk />
        {mine ? (
          <View style={styles.part}>
            <Text style={styles.label}>{name} will see</Text>
            {profiles.length > 1 && !renewing ? (
              <View style={styles.pills}>
                {profiles.map(p => (
                  <Pressable
                    key={p.id}
                    accessibilityRole="radio"
                    accessibilityLabel={p.label}
                    accessibilityState={{ checked: p.id === profileId }}
                    onPress={() => {
                      haptics.choose();
                      setProfileId(p.id);
                    }}
                    style={[styles.pill, p.id === profileId && styles.pillOn]}
                  >
                    <View
                      style={[
                        styles.dot,
                        { backgroundColor: pictureColours[p.colour].fill },
                      ]}
                    />
                    <Text
                      style={[
                        styles.pillText,
                        p.id === profileId && styles.pillTextOn,
                      ]}
                    >
                      {p.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
            <CardLines
              card={shareCard(mine, versions[mine.id] ?? [])}
              seed={mine.handle}
            />
            {linked && !renewing ? (
              <Text style={styles.warning}>
                ⚠ {name} can tell these are both you.
              </Text>
            ) : null}
          </View>
        ) : null}
        {theirCard && !renewing ? (
          <View style={styles.part}>
            <Text style={styles.label}>You'll see</Text>
            <CardLines card={theirCard} seed={who ?? ''} />
          </View>
        ) : null}
        <View style={styles.part}>
          <Text style={styles.label}>Friends for</Text>
          <View style={styles.pills} accessibilityRole="radiogroup">
            {FRIEND_DAYS.map(d => {
              const on = custom === null && days === d;
              return (
                <Pressable
                  key={d}
                  accessibilityRole="radio"
                  accessibilityLabel={daysLabel(d)}
                  accessibilityState={{ checked: on }}
                  onPress={() => {
                    haptics.tick();
                    setDays(d);
                    setCustom(null);
                  }}
                  style={[styles.pill, on && styles.pillOn]}
                >
                  <Text style={[styles.pillText, on && styles.pillTextOn]}>
                    {daysLabel(d)}
                  </Text>
                </Pressable>
              );
            })}
            <Pressable
              accessibilityRole="radio"
              accessibilityLabel="Custom"
              accessibilityState={{ checked: custom !== null }}
              onPress={() => setCustom(custom ?? String(days))}
              style={[styles.pill, custom !== null && styles.pillOn]}
            >
              <Text
                style={[styles.pillText, custom !== null && styles.pillTextOn]}
              >
                Custom
              </Text>
            </Pressable>
          </View>
          {custom !== null && (
            <View style={styles.customRow}>
              <TextInput
                accessibilityLabel="Days"
                keyboardType="number-pad"
                value={custom}
                onChangeText={setCustom}
                style={styles.input}
                maxLength={3}
              />
              <Text style={styles.note}>days, up to {CUSTOM_DAYS_MAX}</Text>
            </View>
          )}
        </View>
        <Button
          title={renewing ? 'Renew' : `Ask ${name}`}
          disabled={chosenDays === null}
          onPress={() => {
            send().catch(warn);
          }}
        />
        <Text style={[styles.note, styles.centred]}>
          {renewing || theirCard
            ? 'When it ends, they stay in your people.'
            : `You'll see ${name}'s card when they say yes.`}
        </Text>
      </View>
    </ActionSheet>
  );
}

const useStyles = makeStyles((colors, type) => ({
  requests: { gap: spacing.sm, marginBottom: spacing.md },
  body: { padding: spacing.md, gap: spacing.md },
  part: { gap: spacing.sm },
  near: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: spacing.md,
    padding: spacing.md,
  },
  person: { width: 88, alignItems: 'center', gap: spacing.sm },
  pressed: { opacity: 0.6 },
  personName: { ...type.subhead, color: colors.ink, textAlign: 'center' },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  pill: {
    minHeight: sizes.minTap,
    paddingHorizontal: spacing.card,
    borderRadius: radius.chip,
    backgroundColor: colors.paper,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  pillOn: { backgroundColor: colors.buckram },
  pillText: { ...type.subhead, color: colors.ink },
  pillTextOn: { color: colors.onAccent },
  dot: { width: 10, height: 10, borderRadius: 5 },
  warning: { ...type.subhead, color: colors.warning },
  label: { ...type.footnote, color: colors.faded },
  note: { ...type.footnote, color: colors.faded },
  centred: { textAlign: 'center' },
  customRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  input: {
    ...type.body,
    color: colors.ink,
    backgroundColor: colors.paper,
    borderRadius: radius.md,
    minWidth: 72,
    minHeight: sizes.minTap,
    paddingHorizontal: spacing.md,
  },
}));
