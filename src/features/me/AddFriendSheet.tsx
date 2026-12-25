// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Add a friend, in person (0.10.0): choose who (from nearby, unless given), which
 * of your profiles they get, see what each of you will see, choose how long, then send. Renewing
 * uses the same last two steps.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';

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
import { useNearby } from '../../stores/nearby';
import { usePeople } from '../../stores/people';
import { useProfiles } from '../../stores/profiles';
import { Button } from '../../ui/Button';
import { GrowSheet } from '../../ui/GrowSheet';
import { Group, Row } from '../../ui/Group';
import { haptics } from '../../ui/haptics';
import { CameraIcon } from '../../ui/icons';
import {
  pictureColours,
  makeStyles,
  radius,
  sizes,
  spacing,
  useColors,
} from '../../ui/theme';
import { PersonAvatar } from '../PersonAvatar';
import { goTo } from '../navigationRef';
import { ShareCardView } from '../ShareCardView';
import { ensureNearby } from '../nearbyGate';
import { NearbyFix, useNearbyProblemText } from '../SyncLine';

interface Props {
  visible: boolean;
  /** Who; null lets you pick someone nearby. */
  address: string | null;
  /** Renewing an ended friendship: only How long, then Renew. */
  renewing?: boolean;
  onClose(): void;
}

type Step = 'who' | 'profile' | 'report' | 'days' | 'sent';

const warn = (error: unknown) => console.warn('[friends]', error);

