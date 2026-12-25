// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Opens the page scanner for a book you own or are borrowing. For any other it asks first whether
 * you have the book, and marks it as owned only if you say so. Render `sheet` where it is used.
 */
import React from 'react';
import { Alert, Keyboard } from 'react-native';

import { canScanPages } from '../../domain/pageText';
import { useLibrary } from '../../stores/library';
import { useLoans } from '../../stores/loans';
import { usePageScan } from '../../stores/pageScan';
import type { PageScanRequest } from '../../stores/pageScan';
import { Row } from '../../ui/Group';
import { haptics } from '../../ui/haptics';
import { CameraIcon } from '../../ui/icons';
import { sizes, useColors } from '../../ui/theme';
import { useConfirm } from '../../ui/useConfirm';

export function usePageScanner(): {
  scan: (request: PageScanRequest) => void;
  sheet: React.ReactNode;
} {
  const { ask, sheet } = useConfirm();
  function scan(request: PageScanRequest) {
    const book = useLibrary.getState().books.find(b => b.id === request.bookId);
    if (!book) return;
    Keyboard.dismiss();
    const open = () => {
      haptics.choose();
      usePageScan.getState().show(request);
    };
    if (canScanPages(book, useLoans.getState().byBook(book.id))) {
      open();
      return;
    }
    if (book.stoddle) {
      Alert.alert(
        'This is a Stoddle pick',
        'You can scan pages of a book you own or have borrowed. If you have your own copy, scan its barcode to put it on your shelf beside the pick.',
      );
      return;
    }
    ask({
      title: 'Do you have this book?',
      message: 'You can scan pages of a book you own or have borrowed.',
      action: {
        title: 'Mark as owned',
        onPress: () => {
          useLibrary
            .getState()
            .setOwned(book.id, true)
            .then(open)
            .catch(error => console.warn('[pageScan]', error));
        },
      },
      afterClose: true,
    });
  }
  return { scan, sheet };
}

/** "Scan a page", at the top of a book's Words and Quotes. */
export function ScanPageRow({ onPress }: { onPress: () => void }) {
  const colors = useColors();
  return (
    <Row
      title="Scan a page"
      tone="accent"
      right={<CameraIcon color={colors.buckram} size={sizes.rowIcon} />}
      onPress={onPress}
    />
  );
}
