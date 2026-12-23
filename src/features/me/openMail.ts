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
      'No mail app',
      `You can write to ${FEEDBACK_EMAIL} from anywhere.`,
      [
        {
          text: 'Copy address',
          onPress: () => Clipboard.setString(FEEDBACK_EMAIL),
        },
        { text: 'OK', style: 'cancel' },
      ],
    );
    return false;
  }
}
