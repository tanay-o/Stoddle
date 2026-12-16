// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Importing a library: links to Goodreads' and StoryGraph's export pages, the file picker, a
 * preview of what would be added (by pile, what the files held, and what is already here), then
 * the import. Any file works since 2026-12-15 (user's decision), one or several: a CSV with any
 * columns, an Excel sheet, JSON, XML or a plain list; Stoddle finds each book's title and ISBN.
 * Afterwards, Get covers and page counts looks the imported books up by ISBN, as Settings
 * allows, and fills in the title of a book a file gave only the ISBN for. The same picker
 * restores a Stoddle export (0.16.0): a preview of what it adds, then Restore, which never
 * overwrites. The files are read on this phone.
 */
import React, { useState } from 'react';
import { Linking, Text, View } from 'react-native';

import { bookLookup, watchLookupWait } from '../../data/bookLookup';
import { pickImportFiles } from '../../data/pickCsv';
import { looksLikeAppExport } from '../../domain/exportData';
import type { RestorePlan } from '../../domain/exportData';
import { readImportFiles } from '../../domain/importAny';
import type { Found } from '../../domain/importAny';
import {
  isPlaceholderTitle,
  pileCounts,
  planImport,
} from '../../domain/importCsv';
import type {
  BookFill,
  FillField,
  ImportSource,
  ImportedBook,
} from '../../domain/importCsv';
import { BOOK_STATUSES } from '../../domain/library';
import { planRestoreFrom, restore } from '../../stores/exportData';
import { RESTORE_ERRORS, RestorePreview } from './RestorePreview';
import { importContext, useLibrary } from '../../stores/library';
import { deviceTimeZone } from '../../stores/stats';
import { PageScroll } from '../../ui/PageScroll';
import { Button } from '../../ui/Button';
import { Group, Row } from '../../ui/Group';
import { haptics } from '../../ui/haptics';
import { makeStyles, spacing } from '../../ui/theme';
import {
  confirmLookup,
  detailsConsent,
  explainLookupsOff,
  lookupFailureText,
  offlineText,
  useLookupConsent,
} from '../lookupConsent';
import { PILE_TITLES } from './piles';
import { useDialInset } from '../../ui/dialInset';

/** Where each site lets you download your library as a CSV file. */
export const EXPORT_PAGES: Record<ImportSource, { name: string; url: string }> =
  {
    goodreads: {
      name: 'Goodreads',
      url: 'https://www.goodreads.com/review/import',
    },
    storygraph: {
      name: 'StoryGraph',
      url: 'https://app.thestorygraph.com/user-export',
    },
  };

/**
 * What each site's file is, how to get it, and what Stoddle takes from it (2026-12-16, user's
 * request). Keep in step with `mapGoodreads` and `mapStoryGraph` in `src/domain/importCsv.ts`.
 */
export const IMPORT_GUIDE: Record<ImportSource | 'other', string> = {
  goodreads: [
    '1. Tap Goodreads export page above, and sign in if it asks.',
    '2. Tap Export Library at the top of the page.',
    '3. Wait a minute, then refresh the page. Tap the "Your export from…" link to download the CSV file.',
    '4. Come back to Stoddle and tap Choose files.',
    '5. Pick the file from Downloads in the Files app.',
    '6. Check how many books go to each pile, then tap Import.',
    '7. If Stoddle offers Get covers and page counts, tap it.',
    '',
    "What comes across: each book's title, author, ISBN and page count, your rating and review, when you added it and when you last finished it. Read goes to Finished, Currently Reading to Reading now, Want to Read to Want to read, and a shelf named DNF to Didn't finish.",
    '',
    'What stays on Goodreads: your other shelves, earlier reads and private notes. The data download in Goodreads account settings has no authors or ISBNs, so use the export page instead.',
  ].join('\n'),
  storygraph: [
    '1. Tap StoryGraph export page above, and sign in if it asks.',
    '2. Tap Generate export.',
    '3. Wait a few minutes, then refresh the page and tap the link to download the CSV file.',
    '4. Come back to Stoddle and tap Choose files.',
    '5. Pick the file from Downloads in the Files app.',
    '6. Check how many books go to each pile, then tap Import.',
    '7. If Stoddle offers Get covers and page counts, tap it.',
    '',
    "What comes across: each book's title, authors and ISBN, your star rating (to the nearest half star) and review, when you added it, and every read with its start and finish dates. Read goes to Finished, Currently Reading to Reading now, To Read to Want to read, and Did Not Finish to Didn't finish.",
    '',
    "What stays on StoryGraph: moods, tags, formats and owned copies. StoryGraph's file has no page counts, so step 7 looks them up on Open Library for books with an ISBN.",
  ].join('\n'),
  other: [
    'Any other file:',
    '1. Save it to your phone: a spreadsheet, a JSON file, or a list of titles or ISBNs, one per line.',
    '2. Tap Choose files and pick it. You can pick several files at once.',
    '3. Check how many books go to each pile, then tap Import.',
    "Stoddle takes each book's title, author, ISBN, pile, dates, rating, review and pages when the file has them.",
    '',
    'From another phone:',
    '1. On the other phone, open Settings → Reading → Export your data and save a Stoddle file.',
    '2. Send it to this phone, with AirDrop or the Files app.',
    '3. Tap Choose files, pick it, then tap Restore.',
    '',
    'Files are read on this phone. Nothing is sent.',
  ].join('\n'),
};

type Step =
  | { kind: 'start'; error: string | null }
  | {
      kind: 'preview';
      /** Goodreads or StoryGraph, else `files` with how many were picked. */
      source: ImportSource | 'files';
      files: number;
      found: Found;
      /** Every book in the files: the store plans them again when the import runs. */
      books: ImportedBook[];
      add: ImportedBook[];
      already: number;
      /** Books already here that gain what they lack (2026-12-16). */
      fills: BookFill[];
    }
  /** `text` is the file, to plan again when another profile is chosen as main. */
  | { kind: 'restore'; plan: RestorePlan; text: string }
  | {
      kind: 'done';
      added: number;
      already: number;
      /** Of `already`, the books that got what they were missing. */
      filled?: number;
      restored?: boolean;
    };

const plural = (count: number, one: string, many: string) =>
  `${count} ${count === 1 ? one : many}`;

/** `a`, `a and b`, `a, b and c`. */
const listOf = (items: string[], last: string) =>
  items.length <= 1
    ? items.join('')
    : `${items.slice(0, -1).join(', ')} ${last} ${items[items.length - 1]}`;

const FILL_WORDS: Record<FillField, string> = {
  title: 'title',
  author: 'author',
  isbn: 'ISBN',
  pages: 'page count',
  rating: 'rating',
  review: 'review',
  dates: 'reading dates',
};
const FILL_ORDER: FillField[] = [
  'title',
  'author',
  'isbn',
  'pages',
  'rating',
  'review',
  'dates',
];

/**
 * What the books already here are, and what the file fills in for them (2026-12-16): "2 books are
 * already in your library. 1 gets what it's missing: author and ISBN. Nothing you have is changed."
 */
export function alreadyLine(already: number, fills: BookFill[]): string {
  if (already === 0) return '';
  if (fills.length === 0)
    return already === 1
      ? '1 book is already in your library and stays as it is.'
      : `${already} books are already in your library and stay as they are.`;
  const gained = new Set(fills.flatMap(fill => fill.fields));
  const words = FILL_ORDER.filter(field => gained.has(field)).map(
    field => FILL_WORDS[field],
  );
  const who =
    fills.length === already
      ? already === 1
        ? 'It gets'
        : 'They get'
      : `${fills.length} ${fills.length === 1 ? 'gets' : 'get'}`;
  const missing =
    fills.length === 1 ? "what it's missing" : "what they're missing";
  return `${plural(
    already,
    'book is',
    'books are',
  )} already in your library. ${who} ${missing}: ${listOf(
    words,
    'and',
  )}. Nothing you have is changed.`;
}

/** What the files held, for the preview: "Found titles and ISBNs. No authors or dates." */
export function foundLine(found: Found, books: number): string {
  const kinds: [string, boolean][] = [
    ['titles', books > found.isbnOnly],
    ['authors', found.authors],
    ['ISBNs', found.isbns],
    ['dates', found.dates],
    ['ratings', found.ratings],
  ];
  const had = kinds.filter(([, yes]) => yes).map(([name]) => name);
  const not = kinds.filter(([, yes]) => !yes).map(([name]) => name);
  const line = [
    had.length > 0 ? `Found ${listOf(had, 'and')}.` : '',
    not.length > 0 ? `No ${listOf(not, 'or')}.` : '',
    found.isbnOnly > 0
      ? `${plural(
          found.isbnOnly,
          'book has',
          'books have',
        )} only an ISBN: after the import, Stoddle can look up ${
          found.isbnOnly === 1 ? 'its title' : 'their titles'
        } on Open Library.`
      : '',
  ];
  return line.filter(Boolean).join(' ');
}

const UNREADABLE =
  "Stoddle can't read this kind of file. Save it as a CSV or text file, then choose it here.";

export function ImportScreen() {
  const styles = useStyles();
  // The dial floats over the screen: the content ends above it.
  const dialPad = useDialInset();
  const consent = useLookupConsent();
  const [step, setStep] = useState<Step>({ kind: 'start', error: null });
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const missing = useLibrary(state =>
    step.kind === 'done' ? state.missingDetails().length : 0,
  );
  const untitled = useLibrary(state =>
    step.kind === 'done'
      ? state.missingDetails().filter(book => isPlaceholderTitle(book.title))
          .length
      : 0,
  );

  async function choose() {
    setBusy(true);
    try {
      const files = await pickImportFiles();
      if (files === null) return;
      const app = files.find(
        file => 'text' in file && looksLikeAppExport(file.text),
      );
      if (app && 'text' in app) {
        if (files.length > 1) {
          setStep({
            kind: 'start',
            error: 'Choose a Stoddle export on its own.',
          });
          return;
        }
        const text = app.text;
        const planned = await planRestoreFrom(text);
        setStep(
          planned.ok
            ? { kind: 'restore', plan: planned.plan, text }
            : { kind: 'start', error: RESTORE_ERRORS[planned.error] },
        );
        return;
      }
      const read = readImportFiles(files, deviceTimeZone(), Date.now());
      const picked = new Set(files.map(file => file.name)).size;
      if (!read.ok) {
        setStep({
          kind: 'start',
          error:
            read.error === 'UNREADABLE'
              ? UNREADABLE
              : picked > 1
              ? 'No books found in those files.'
              : 'No books found in that file.',
        });
        return;
      }
      const library = useLibrary.getState();
      const plan = planImport(
        library.books,
        read.books,
        importContext(library),
      );
      setStep({
        kind: 'preview',
        source: read.source,
        files: picked,
        found: read.found,
        books: read.books,
        ...plan,
      });
    } catch {
      setStep({ kind: 'start', error: 'Unable to read that file.' });
    } finally {
      setBusy(false);
    }
  }

  async function runImport(books: ImportedBook[]) {
    setBusy(true);
    try {
      const result = await useLibrary.getState().importBooks(books);
      setStep({ kind: 'done', ...result });
    } catch {
      setStep({
        kind: 'start',
        error: 'Unable to import. Nothing was added. Try again.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function chooseMain(text: string, mainId: string) {
    setBusy(true);
    try {
      const planned = await planRestoreFrom(text, mainId);
      if (planned.ok) setStep({ kind: 'restore', plan: planned.plan, text });
    } catch {
      setStep({ kind: 'start', error: 'Unable to read that file.' });
    } finally {
      setBusy(false);
    }
  }

  async function runRestore(plan: RestorePlan) {
    setBusy(true);
    try {
      await restore(plan);
      haptics.saved();
      setStep({
        kind: 'done',
        added: plan.counts.newBooks,
        already: plan.counts.alreadyHere,
        restored: true,
      });
    } catch {
      setStep({
        kind: 'start',
        error: 'Unable to restore. Nothing was added. Try again.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function fillDetails() {
    const online = await bookLookup()
      .online()
      .catch(() => false);
    if (!online) {
      setProgress(offlineText('later'));
      return;
    }
    if (consent.choice === 'never') {
      explainLookupsOff();
      return;
    }
    if (!(await confirmLookup(consent, detailsConsent(missing)))) return;
    setBusy(true);
    // While Open Library asks for a pause, say so: the count would look stuck.
    const stopWatching = watchLookupWait(waiting => {
      if (waiting) setProgress('Waiting for Open Library…');
    });
    try {
      const { filled, failed, left, stoppedBy, stoppedBusy } = await useLibrary
        .getState()
        .fillDetails((done, total) => setProgress(`${done} of ${total}`));
      const done = `Filled in ${plural(filled, 'book', 'books')}`;
      setProgress(
        stoppedBy
          ? `${done}, ${left} left. ${lookupFailureText(
              { kind: stoppedBy, busy: stoppedBusy },
              'later',
            )}`
          : failed > 0
          ? `${done}. ${plural(
              failed,
              'lookup',
              'lookups',
            )} couldn't reach Open Library. Try again later.`
          : `${done}.`,
      );
    } finally {
      stopWatching();
      setBusy(false);
    }
  }

  return (
    <PageScroll
      style={styles.scroll}
      contentContainerStyle={[styles.content, { paddingBottom: dialPad }]}
    >
      {step.kind === 'start' && (
        <>
          {(Object.keys(EXPORT_PAGES) as ImportSource[]).map(source => (
            <Group
              key={source}
              header={EXPORT_PAGES[source].name}
              footer={IMPORT_GUIDE[source]}
            >
              <Row
                title={`${EXPORT_PAGES[source].name} export page`}
                tone="accent"
                chevron
                onPress={() => {
                  Linking.openURL(EXPORT_PAGES[source].url).catch(() => {});
                }}
              />
            </Group>
          ))}
          <Group header="Other files" footer={IMPORT_GUIDE.other} />
          {step.error && <Text style={styles.error}>{step.error}</Text>}
          <Button title="Choose files" busy={busy} onPress={choose} />
        </>
      )}

      {step.kind === 'preview' && (
        <>
          <Group
            header={
              step.source !== 'files'
                ? `From ${EXPORT_PAGES[step.source].name}`
                : step.files > 1
                ? 'From your files'
                : 'From your file'
            }
            footer={
              [
                step.source === 'files'
                  ? foundLine(step.found, step.add.length + step.already)
                  : '',
                alreadyLine(step.already, step.fills),
              ]
                .filter(Boolean)
                .join(' ') || null
            }
          >
            {BOOK_STATUSES.map(status => (
              <Row
                key={status}
                title={PILE_TITLES[status]}
                value={String(pileCounts(step.add)[status])}
              />
            ))}
          </Group>
          {step.add.length > 0 || step.fills.length > 0 ? (
            <Button
              title={
                step.add.length > 0
                  ? `Import ${plural(step.add.length, 'book', 'books')}`
                  : `Fill in ${plural(step.fills.length, 'book', 'books')}`
              }
              busy={busy}
              onPress={() => runImport(step.books)}
            />
          ) : (
            <Text style={styles.note}>
              {step.files > 1
                ? 'Every book in these files is already in your library.'
                : 'Every book in this file is already in your library.'}
            </Text>
          )}
        </>
      )}

      {step.kind === 'restore' && (
        <RestorePreview
          plan={step.plan}
          busy={busy}
          onMain={id => {
            if (busy || id === step.plan.mainId) return;
            haptics.tick();
            chooseMain(step.text, id);
          }}
          onRestore={() => runRestore(step.plan)}
        />
      )}

      {step.kind === 'done' && (
        <>
          <View style={styles.done}>
            <Text style={styles.title}>
              {step.added === 0 && (step.filled ?? 0) > 0
                ? `Filled in ${plural(step.filled ?? 0, 'book', 'books')}`
                : `Added ${plural(step.added, 'book', 'books')}`}
            </Text>
            {!step.restored && (step.filled ?? 0) > 0 && (
              <Text style={styles.note}>
                {`${plural(
                  step.filled ?? 0,
                  'book already here got what it was',
                  'books already here got what they were',
                )} missing.`}
              </Text>
            )}
            {step.already - (step.restored ? 0 : step.filled ?? 0) > 0 && (
              <Text style={styles.note}>
                {step.restored
                  ? `${plural(
                      step.already,
                      'book was',
                      'books were',
                    )} already here and got what they were missing.`
                  : `${plural(
                      step.already - (step.filled ?? 0),
                      'book was',
                      'books were',
                    )} already in your library.`}
              </Text>
            )}
          </View>
          {missing > 0 && consent.choice !== 'never' && (
            <Group
              footer={
                progress ??
                `${plural(missing, 'book has', 'books have')} an ISBN but no ${
                  untitled > 0 ? 'title, ' : ''
                }cover or page count yet.`
              }
            >
              <Row
                title={
                  untitled > 0
                    ? 'Get titles, covers and page counts'
                    : 'Get covers and page counts'
                }
                tone="accent"
                centered
                onPress={busy ? undefined : fillDetails}
              />
            </Group>
          )}
          {missing === 0 && progress && (
            <Text style={styles.note}>{progress}</Text>
          )}
        </>
      )}
    </PageScroll>
  );
}

/** What restoring a Stoddle export adds, before it is written. */
const useStyles = makeStyles((colors, type) => ({
  scroll: { flex: 1, backgroundColor: colors.paper },
  content: { padding: spacing.md, gap: spacing.lg, paddingBottom: spacing.xl },
  done: { gap: spacing.sm, paddingHorizontal: spacing.md },
  title: { ...type.title2, color: colors.ink },
  note: {
    ...type.subhead,
    color: colors.faded,
    paddingHorizontal: spacing.md,
  },
  error: {
    ...type.subhead,
    color: colors.danger,
    paddingHorizontal: spacing.md,
  },
}));
