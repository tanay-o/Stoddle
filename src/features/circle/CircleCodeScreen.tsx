// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { circleCode } from '../../domain/docs';
import { useCircle } from '../../stores/circle';
import { useCircles } from '../../stores/circles';
import { useIdentity } from '../../stores/identity';
import { PageScroll } from '../../ui/PageScroll';
import { EmptyState } from '../../ui/EmptyState';
import { Card } from '../../ui/Group';
import { QrCodeIcon } from '../../ui/icons';
import { makeStyles, radius, sizes, spacing, useColors } from '../../ui/theme';
import { useDialInset } from '../../ui/dialInset';

// The same light margin as the Me tab's code, so cameras find its edge on the dark card too.
const QR_QUIET_ZONE = 14;

/** The circle's own code. Anyone in the circle can show it; the request goes to its admins. */
export function CircleCodeScreen() {
  const colors = useColors();
  const styles = useStyles();
  // The dial floats over the screen: the content ends above it.
  const dialPad = useDialInset();
  const circleId = useCircles(state => state.activeCircleId);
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

  const meAdmin = admins[0] === me;

  return (
    <PageScroll
      style={styles.scroll}
      contentContainerStyle={[styles.content, { paddingBottom: dialPad }]}
    >
      <Card style={styles.card}>
        <Text style={styles.name}>{name}</Text>
        <View style={styles.qr}>
          <QRCode
            value={circleCode({ id: circleId, name: name ?? '', admins })}
            size={sizes.qr}
            color={colors.qrInk}
            backgroundColor={colors.qrPaper}
            quietZone={QR_QUIET_ZONE}
          />
        </View>
        <Text style={styles.caption}>
          Friends scan this with Join a circle, on Circles.
        </Text>
        <Text style={styles.line}>
          {meAdmin
            ? 'Their request shows on Circles. Accept it to let them in.'
            : 'An admin lets them in, so one needs to be nearby with Stoddle open.'}
        </Text>
      </Card>
    </PageScroll>
  );
}

const useStyles = makeStyles((colors, type, fonts) => ({
  scroll: { flex: 1, backgroundColor: colors.paper },
  content: { padding: spacing.md, gap: spacing.lg },
  card: { alignItems: 'center' },
  name: {
    ...type.title2,
    fontFamily: fonts.regular,
    color: colors.ink,
    textAlign: 'center',
  },
  qr: {
    backgroundColor: colors.qrPaper,
    borderRadius: radius.sm,
    overflow: 'hidden',
  },
  caption: { ...type.subhead, color: colors.ink, textAlign: 'center' },
  line: { ...type.footnote, color: colors.faded, textAlign: 'center' },
}));
