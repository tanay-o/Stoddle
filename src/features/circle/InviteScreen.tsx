// SPDX-License-Identifier: AGPL-3.0-or-later
import React, { useRef, useState } from 'react';

import { parseCircleCode, parseInviteCode } from '../../domain/docs';
import { useCircle } from '../../stores/circle';
import { Button } from '../../ui/Button';
import { meshErrorText } from '../meshErrorText';
import { ensureNearby } from '../nearbyGate';
import { QrScanner, ScanMessage, ScanOutcome } from '../scan/QrScanner';

type Result =
  | { kind: 'sending' }
  | { kind: 'sent' }
  | { kind: 'error'; text: string }
  | null;

export function InviteScreen() {
  const invite = useCircle(state => state.invite);
  const [result, setResult] = useState<Result>(null);
  const [invited, setInvited] = useState<string | null>(null);
  // The request can turn out not to have reached their phone yet; the SDK keeps trying.
  const waiting = useCircle(
    state => invited !== null && state.undelivered.includes(invited),
  );
  const busy = useRef(false);

  async function handle(code: string | undefined) {
    if (busy.current || !code) return;
    const address = parseInviteCode(code);
    if (!address) {
      setResult({
        kind: 'error',
        text: parseCircleCode(code)
          ? "That's a circle's code. To join a circle, use Join a circle on Home."
          : "That isn't a Stoddle code.",
      });
      return;
    }
    busy.current = true;
    if (!(await ensureNearby())) {
      busy.current = false;
      return;
    }
    setResult({ kind: 'sending' });
    try {
      await invite(address);
      setInvited(address);
      setResult({ kind: 'sent' });
    } catch (e) {
      setResult({ kind: 'error', text: meshErrorText(e) });
      busy.current = false;
    }
  }

  return (
    <QrScanner
      onCode={handle}
      onError={text => setResult({ kind: 'error', text })}
      active={result?.kind !== 'sent'}
      busy={result?.kind === 'sending'}
      permissionText="Stoddle uses the camera to scan a friend's code."
    >
      {result?.kind === 'sent' ? (
        <>
          <ScanOutcome
            waiting={waiting}
            title={waiting ? 'Invite not delivered yet' : 'Invite sent'}
            line={
              waiting
                ? 'It goes out when your phones are near each other. Stay close with the app open on both.'
                : "They'll join once they accept on their phone."
            }
          />
          <Button
            compact
            title="Scan another"
            variant="plain"
            onPress={() => {
              busy.current = false;
              setResult(null);
            }}
          />
        </>
      ) : (
        <ScanMessage
          tone={result?.kind === 'error' ? 'danger' : 'plain'}
          text={
            result?.kind === 'error'
              ? result.text
              : result?.kind === 'sending'
              ? 'Sending the invite…'
              : "Point the camera at the code on your friend's Me tab."
          }
        />
      )}
    </QrScanner>
  );
}
