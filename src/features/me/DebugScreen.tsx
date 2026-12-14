// SPDX-License-Identifier: AGPL-3.0-or-later
import React, { useEffect } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { useDebug } from '../../stores/debug';
import { useIdentity } from '../../stores/identity';
import { useCircles } from '../../stores/circles';
import { PageScroll } from '../../ui/PageScroll';
import { Button } from '../../ui/Button';
import { TIERS, TIER_NAMES } from '../../domain/unlocks';
import type { Tier } from '../../domain/unlocks';
import { useUnlocks } from '../../stores/unlocks';
import { makeStyles, spacing } from '../../ui/theme';
import { useDialInset } from '../../ui/dialInset';

const REFRESH_MS = 3000;

export function DebugScreen() {
  const forcedTier = useUnlocks(state => state.forcedTier);
  const styles = useStyles();
  // The dial floats over the screen: the content ends above it.
  const dialPad = useDialInset();
  const address = useIdentity(state => state.address);
  const circleId = useCircles(state => state.activeCircleId);
  const {
    events,
    neighbors,
    info,
    probe,
    readingDoc,
    refresh,
    probeMemberDocName,
    showReadingDoc,
  } = useDebug();

  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, REFRESH_MS);
    return () => clearInterval(timer);
  }, [refresh]);

  return (
    <PageScroll
      style={styles.scroll}
      contentContainerStyle={[styles.container, { paddingBottom: dialPad }]}
    >
      <Text style={styles.heading}>Address</Text>
      <Text selectable style={styles.value}>
        {address ?? 'not started'}
      </Text>

      <Text style={styles.heading}>Transports</Text>
      <Text style={styles.value}>
        {info ? info.transports.join(', ') || 'none' : 'unknown'}
      </Text>

      <Text style={styles.heading}>Neighbours: {neighbors.length}</Text>
      {neighbors.map(peer => (
        <Text key={peer} selectable style={styles.value}>
          {peer}
        </Text>
      ))}
      <Text style={styles.muted}>
        BLE peers reported by the SDK: {info?.bleNeighbors ?? 'unknown'}
      </Text>

      <Text style={styles.heading}>Document name p.&lt;address&gt;</Text>
      <Button
        title="Test document name"
        variant="plain"
        disabled={!address}
        onPress={() => address && probeMemberDocName(address)}
      />
      {probe && (
        <Text style={styles.value}>
          {probe.ok ? 'Accepted' : `Refused: ${probe.error}`}
        </Text>
      )}

      <Text style={styles.heading}>My reading document</Text>
      <Button
        title="Show raw JSON"
        variant="plain"
        disabled={!address || !circleId}
        onPress={() => address && circleId && showReadingDoc(circleId, address)}
      />
      {!circleId && <Text style={styles.muted}>Open a circle first.</Text>}
      {readingDoc && (
        <Text selectable style={styles.code}>
          {readingDoc}
        </Text>
      )}

      <Text style={styles.heading}>Cover unlocks</Text>
      <Text style={styles.muted}>
        Every unlock gives: {forcedTier ? TIER_NAMES[forcedTier] : 'a roll'}
      </Text>
      <View style={styles.tiers}>
        {([null, ...TIERS] as (Tier | null)[]).map(tier => (
          <Button
            key={tier ?? 'roll'}
            title={tier ? TIER_NAMES[tier] : 'Roll'}
            variant="plain"
            onPress={() => useUnlocks.getState().forceTier(tier)}
          />
        ))}
      </View>

      <Text style={styles.heading}>Last {events.length} events</Text>
      {events.map((event, index) => (
        <View key={`${event.at}-${index}`} style={styles.event}>
          <Text style={styles.eventType}>
            {new Date(event.at).toLocaleTimeString()} {event.type}
          </Text>
          <Text selectable style={styles.muted}>
            {event.detail}
          </Text>
        </View>
      ))}
    </PageScroll>
  );
}

const useStyles = makeStyles((colors, _type, fonts) => ({
  tiers: { flexDirection: 'row', flexWrap: 'wrap' },
  scroll: { flex: 1, backgroundColor: colors.paper },
  container: { padding: spacing.md, gap: spacing.sm },
  heading: {
    fontSize: 17,
    fontFamily: fonts.semiBold,
    color: colors.ink,
    marginTop: spacing.sm,
  },
  value: { fontSize: 14, color: colors.ink },
  muted: { fontSize: 12, color: colors.faded },
  code: {
    fontSize: 11,
    color: colors.ink,
    fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }),
  },
  event: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.rule,
    paddingTop: spacing.sm,
  },
  eventType: { fontSize: 13, fontFamily: fonts.semiBold, color: colors.ink },
}));
