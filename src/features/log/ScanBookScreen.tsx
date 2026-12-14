// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Scanning a book's barcode. The ISBN fills the add-book form. When the phone is online, the app
 * sends the ISBN to Open Library, then fetches the cover too, as Settings says: after asking (the
 * default, where Always Allow stops the asking), always, or never. Offline, with lookups off, or
 * if you say no, you fill the book in yourself.
 */
import React, { useRef, useState } from 'react';
import { Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { bookLookup } from '../../data/bookLookup';
import { isbnFromBarcode } from '../../domain/isbn';
import { Button } from '../../ui/Button';
import {
  allowTitle,
  LOOKUPS_OFF,
  lookupFailureText,
  offlineText,
  useLookupConsent,
} from '../lookupConsent';
import { makeStyles, spacing } from '../../ui/theme';
import { QrScanner, ScanMessage } from '../scan/QrScanner';
import { printedIsbn } from './AddBookScreen';
import type { BookDraft, LogParams } from './LogNavigator';

type Props = NativeStackScreenProps<LogParams, 'ScanBook'>;

type Step =
  | { kind: 'scanning' }
  | { kind: 'error'; text: string }
  | { kind: 'checking'; isbn: string }
  | { kind: 'ask'; isbn: string }
  | { kind: 'looking'; isbn: string };

export const LOOKUP_CONSENT = {
  title: allowTitle('look up this book online'),
  message:
    'Its ISBN, then its Open Library ID, are sent to Open Library to get its cover, details and editions. Nothing else is sent.',
};

export function ScanBookScreen({ navigation }: Props) {
  return <ScanBook onDraft={draft => navigation.replace('AddBook', draft)} />;
}

/** The scanner and its lookup, handing on a draft: to the add form, or to lending. */
export function ScanBook({ onDraft }: { onDraft: (draft: BookDraft) => void }) {
  const styles = useStyles();
  const [step, setStep] = useState<Step>({ kind: 'scanning' });
  const holding = useRef(false);
  const consent = useLookupConsent();

  const fill = onDraft;

  async function handle(text: string | undefined) {
    if (holding.current || !text) return;
    const isbn = isbnFromBarcode(text);
    if (!isbn) {
      setStep({ kind: 'error', text: "That barcode isn't a book's ISBN." });
      return;
    }
    holding.current = true;
    if (consent.choice === 'never') {
      fill({ isbn, note: LOOKUPS_OFF });
      return;
    }
    setStep({ kind: 'checking', isbn });
    const online = await bookLookup()
      .online()
      .catch(() => false);
    if (online && consent.choice === 'always') await lookUp(isbn);
    else if (online) setStep({ kind: 'ask', isbn });
    else
      fill({
        isbn,
        note: offlineText('fill'),
      });
  }

  async function lookUp(isbn: string) {
    setStep({ kind: 'looking', isbn });
    try {
      const found = await bookLookup().find(isbn);
      if (!found) {
        fill({
          isbn,
          note: "Open Library doesn't know this ISBN. Fill in the details yourself.",
        });
        return;
      }
      fill({
        isbn,
        title: found.title,
        ...(found.author ? { author: found.author } : {}),
        ...(found.totalPages ? { totalPages: found.totalPages } : {}),
        ...(found.cover ? { cover: found.cover } : {}),
        ...(found.coverId ? { coverId: found.coverId } : {}),
        lookedUp: true,
        note: 'Filled in from Open Library. Check the details before you add it.',
      });
    } catch (error) {
      fill({ isbn, note: lookupFailureText(error, 'fill') });
    }
  }

  function panel() {
    switch (step.kind) {
      case 'ask':
        return (
          <>
            <Text style={styles.question}>ISBN {printedIsbn(step.isbn)}</Text>
            <Text style={styles.question}>{LOOKUP_CONSENT.title}</Text>
            <Text style={styles.line}>{LOOKUP_CONSENT.message}</Text>
            <View style={styles.actions}>
              <Button title="Allow Once" onPress={() => lookUp(step.isbn)} />
              <Button
                title="Always Allow"
                variant="plain"
                onPress={() => {
                  consent.allowAlways();
                  lookUp(step.isbn);
                }}
              />
              <Button
                title="Don't Allow"
                variant="plain"
                onPress={() =>
                  fill({
                    isbn: step.isbn,
                    note: 'Fill in the details yourself.',
                  })
                }
              />
            </View>
          </>
        );
      case 'checking':
        return <ScanMessage text={`ISBN ${printedIsbn(step.isbn)}`} />;
      case 'looking':
        return <ScanMessage text="Asking Open Library…" />;
      case 'error':
        return <ScanMessage tone="danger" text={step.text} />;
      default:
        return (
          <ScanMessage text="Point the camera at the barcode on the back of the book." />
        );
    }
  }

  return (
    <QrScanner
      codes="isbn"
      card
      found={step.kind !== 'scanning' && step.kind !== 'error'}
      onCode={handle}
      onError={text => setStep({ kind: 'error', text })}
      active={step.kind === 'scanning' || step.kind === 'error'}
      busy={step.kind === 'checking' || step.kind === 'looking'}
      permissionText="Stoddle uses the camera to read a book's barcode. Nothing from the camera leaves your phone."
    >
      {panel()}
    </QrScanner>
  );
}

const useStyles = makeStyles((colors, type) => ({
  question: { ...type.headline, color: colors.ink, textAlign: 'center' },
  line: { ...type.subhead, color: colors.faded, textAlign: 'center' },
  actions: {
    gap: spacing.sm,
  },
}));
