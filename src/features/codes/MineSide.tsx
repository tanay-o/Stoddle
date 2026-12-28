// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Your code, for a friend to scan (Scan, or Join a circle's camera): one plain card with your picture
 * standing over its top edge. The card is light in both themes, so every camera reads the code. The
 * address itself isn't shown; Copy address copies it.
 */
import React, { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { ScrollView, Text, View } from 'react-native';
import Clipboard from '@react-native-clipboard/clipboard';
import QRCode from 'react-native-qrcode-svg';

import { inviteCode } from '../../domain/docs';
import { useHello } from '../../stores/hello';
import { useIdentity } from '../../stores/identity';
import { useProfiles } from '../../stores/profiles';
import { Avatar } from '../../ui/Avatar';
import { Button } from '../../ui/Button';
import { Group } from '../../ui/Group';
import { Skeleton } from '../../ui/Skeleton';
import { StatusLine } from '../../ui/StatusLine';
import { useDialInset } from '../../ui/dialInset';
import { CheckIcon, CopyIcon } from '../../ui/icons';
import {
  inCeremony,
  makeStyles,
  sizes,
  spacing,
  useColors,
} from '../../ui/theme';
import { FindMeRow, HIDDEN_PAIR } from '../FindMeRow';

/** The switch's height and the air over it, which the page scrolls clear of. */
const FOOT = sizes.minTap + spacing.sm + spacing.md;

export function MineSide({ foot }: { foot: ReactNode }) {
  const styles = useStyles();
  const colors = useColors();
  const dialPad = useDialInset();
  const address = useIdentity(state => state.address);
  const meshFailed = useIdentity(state => state.meshStatus === 'failed');
  const openMesh = useIdentity(state => state.startMesh);
  const me = useProfiles(state => state.active());
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  // Stays once switched on here, so the row doesn't go from under the thumb.
  const visible = useHello(state => state.visible);
  const [hiddenAtFirst] = useState(() => !useHello.getState().visible);
  const name = me?.name ?? '';
  return (
    <View style={styles.page}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: dialPad + FOOT },
        ]}
        alwaysBounceVertical={false}
      >
        <View style={styles.card}>
          <View style={styles.face}>
            <Avatar
              name={name}
              seed={me?.handle ?? ''}
              size={sizes.codeFace}
              look={me ? { symbol: me.symbol, colour: me.colour } : undefined}
            />
          </View>
          <Text style={inCeremony(name) ? styles.name : styles.plainName}>
            {name}
          </Text>
          {me?.handle ? <Text style={styles.handle}>@{me.handle}</Text> : null}
          <View
            style={styles.code}
            accessible
            accessibilityRole="image"
            accessibilityLabel="Your code"
          >
            {address ? (
              <QRCode
                value={inviteCode(address)}
                size={sizes.codeLarge}
                color={colors.qrInk}
                backgroundColor={colors.qrPaper}
              />
            ) : (
              <Skeleton width={sizes.codeLarge} height={sizes.codeLarge} />
            )}
          </View>
        </View>
        {hiddenAtFirst ? (
          <View style={styles.hidden}>
            <Group>
              <FindMeRow
                detail={visible ? undefined : `You're hidden. ${HIDDEN_PAIR}`}
              />
            </Group>
          </View>
        ) : null}
        {address ? (
          <>
            <Text style={styles.line}>
              A friend scans this to add you, write to you, or invite you to a
              circle.
            </Text>
            <Button
              compact
              variant="plain"
              title={copied ? 'Copied' : 'Copy address'}
              accessibilityLabel="Copy address"
              icon={
                copied ? (
                  <CheckIcon color={colors.buckram} size={18} />
                ) : (
                  <CopyIcon color={colors.buckram} size={18} />
                )
              }
              onPress={() => {
                Clipboard.setString(address);
                setCopied(true);
              }}
            />
          </>
        ) : meshFailed ? (
          <>
            <Text style={styles.failed}>
              Stoddle couldn't make your code yet.
            </Text>
            <Button
              compact
              title="Try again"
              variant="plain"
              onPress={() => openMesh()}
            />
          </>
        ) : (
          <StatusLine text="Making your code…" busy bare />
        )}
      </ScrollView>
      <View style={[styles.foot, { bottom: dialPad }]}>{foot}</View>
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  page: { flex: 1, backgroundColor: colors.paper },
  content: {
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md + sizes.codeFace / 2,
  },
  card: {
    alignSelf: 'stretch',
    alignItems: 'center',
    backgroundColor: colors.qrPaper,
    borderRadius: 30,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.lg,
    paddingTop: sizes.codeFace / 2 + spacing.md,
    boxShadow: colors.bookShade,
  },
  face: {
    position: 'absolute',
    top: -sizes.codeFace / 2,
    borderRadius: sizes.codeFace / 2,
    boxShadow: colors.bookShade,
  },
  name: { ...type.ceremony, color: colors.qrInk, textAlign: 'center' },
  plainName: { ...type.title1, color: colors.qrInk, textAlign: 'center' },
  handle: { ...type.subhead, color: colors.qrFaded },
  code: { marginTop: spacing.md },
  hidden: { alignSelf: 'stretch' },
  line: { ...type.subhead, color: colors.faded, textAlign: 'center' },
  failed: { ...type.subhead, color: colors.danger, textAlign: 'center' },
  foot: { position: 'absolute', left: spacing.md, right: spacing.md },
}));
