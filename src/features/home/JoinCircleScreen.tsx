// SPDX-License-Identifier: AGPL-3.0-or-later
import React, { useRef, useState } from 'react';
import { Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { parseCircleCode, parseInviteCode } from '../../domain/docs';
import type { CircleCode } from '../../domain/docs';
import { useCircles } from '../../stores/circles';
import { Button } from '../../ui/Button';
import { makeStyles, spacing } from '../../ui/theme';
import { meshErrorText } from '../meshErrorText';
import { ensureNearby } from '../nearbyGate';
import { QrScanner, ScanMessage, ScanOutcome } from '../scan/QrScanner';
import type { CirclesParams } from '../circles/CirclesNavigator';

type Props = NativeStackScreenProps<CirclesParams, 'JoinCircle'>;

type Step =
  | { kind: 'scanning' }
  | { kind: 'error'; text: string }
  | { kind: 'confirm'; code: CircleCode }
  | { kind: 'sending'; code: CircleCode }
  | { kind: 'sent'; code: CircleCode }
  | { kind: 'member'; code: CircleCode };

export function JoinCircleScreen({ navigation }: Props) {
  const styles = useStyles();
  const requestJoin = useCircles(state => state.requestJoin);
  const openCircle = useCircles(state => state.openCircle);
  const [step, setStep] = useState<Step>({ kind: 'scanning' });
  const scanned = 'code' in step ? step.code : null;
  // An admin added this phone: the circle is on Home now.
  const joined = useCircles(
    state => scanned !== null && state.circles.some(c => c.id === scanned.id),
  );
  const holding = useRef(false);

  function handle(text: string | undefined) {
    if (holding.current || !text) return;
    const code = parseCircleCode(text);
    if (!code) {
      setStep({
        kind: 'error',
        text: parseInviteCode(text)
          ? "That's a person's code. Ask them to show the circle's code: Show circle code, on the circle's page."
          : "That isn't a Stoddle code.",
      });
      return;
    }
    holding.current = true;
    setStep({ kind: 'confirm', code });
  }

  async function ask(code: CircleCode) {
    if (!(await ensureNearby())) return;
    setStep({ kind: 'sending', code });
    try {
      const outcome = await requestJoin(code);
      setStep({ kind: outcome, code });
    } catch (e) {
      holding.current = false;
      setStep({ kind: 'error', text: meshErrorText(e) });
    }
  }

  function scanAgain() {
    holding.current = false;
    setStep({ kind: 'scanning' });
  }

  function open(id: string) {
    openCircle(id);
    navigation.popTo('CircleHome');
  }

  function panel() {
    if (scanned && (joined || step.kind === 'member')) {
      return (
        <>
          <ScanOutcome
            title={
              joined && step.kind !== 'member'
                ? "You're in"
                : 'Already a member'
            }
            line={`${scanned.name} is on your Home now.`}
          />
          <Button
            compact
            title="Open circle"
            onPress={() => open(scanned.id)}
          />
        </>
      );
    }
    switch (step.kind) {
      case 'confirm':
        return (
          <>
            <Text style={styles.question}>
              Ask to join{' '}
              <Text style={styles.circleName}>{step.code.name}</Text>?
            </Text>
            <Text style={styles.line}>
              An admin of the circle adds you once they accept.
            </Text>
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
                onPress={() => ask(step.code)}
              />
            </View>
          </>
        );
      case 'sending':
        return <ScanMessage text="Sending your request…" />;
      case 'sent':
        return (
          <ScanOutcome
            waiting
            title="Request sent"
            line="An admin adds you when your phones are near each other with the app open."
          />
        );
      case 'error':
        return <ScanMessage tone="danger" text={step.text} />;
      default:
        return <ScanMessage text="Point the camera at the circle's code." />;
    }
  }

  return (
    <QrScanner
      onCode={handle}
      onError={text => setStep({ kind: 'error', text })}
      active={step.kind === 'scanning' || step.kind === 'error'}
      busy={step.kind === 'sending'}
      permissionText="Stoddle uses the camera to scan a circle's code."
    >
      {panel()}
    </QrScanner>
  );
}

const useStyles = makeStyles((colors, type, fonts) => ({
  question: { ...type.headline, color: colors.ink, textAlign: 'center' },
  circleName: { fontFamily: fonts.regular },
  line: { ...type.subhead, color: colors.faded, textAlign: 'center' },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.sm,
  },
}));
