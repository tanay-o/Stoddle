// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { Platform } from 'react-native';

import { syncProblemText } from '../domain/syncHealth';
import { useSyncHealth, useSyncProblem } from '../stores/syncHealth';
import { Group, Row } from '../ui/Group';
import { StatusLine } from '../ui/StatusLine';
import { showSyncProblem } from './nearbyGate';

const warn = (error: unknown) => console.warn('[SyncLine]', error);

/**
 * Under the header of Home, Circle, a chat and Messages while sync comes up, and whenever
 * something stands in its way (Bluetooth off or not allowed, sync down). Tapping it opens the same
 * dialog as a nearby action, with the fix.
 */
export function SyncLine() {
  const problem = useSyncProblem();
  // Sync that is off shows at the dial: red ribbons, and the capsule that starts it.
  if (!problem || problem === 'sync_off') return null;
  const text = syncProblemText(problem, Platform.OS);
  if (problem === 'starting') return <StatusLine text={text.line} busy />;
  return (
    <StatusLine
      text={text.line}
      tone="danger"
      hint="Shows what to do."
      onPress={() => {
        showSyncProblem(problem).catch(warn);
      }}
    />
  );
}

/** Why nobody nearby can be seen, when sync stands in the way; null otherwise. */
export function useNearbyProblemText(): string | null {
  const problem = useSyncProblem();
  return problem ? syncProblemText(problem, Platform.OS).nearby : null;
}

/** The fix as one row, under a "nobody nearby" note. Nothing when there is no fix to offer. */
export function NearbyFix() {
  const problem = useSyncProblem();
  const fix = useSyncHealth(state => state.fix);
  if (!problem) return null;
  const { actionLabel } = syncProblemText(problem, Platform.OS);
  if (!actionLabel) return null;
  return (
    <Group>
      <Row
        title={actionLabel}
        tone="accent"
        centered
        onPress={() => {
          fix().catch(warn);
        }}
      />
    </Group>
  );
}
