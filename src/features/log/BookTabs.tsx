// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The foot of the book view: Words, Quotes, Notes and Cover, one at a time. Quotes and notes are
 * the ones saved with your sessions; a tap opens that session to change it.
 */
import React, { useState } from 'react';
import type { ReactNode } from 'react';
import { Keyboard, View } from 'react-native';

import type { SavedLine } from '../../domain/sessionNotes';
import { Group, Row } from '../../ui/Group';
import { SegmentedControl } from '../../ui/SegmentedControl';
import { makeStyles, spacing } from '../../ui/theme';
import { SavedLines } from './SavedLines';
import { useWalkthroughTarget } from '../walkthrough/targets';

type BookTab = 'words' | 'quotes' | 'notes' | 'cover';

const TABS: { value: BookTab; label: string }[] = [
  { value: 'words', label: 'Words' },
  { value: 'quotes', label: 'Quotes' },
  { value: 'notes', label: 'Notes' },
  { value: 'cover', label: 'Cover' },
];

export function BookTabs({
  words,
  quotes,
  notes,
  cover,
  noCover,
  onOpenSession,
}: {
  words: ReactNode;
  quotes: SavedLine[];
  notes: SavedLine[];
  /** About the cover in the middle, or null when there is nothing to tell. */
  cover: ReactNode | null;
  /** Why there is nothing to tell. */
  noCover: string;
  onOpenSession: (sessionId: string) => void;
}) {
  const styles = useStyles();
  const [tab, setTab] = useState<BookTab>('words');
  const tabsTarget = useWalkthroughTarget('book.tabs');
  return (
    <View style={styles.tabs}>
      <View
        ref={tabsTarget.ref}
        onLayout={tabsTarget.onLayout}
        collapsable={false}
      >
        <SegmentedControl
          options={TABS}
          value={tab}
          onChange={next => {
            // A field on the tab being left keeps its text but must not keep the keyboard.
            Keyboard.dismiss();
            setTab(next);
          }}
        />
      </View>
      {/* Words stays mounted while hidden, so a half-typed word and its Undo survive a tab switch. */}
      <View style={tab === 'words' ? null : styles.offTab}>{words}</View>
      {tab === 'quotes' ? (
        <SavedLines
          key="quotes"
          lines={quotes}
          noun="quotes"
          empty="Quotes you save while logging appear here."
          onOpen={onOpenSession}
        />
      ) : null}
      {tab === 'notes' ? (
        <SavedLines
          key="notes"
          lines={notes}
          noun="notes"
          empty="Notes you save while logging appear here."
          onOpen={onOpenSession}
        />
      ) : null}
      {tab === 'cover'
        ? cover ?? (
            <Group>
              <Row title={noCover} />
            </Group>
          )
        : null}
    </View>
  );
}

const useStyles = makeStyles(() => ({
  tabs: { gap: spacing.md },
  offTab: { display: 'none' },
}));
