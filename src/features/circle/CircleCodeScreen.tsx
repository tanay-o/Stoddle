// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import QRCode from 'react-native-qrcode-svg';

import { circleCode } from '../../domain/docs';
import { DEFAULT_PLACE } from '../../domain/paintingPlace';
import { useCircle } from '../../stores/circle';
import { useCircles } from '../../stores/circles';
import { useIdentity } from '../../stores/identity';
import { BindingFill } from '../../ui/BindingFill';
import { PageScroll } from '../../ui/PageScroll';
import { EmptyState } from '../../ui/EmptyState';
import { PaintingBackdrop } from '../../ui/PaintingBackdrop';
import { backgroundPicture } from '../../ui/circleBackgrounds';
import { QrCodeIcon } from '../../ui/icons';
import {
  inCeremony,
  makeStyles,
  sizes,
  spacing,
  useColors,
} from '../../ui/theme';
import { useDialInset } from '../../ui/dialInset';
import { PersonAvatar } from '../PersonAvatar';

/** The faces that fit in one row. */
const MOST_READERS = 6;

/**
 * The circle's own code, on a card in its colour, or its painting when it has one (1.2, user-approved
 * pictures 2026-12-27). Anyone in the circle can show it; the request goes to its admins.
 */
export function CircleCodeScreen() {
  const colors = useColors();
  const styles = useStyles();
  // The dial floats over the screen: the content ends above it.
  const dialPad = useDialInset();
  const circleId = useCircles(state => state.activeCircleId);
  const circle = useCircles(state =>
    state.circles.find(c => c.id === state.activeCircleId),
  );
  const painted = backgroundPicture(circle?.background) !== null;
  const name = useCircle(state => state.name);
  const members = useCircle(state => state.members);
  const me = useIdentity(state => state.address);

  // This phone first when it is an admin, so the person showing the code can say yes on the spot.
  const admins = members
    .filter(m => m.role === 'admin')
    .map(m => m.address)
    .sort((a, b) => Number(b === me) - Number(a === me));

  if (!circleId || admins.length === 0) {
    return (
      <EmptyState
        icon={QrCodeIcon}
        title="Code not ready"
        text="This phone hasn't met the circle's members yet. Stay near one of them."
      />
    );
  }

  const shown = members.slice(0, MOST_READERS);

  return (
    <PageScroll
      style={styles.scroll}
      contentContainerStyle={[styles.content, { paddingBottom: dialPad }]}
    >
      <View style={styles.lift}>
        <View style={styles.card}>
          {circle && painted ? (
            <>
              <PaintingBackdrop
                testID="code-painting"
                id={circle.background!}
                focus={(circle.backgroundPlace ?? DEFAULT_PLACE).card}
              />
              <Shade />
            </>
          ) : (
            <BindingFill binding={circle?.binding ?? 'buckram'} />
          )}
          <Text
            style={inCeremony(name ?? '') ? styles.name : styles.plainName}
            accessibilityRole="header"
          >
            {name}
          </Text>
          <View
            style={styles.readers}
            accessible
            accessibilityLabel={
              members.length === 1 ? '1 reader' : `${members.length} readers`
            }
          >
            {shown.map((m, i) => (
              <View key={m.address} style={i > 0 ? styles.over : undefined}>
                <PersonAvatar
                  address={m.address}
                  name={m.name ?? '?'}
                  size={sizes.codeReader}
                />
              </View>
            ))}
            {members.length > shown.length ? (
              <Text style={styles.more}>+{members.length - shown.length}</Text>
            ) : null}
          </View>
          <View
            style={styles.qr}
            accessible
            accessibilityRole="image"
            accessibilityLabel={`The code of ${name}`}
          >
            <QRCode
              value={circleCode({ id: circleId, name: name ?? '', admins })}
              size={sizes.circleCode}
              color={colors.qrInk}
              backgroundColor={colors.qrPaper}
            />
          </View>
        </View>
      </View>
      <Text style={styles.line}>
        {admins[0] === me
          ? 'Readers scan this with Stoddle to ask to join. Their request shows on Circles.'
          : 'Readers scan this with Stoddle to ask to join. An admin lets them in, so one needs to be nearby with Stoddle open.'}
      </Text>
    </PageScroll>
  );
}

/** Darker behind the name and the readers, clear below them. */
function Shade() {
  const colors = useColors();
  return (
    <Svg style={StyleSheet.absoluteFill}>
      <Defs>
        <LinearGradient id="code-shade" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={colors.qrInk} stopOpacity={0.77} />
          <Stop offset="0.34" stopColor={colors.qrInk} stopOpacity={0.45} />
          <Stop offset="0.7" stopColor={colors.qrInk} stopOpacity={0} />
        </LinearGradient>
      </Defs>
      <Rect width="100%" height="100%" fill="url(#code-shade)" />
    </Svg>
  );
}

const useStyles = makeStyles((colors, type) => ({
  scroll: { flex: 1, backgroundColor: colors.paper },
  content: { padding: spacing.lg, gap: spacing.lg },
  // The shadow is on its own view: the card clips the painting to its corners.
  lift: { borderRadius: 30, boxShadow: colors.bookShade },
  card: {
    alignItems: 'center',
    borderRadius: 30,
    overflow: 'hidden',
    padding: spacing.lg,
  },
  name: { ...type.ceremony, color: colors.giltBright, textAlign: 'center' },
  plainName: { ...type.title1, color: colors.giltBright, textAlign: 'center' },
  readers: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.md,
  },
  over: { marginLeft: -9 },
  more: { ...type.headline, color: colors.onBinding, marginLeft: spacing.sm },
  qr: {
    backgroundColor: colors.qrPaper,
    borderRadius: 22,
    padding: 14,
    marginTop: spacing.md + spacing.xs,
  },
  line: { ...type.subhead, color: colors.faded, textAlign: 'center' },
}));
