// SPDX-License-Identifier: AGPL-3.0-or-later
import { Alert, Linking } from 'react-native';
import { getBuildNumber, getVersion } from 'react-native-device-info';

import { REPORT_EMAIL } from '../../config';
import { reportMailto, reportMessage } from '../../domain/report';
import { useDirect } from '../../stores/direct';
import type { Confirmation } from '../../ui/useConfirm';

const warn = (error: unknown) => console.warn('[report]', error);

/**
 * Blocks `address` (unless already blocked), then opens the reader's mail app with a report to
 * Stoddle when a report address is set. Nothing is sent by the app.
 */
export async function reportPerson(
  address: string,
  name: string,
  alreadyBlocked: boolean,
): Promise<void> {
  if (!alreadyBlocked) await useDirect.getState().block(address).catch(warn);
  if (!REPORT_EMAIL) return;
  const url = reportMailto(REPORT_EMAIL, name, getVersion(), getBuildNumber());
  try {
    await Linking.openURL(url);
  } catch {
    Alert.alert(
      'No mail app',
      `To tell Stoddle what happened, email ${REPORT_EMAIL}.`,
    );
  }
}

/** What is asked before someone is reported, from their page or from a held conversation. */
export function reportConfirmation(
  address: string,
  name: string,
  alreadyBlocked: boolean,
): Confirmation {
  return {
    message: reportMessage(name, REPORT_EMAIL !== null),
    action: {
      title: 'Report',
      destructive: true,
      onPress: () => {
        reportPerson(address, name, alreadyBlocked).catch(warn);
      },
    },
  };
}
