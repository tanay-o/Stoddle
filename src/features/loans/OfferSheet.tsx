// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A friend's offer to lend a book (1.2, user-approved pictures 2026-12-27): when it goes back, and
 * how much comes with it, before the reader says yes. Closing it any other way answers nothing.
 */
import React from 'react';
import { View } from 'react-native';

import { bindingForTitle } from '../../domain/bindings';
import { sizeLabel, timeLabel } from '../../domain/loanTransfer';
import type { Loan } from '../../domain/loans';
import { ActionSheet } from '../../ui/ActionSheet';
import { Button } from '../../ui/Button';
import { Row } from '../../ui/Group';
import { haptics } from '../../ui/haptics';
import { BluetoothIcon, EventsIcon } from '../../ui/icons';
import { makeStyles, sizes, spacing, useColors } from '../../ui/theme';
import { imageTop } from '../menuTop';
import { answerLoan } from './answerLoan';
import { dayAndMonth } from './transferWords';

const warn = (error: unknown) => console.warn('[loans]', error);

/** What comes with an offered book, or null from a phone that doesn't say. */
export const comesWith = (loan: Loan): string | null =>
  loan.coming
    ? `${sizeLabel(loan.coming.bytes)} comes with it, ${timeLabel(
        loan.coming.bytes,
      )} over Bluetooth.`
    : null;

export function OfferSheet({
  loan,
  onClose,
}: {
  loan: Loan | null;
  onClose: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  if (!loan) return null;
  const name = loan.peer.name || 'Your friend';
  const icon = { color: colors.buckram, size: sizes.menuIcon };
  return (
    <ActionSheet
      visible
      title={loan.edition.title}
      top={imageTop(
        null,
        `${name} would like to lend you this`,
        bindingForTitle(loan.edition.title),
      )}
      actions={[]}
      cancelTitle="No thanks"
      onCancel={() => {
        answerLoan(loan, false).catch(warn);
      }}
      onClose={onClose}
    >
      <Row
        title={
          loan.returnBy === null
            ? 'No date to give it back by'
            : `Back by ${dayAndMonth(loan.returnBy)}`
        }
        left={<EventsIcon {...icon} />}
      />
      {loan.coming ? (
        <Row
          title={`${sizeLabel(loan.coming.bytes)} comes with it`}
          subtitle={`${timeLabel(
            loan.coming.bytes,
          )[0]!.toUpperCase()}${timeLabel(loan.coming.bytes).slice(
            1,
          )}. Stay near ${loan.peer.name || 'them'}.`}
          left={<BluetoothIcon {...icon} />}
        />
      ) : null}
      <View style={styles.yes}>
        <Button
          title="Accept"
          onPress={() => {
            haptics.choose();
            onClose();
            answerLoan(loan, true).catch(warn);
          }}
        />
      </View>
    </ActionSheet>
  );
}

const useStyles = makeStyles(() => ({
  yes: { padding: spacing.md },
}));
