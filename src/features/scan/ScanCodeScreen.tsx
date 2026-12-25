// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Scan a code (0.12.0): one scanner for every code the app makes. A person's code (the one on their
 * Me) offers Add friend, Message and, for a circle you run, Invite to a circle; you don't need to
 * share a circle. A circle's code asks its admins to add you, as Join a circle does.
 */
import React, { useMemo, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { parseAnyCode, shortAddress } from '../../domain/docs';
import type { CircleCode } from '../../domain/docs';
import { useCircle } from '../../stores/circle';
import { useCircles } from '../../stores/circles';
import { useEvents } from '../../stores/events';
import { useFriends } from '../../stores/friends';
import { useIdentity } from '../../stores/identity';
import { usePeople } from '../../stores/people';
import { useProfiles } from '../../stores/profiles';
import { ActionSheet } from '../../ui/ActionSheet';
import type { SheetAction } from '../../ui/ActionSheet';
import { Button } from '../../ui/Button';
import { makeStyles, sizes, spacing } from '../../ui/theme';
import { AddFriendSheet } from '../me/AddFriendSheet';
import { meshErrorText } from '../meshErrorText';
import { ensureNearby } from '../nearbyGate';
import type { MessagesParams } from '../messages/MessagesNavigator';
import { QrScanner, ScanMessage, ScanOutcome } from './QrScanner';
import { circlePicture, personTop } from '../menuTop';

type Props = NativeStackScreenProps<MessagesParams, 'ScanCode'>;

type Step =
  | { kind: 'scanning' }
  | { kind: 'error'; text: string }
  | { kind: 'person'; address: string }
  | { kind: 'invited'; address: string; circleName: string }
  | { kind: 'circle'; code: CircleCode }
  | { kind: 'joining'; code: CircleCode }
  | { kind: 'joined'; code: CircleCode; outcome: 'sent' | 'member' };

export function ScanCodeScreen({ navigation }: Props) {
  const styles = useStyles();
  const me = useIdentity(state => state.address);
  const people = usePeople(state => state.people);
  const byCircle = useEvents(state => state.byCircle);
  const [step, setStep] = useState<Step>({ kind: 'scanning' });
  const [befriending, setBefriending] = useState(false);
  const [choosingCircle, setChoosingCircle] = useState(false);
  const holding = useRef(false);
  const address =
    step.kind === 'person' || step.kind === 'invited' ? step.address : null;
  const friendState = useFriends(state =>
    address ? state.stateOf(address) : null,
  );

  const person = people.find(p => p.address === address);
  const name =
    person?.name ??
    person?.nearbyName ??
    (address ? shortAddress(address) : '');

  /** The circles you run: the ones you can invite someone to. */
  const adminCircles = useMemo(
    () =>
      Object.values(byCircle)
        .filter(c => c.myRole === 'admin')
        .map(c => ({ id: c.circleId, name: c.circleName })),
    [byCircle],
  );

  const circles = useCircles(state => state.circles);
  const bindingOf = new Map(circles.map(c => [c.id, c.binding]));

  function handle(text: string | undefined) {
    if (holding.current || !text) return;
    const code = parseAnyCode(text);
    if (!code) {
      setStep({ kind: 'error', text: "That isn't a Stoddle code." });
      return;
    }
    if (code.kind === 'person' && code.address === me) {
      setStep({ kind: 'error', text: "That's your own code." });
      return;
    }
    holding.current = true;
    setStep(
      code.kind === 'person'
        ? { kind: 'person', address: code.address }
        : { kind: 'circle', code: code.circle },
    );
  }

  function scanAgain() {
    holding.current = false;
    setStep({ kind: 'scanning' });
  }

  async function invite(to: string, circle: { id: string; name: string }) {
    if (!(await ensureNearby())) {
      holding.current = false;
      setStep({ kind: 'scanning' });
      return;
    }
    try {
      await useCircle.getState().invite(to, circle.id);
      setStep({ kind: 'invited', address: to, circleName: circle.name });
    } catch (e) {
      holding.current = false;
      setStep({ kind: 'error', text: meshErrorText(e) });
    }
  }

  async function join(code: CircleCode) {
    if (!(await ensureNearby())) return;
    setStep({ kind: 'joining', code });
    try {
      const outcome = await useCircles.getState().requestJoin(code);
      setStep({ kind: 'joined', code, outcome });
    } catch (e) {
      holding.current = false;
      setStep({ kind: 'error', text: meshErrorText(e) });
    }
  }

  const circleActions: SheetAction[] =
    address === null
      ? []
      : adminCircles.map(c => ({
          title: c.name,
          picture: circlePicture(
            c.id,
            c.name,
            bindingOf.get(c.id),
            sizes.menuCircle,
          ),
          onPress: () => {
            invite(address, c).catch(() => {});
          },
        }));

  function panel() {
    switch (step.kind) {
      case 'person':
        return (
          <>
            <Text style={styles.question} accessibilityRole="header">
              {name}
            </Text>
            <Text style={styles.line}>
              {friendState === 'active'
                ? "You're friends."
                : friendState === 'pending_out'
                ? "They haven't answered your friend request yet."
                : friendState === 'pending_in'
                ? 'They would like to be your friend.'
                : 'Add them as a friend, message them, or invite them to a circle.'}
            </Text>
            <View style={styles.actions}>
              {friendState !== 'active' && friendState !== 'pending_out' && (
                <Button
                  compact
                  title={
                    friendState === 'pending_in'
                      ? 'Accept friend'
                      : 'Add friend'
                  }
                  onPress={() =>
                    friendState === 'pending_in'
                      ? useFriends
                          .getState()
                          .accept(
                            step.address,
                            useFriends
                              .getState()
                              .friends.find(f => f.address === step.address)
                              ?.profileId ||
                              useProfiles.getState().activeId ||
                              '',
                          )
                          .catch(() => {})
                      : setBefriending(true)
                  }
                />
              )}
              <Button
                compact
                title="Message"
                variant="plain"
                onPress={() =>
                  navigation.replace('Direct', { address: step.address })
                }
              />
              {adminCircles.length > 0 && (
                <Button
                  compact
                  title="Invite to a circle"
                  variant="plain"
                  onPress={() => setChoosingCircle(true)}
                />
              )}
            </View>
            <Button
              compact
              title="Scan another"
              variant="plain"
              onPress={scanAgain}
            />
          </>
        );
      case 'invited':
        return (
          <>
            <ScanOutcome
              title="Invite sent"
              line={`${name} joins ${step.circleName} once they accept on their phone.`}
            />
            <Button
              compact
              title="Scan another"
              variant="plain"
              onPress={scanAgain}
            />
          </>
        );
      case 'circle':
        return (
          <>
            <Text style={styles.question}>
              Ask to join{' '}
              <Text style={styles.circleName}>{step.code.name}</Text>?
            </Text>
            <Text style={styles.line}>An admin of the circle lets you in.</Text>
            <View style={styles.actions}>
              <Button
                compact
                title="Cancel"
                variant="plain"
                onPress={scanAgain}
              />
              <Button
                compact
                title="Ask to join"
                onPress={() => join(step.code)}
              />
            </View>
          </>
        );
      case 'joining':
        return <ScanMessage text="Sending your request…" />;
      case 'joined':
        return step.outcome === 'member' ? (
          <ScanOutcome
            title="Already a member"
            line={`${step.code.name} is in your Circles.`}
          />
        ) : (
          <ScanOutcome
            waiting
            title="Request sent"
            line="An admin can let you in when you're near each other with Stoddle open."
          />
        );
      case 'error':
        return <ScanMessage tone="danger" text={step.text} />;
      default:
        return (
          <ScanMessage text="Point the camera at a circle's code, or at a friend's. Theirs is on their Me page." />
        );
    }
  }

  return (
    <>
      <QrScanner
        onCode={handle}
        onError={text => setStep({ kind: 'error', text })}
        active={step.kind === 'scanning' || step.kind === 'error'}
        busy={step.kind === 'joining'}
        permissionText="Stoddle uses the camera to scan a code."
      >
        {panel()}
      </QrScanner>
      <AddFriendSheet
        visible={befriending}
        address={address}
        onClose={() => setBefriending(false)}
      />
      <ActionSheet
        visible={choosingCircle}
        title="Invite to a circle"
        top={address ? personTop(address, name, name) : undefined}
        actions={circleActions}
        onClose={() => setChoosingCircle(false)}
      />
    </>
  );
}

const useStyles = makeStyles((colors, type) => ({
  question: { ...type.headline, color: colors.ink },
  circleName: { ...type.headline, color: colors.buckram },
  line: { ...type.subhead, color: colors.faded },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    justifyContent: 'flex-end',
  },
}));
