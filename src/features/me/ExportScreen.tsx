// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Export your data (0.16.0), from Settings: pick a format (a Stoddle export, which this
 * app restores, or a CSV file for Goodreads or StoryGraph), pick the profiles a Stoddle
 * export holds, see what goes in, then Export opens the system's Save dialog. Nothing is sent.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Text } from 'react-native';

import type { ExportFormat } from '../../domain/exportData';
import { exportData } from '../../stores/exportData';
import { countedBooks } from '../../domain/library';
import { useLibrary } from '../../stores/library';
import { useLists } from '../../stores/lists';
import { useProfiles } from '../../stores/profiles';
import { useWords } from '../../stores/words';
import { PageScroll } from '../../ui/PageScroll';
import { Button } from '../../ui/Button';
import { SwitchRow } from '../../ui/FormRows';
import { Group, Row } from '../../ui/Group';
import { haptics } from '../../ui/haptics';
import { CheckIcon } from '../../ui/icons';
import { makeStyles, spacing, useColors } from '../../ui/theme';
import { useDialInset } from '../../ui/dialInset';

export const FORMATS: {
  value: ExportFormat;
  title: string;
  subtitle: string;
}[] = [
  {
    value: 'stoddle',
    title: 'Stoddle',
    subtitle: 'All of your reading, ready to bring back on another phone.',
  },
  {
    value: 'goodreads',
    title: 'Goodreads',
    subtitle:
      'Books, shelves, dates, ratings and reviews. Import it at goodreads.com.',
  },
  {
    value: 'storygraph',
    title: 'StoryGraph',
    subtitle:
      'Books, statuses, every read, ratings, reviews and lists as tags.',
  },
];

const plural = (count: number, one: string, many: string) =>
  `${count} ${count === 1 ? one : many}`;

export function ExportScreen() {
  const styles = useStyles();
  const colors = useColors();
  const dialPad = useDialInset();
  const [format, setFormat] = useState<ExportFormat>('stoddle');
  const profiles = useProfiles(state => state.profiles);
  const activeId = useProfiles(state => state.activeId);
  const [picked, setPicked] = useState<string[]>(activeId ? [activeId] : []);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);

  // The file holds the reader's own books: untouched Stoddle picks stay out (2026-12-03).
  const allBooks = useLibrary(state => state.books);
  const books = useMemo(() => countedBooks(allBooks), [allBooks]);
  const reads = useLibrary(state => state.reads);
  const sessions = useLibrary(state => state.sessions);
  const lists = useLists(state => state.lists);
  const words = useWords(state => state.words);
  const wordsLoaded = useWords(state => state.loaded);

  useEffect(() => {
    if (!wordsLoaded)
      useWords
        .getState()
        .load()
        .catch(() => {});
    if (!useLists.getState().loaded)
      useLists
        .getState()
        .refresh()
        .catch(() => {});
  }, [wordsLoaded]);

  const finished = useMemo(
    () =>
      reads.length +
      books.filter(b => b.status === 'finished' || b.status === 'dnf').length,
    [books, reads],
  );

  async function run() {
    setBusy(true);
    setSaved(false);
    try {
      const ids = format === 'stoddle' ? picked : [];
      const result = await exportData(format, ids);
      if (result === 'saved') {
        haptics.saved();
        setSaved(true);
      }
    } catch (error) {
      console.warn('[export]', error);
      Alert.alert(
        "Your file wasn't saved",
        'Nothing on your shelf changed. Try again.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Try again', isPreferred: true, onPress: () => run() },
        ],
      );
    } finally {
      setBusy(false);
    }
  }

  const toggle = (id: string, on: boolean) =>
    setPicked(now => (on ? [...now, id] : now.filter(p => p !== id)));

  const contents = [
    plural(books.length, 'book', 'books'),
    plural(finished, 'read', 'reads'),
  ];
  if (format !== 'goodreads' || lists.length > 0)
    contents.push(plural(lists.length, 'list', 'lists'));
  if (format === 'stoddle') {
    contents.push(plural(sessions.length, 'session', 'sessions'));
    contents.push(plural(words.length, 'word', 'words'));
  }

  return (
    <PageScroll
      style={styles.scroll}
      contentContainerStyle={[styles.content, { paddingBottom: dialPad }]}
    >
      <Group
        header="Format"
        footer="The file is saved where you choose. Nothing is sent over the internet."
      >
        {FORMATS.map(option => (
          <Row
            key={option.value}
            title={option.title}
            subtitle={option.subtitle}
            accessibilityLabel={`${option.title}. ${option.subtitle}${
              option.value === format ? ', selected' : ''
            }`}
            right={
              option.value === format ? (
                <CheckIcon color={colors.buckram} size={20} />
              ) : null
            }
            onPress={() => {
              setFormat(option.value);
              setSaved(false);
            }}
          />
        ))}
      </Group>

      {format === 'stoddle' && profiles.length > 0 && (
        <Group
          header="Profiles"
          footer="Your books, lists, words and Bloom are shared by all your profiles, so they always come along."
        >
          {profiles.map(p => (
            <SwitchRow
              key={p.id}
              title={p.label === p.name ? p.name : `${p.label} · ${p.name}`}
              value={picked.includes(p.id)}
              onChange={on => toggle(p.id, on)}
              trackOn={colors.buckram}
            />
          ))}
        </Group>
      )}

      <Group
        header="What's in it"
        footer={
          format === 'stoddle'
            ? 'Circles, chats, messages and friends stay on this phone.'
            : format === 'goodreads'
            ? 'Goodreads keeps whole stars and one read date, so half stars round up and only the latest read is dated.'
            : 'Sessions, notes, quotes and words stay out: StoryGraph has no place for them.'
        }
      >
        <Row title={contents.join(' · ')} />
      </Group>

      {saved && <Text style={styles.saved}>Saved.</Text>}
      <Button
        title="Export"
        busy={busy}
        disabled={books.length === 0 && format !== 'stoddle'}
        onPress={run}
      />
    </PageScroll>
  );
}

const useStyles = makeStyles((colors, type) => ({
  scroll: { flex: 1, backgroundColor: colors.paper },
  content: { padding: spacing.md, gap: spacing.lg, paddingBottom: spacing.xl },
  saved: {
    ...type.subhead,
    color: colors.faded,
    paddingHorizontal: spacing.md,
  },
}));
