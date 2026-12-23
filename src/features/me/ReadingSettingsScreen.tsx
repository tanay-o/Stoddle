// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Settings → Reading: your yearly goal, bringing your library in or taking it out, its covers
 * (2026-12-05), and removing the Stoddle picks you haven't touched (2026-12-03).
 */
import React, { useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { useLibrary } from '../../stores/library';
import { Group, Row } from '../../ui/Group';
import { useConfirm } from '../../ui/useConfirm';
import { GoalPrompt } from '../GoalPrompt';
import { usePicks } from '../usePicks';
import type { MeParams } from './MeNavigator';
import { SettingsPage } from './SettingsPage';

export function ReadingSettingsScreen({
  navigation,
}: NativeStackScreenProps<MeParams, 'ReadingSettings'>) {
  const goal = useLibrary(state => state.goal);
  const [editing, setEditing] = useState(false);
  // Every book counts, Stoddle picks too: a binding is never done (2026-12-15).
  const own = useLibrary(state => state.books.length);
  const covered = useLibrary(
    state => state.books.filter(b => state.covers[b.id]).length,
  );
  const { ask, sheet } = useConfirm();
  const picks = usePicks(ask);
  return (
    <SettingsPage>
      <Group footer="How many books you'd like to finish this year. It's just for you, on this phone.">
        <Row
          title="Yearly goal"
          value={
            goal === null ? 'None' : `${goal} ${goal === 1 ? 'book' : 'books'}`
          }
          onPress={() => setEditing(true)}
        />
      </Group>
      <Group header="Your books">
        <Row
          title="Import your books"
          subtitle="Goodreads, StoryGraph or a Stoddle export"
          chevron
          onPress={() => navigation.navigate('Import')}
        />
        <Row
          title="Export your data"
          subtitle="Stoddle, Goodreads or StoryGraph"
          chevron
          onPress={() => navigation.navigate('Export')}
        />
        <Row
          title="Covers"
          value={own > 0 ? `${covered} of ${own}` : null}
          chevron
          onPress={() => navigation.navigate('Covers')}
        />
      </Group>
      {picks.left > 0 && (
        <Group footer="The books Stoddle put on your shelf to start with. Any you've read, rated or changed stay.">
          <Row
            title="Remove Stoddle picks"
            tone="danger"
            onPress={picks.remove}
          />
        </Group>
      )}
      <GoalPrompt visible={editing} onClose={() => setEditing(false)} />
      {sheet}
    </SettingsPage>
  );
}