export function AddFriendSheet({ visible, address, renewing, onClose }: Props) {
  const nearbyProblem = useNearbyProblemText();
  const styles = useStyles();
  const colors = useColors();
  const profiles = useProfiles(state => state.profiles);
  const activeId = useProfiles(state => state.activeId);
  const versions = useProfiles(state => state.versions);
  const present = useNearby(state => state.present);
  const people = usePeople(state => state.people);
  const byCircle = useEvents(state => state.byCircle);
  const friendState = useFriends(state =>
    address ? state.stateOf(address) : null,
  );
  const friends = useFriends(state => state.friends);
  const [who, setWho] = useState<string | null>(address);
  const [step, setStep] = useState<Step>('who');
  const [profileId, setProfileId] = useState<string | null>(activeId);
  const [days, setDays] = useState<number>(DEFAULT_FRIEND_DAYS);
  const [custom, setCustom] = useState<string | null>(null);
  const [seenAs, setSeenAs] = useState<string[]>([]);

  useEffect(() => {
    if (!visible) return;
    setWho(address);
    setProfileId(activeId);
    setDays(DEFAULT_FRIEND_DAYS);
    setCustom(null);
    setStep(
      renewing
        ? 'days'
        : address
        ? profiles.length > 1
          ? 'profile'
          : 'report'
        : 'who',
    );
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
  const theirCard = friends.find(f => f.address === who)?.card;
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

  const title =
    step === 'who'
      ? 'Add a friend'
      : step === 'profile'
      ? 'Which profile?'
      : step === 'report'
      ? 'Before you connect'
      : step === 'days'
      ? 'How long?'
      : name;

  return (
    <GrowSheet visible={visible} from={null} title={title} onClose={onClose}>
      <ScrollView contentContainerStyle={styles.body}>
        {step === 'who' && (
          <>
            <Group
              footer={
                nearbyPeople.length === 0
                  ? nearbyProblem ??
                    "Nobody nearby yet. When you're together, scan their code, or wait for their phone to show here."
                  : "Pick someone nearby, or scan their code. You don't need to share a circle."
              }
            >
              {nearbyPeople.map(p => (
                <Row
                  key={p.address}
                  title={p.name ?? 'Someone nearby'}
                  left={
                    <PersonAvatar address={p.address} name={p.name ?? '?'} />
                  }
                  chevron
                  onPress={() => {
                    setWho(p.address);
                    setStep(profiles.length > 1 ? 'profile' : 'report');
                  }}
                />
              ))}
              <Row
                title="Scan their code"
                tone="accent"
                left={
                  <CameraIcon color={colors.buckram} size={sizes.rowIcon} />
                }
                onPress={() => {
                  onClose();
                  goTo('Messages', 'ScanCode');
                }}
              />
            </Group>
            {nearbyPeople.length === 0 && <NearbyFix />}
          </>
        )}

        {step === 'profile' && (
          <>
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
                  <Text style={styles.pillText}>{p.label}</Text>
                </Pressable>
              ))}
            </View>
            {linked && (
              <Text style={styles.warning}>
                ⚠ {name} can tell these are both you.
              </Text>
            )}
            <Button title="Next" onPress={() => setStep('report')} />
          </>
        )}

        {step === 'report' && mine && (
          <>
            <Text style={styles.label}>{name} will see</Text>
            <ShareCardView
              card={shareCard(mine, versions[mine.id] ?? [])}
              seed={mine.handle}
            />
            {theirCard && (
              <>
                <Text style={styles.label}>You'll see</Text>
                <ShareCardView card={theirCard} seed={who ?? ''} />
              </>
            )}
            <Text style={styles.note}>
              {theirCard
                ? `${name} sees the same before saying yes.`
                : `You'll see ${name}'s card when they say yes.`}
            </Text>
            <Button title="Next" onPress={() => setStep('days')} />
          </>
        )}

        {step === 'days' && (
          <>
            <View style={styles.pills}>
              {FRIEND_DAYS.map(d => (
                <Pressable
                  key={d}
                  accessibilityRole="radio"
                  accessibilityLabel={daysLabel(d)}
                  accessibilityState={{
                    checked: custom === null && days === d,
                  }}
                  onPress={() => {
                    haptics.tick();
                    setDays(d);
                    setCustom(null);
                  }}
                  style={[
                    styles.pill,
                    custom === null && days === d && styles.pillOn,
                  ]}
                >
                  <Text style={styles.pillText}>{daysLabel(d)}</Text>
                </Pressable>
              ))}
              <Pressable
                accessibilityRole="radio"
                accessibilityLabel="Custom"
                accessibilityState={{ checked: custom !== null }}
                onPress={() => setCustom(custom ?? String(days))}
                style={[styles.pill, custom !== null && styles.pillOn]}
              >
                <Text style={styles.pillText}>Custom</Text>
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
            <Text style={styles.note}>
              When it ends, they stay in your people, and you can renew when
              you're together.
            </Text>
            <Button
              title={renewing ? 'Renew' : 'Send'}
              disabled={chosenDays === null}
              onPress={() => send()}
            />
          </>
        )}

        {step === 'sent' && (
          <>
            <Text style={styles.status}>
              {friendState === 'active'
                ? `${name} said yes.`
                : `Waiting for ${name}…`}
            </Text>
            <Button title="Done" variant="plain" onPress={onClose} />
          </>
        )}
      </ScrollView>
    </GrowSheet>
  );
}

const useStyles = makeStyles((colors, type) => ({
  body: { padding: spacing.md, gap: spacing.md },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  pill: {
    minHeight: 44,
    paddingHorizontal: spacing.md,
    borderRadius: radius.chip,
    borderWidth: 1,
    borderColor: colors.rule,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  pillOn: { backgroundColor: colors.buckramSoft, borderColor: colors.buckram },
  pillText: { ...type.body, color: colors.ink },
  dot: { width: 10, height: 10, borderRadius: 5 },
  warning: { ...type.subhead, color: colors.warning },
  label: { ...type.footnote, color: colors.faded },
  note: { ...type.footnote, color: colors.faded },
  status: { ...type.title3, color: colors.ink, textAlign: 'center' },
  customRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  input: {
    ...type.body,
    color: colors.ink,
    backgroundColor: colors.leaf,
    borderRadius: radius.md,
    minWidth: 72,
    minHeight: 44,
    paddingHorizontal: spacing.md,
  },
}));
