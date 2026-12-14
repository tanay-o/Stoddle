// SPDX-License-Identifier: AGPL-3.0-or-later
/** Settings → General → Storage: what the app keeps on this phone. Nothing here deletes. */
import React, { useEffect } from 'react';

import type { StorageSummary } from '../../data/storage';
import { formatBytes } from '../../domain/storageSize';
import { useStorage } from '../../stores/storage';
import { Group, Row } from '../../ui/Group';
import { SettingsPage } from './SettingsPage';

type Count = Exclude<keyof StorageSummary, 'bytes'>;

const READING: [Count, string][] = [
  ['books', 'Books'],
  ['sessions', 'Reading sessions'],
  ['words', 'Words'],
  ['covers', 'Covers'],
];

const PEOPLE: [Count, string][] = [
  ['circles', 'Circles'],
  ['messages', 'Messages'],
  ['people', 'People'],
];

export function StorageScreen() {
  const summary = useStorage(state => state.summary);

  useEffect(() => {
    useStorage
      .getState()
      .refresh()
      .catch(error => console.warn('[storage]', error));
  }, []);

  const rows = (list: [Count, string][]) =>
    list.map(([key, title]) => (
      <Row
        key={key}
        title={title}
        value={summary ? String(summary[key]) : '…'}
      />
    ));

  return (
    <SettingsPage>
      <Group footer="All of it stays on this phone, out of cloud backups. To keep a copy of your reading, use Export your data under Reading.">
        <Row
          title="Used by your data"
          value={summary ? formatBytes(summary.bytes) : '…'}
        />
      </Group>
      <Group header="Reading">{rows(READING)}</Group>
      <Group header="Circles and people">{rows(PEOPLE)}</Group>
    </SettingsPage>
  );
}
