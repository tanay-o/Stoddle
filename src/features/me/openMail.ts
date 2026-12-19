// SPDX-License-Identifier: AGPL-3.0-or-later
import { Alert, Linking } from 'react-native';
import Clipboard from '@react-native-clipboard/clipboard';

import { FEEDBACK_EMAIL } from '../../config';

/**
 * Opens a draft to Stoddle in the reader's mail app; the app sends nothing. Without a mail app it
 * shows the address to write to. Says whether a draft opened.
 */
export async function openMail(draft: string): Promise<boolean> {
  try {
    await Linking.openURL(draft);
    return true;
  } catch {
    Alert.alert(
      'No Mail App Found',
      `Write to ${FEEDBACK_EMAIL} from any device.`,
      [
        {
          text: 'Copy Address',
          onPress: () => Clipboard.setString(FEEDBACK_EMAIL),
        },
        { text: 'OK', style: 'cancel' },
      ],
    );
    return false;
  }
}
