// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Import a library (a list since 1.1, user's design 2026-12-20): where your books are, each with an
 * (i) that opens its steps (`importSources.ts`), Paste a list, and Choose files. Then a preview of
 * what would be added (by pile, what the files held, and what is already here), and the import.
 * Any file works since 2026-12-15 (user's decision), one or several: a CSV with any columns, an
 * Excel sheet, JSON, XML or a plain list; Stoddle finds each book's title and ISBN. Covers, titles
 * and page counts then come by themselves, as Settings allows, with the Importing page
 * (`useImportCovers`). The same picker restores a Stoddle export (0.16.0): a preview of what it
 * adds, then Restore, which never overwrites. The files are read on this phone.
 */
import React, { useState } from 'react';
import { Text, View } from 'react-native';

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
import { InfoIcon } from '../../ui/icons';
import { makeStyles, sizes, spacing, useColors } from '../../ui/theme';
import { useLookupConsent } from '../lookupConsent';
import { ImportSourceSheet } from './ImportSourceSheet';
import { IMPORT_SOURCES } from './importSources';
import type { ImportSourceGuide } from './importSources';
import { useImportCovers } from './useImportCovers';
import { PILE_TITLES } from './piles';
import { useDialInset } from '../../ui/dialInset';

const SITE_NAMES: Record<ImportSource, string> = {
  goodreads: 'Goodreads',
  storygraph: 'StoryGraph',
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
      ? '1 book is already on your shelf and stays as it is.'
      : `${already} books are already on your shelf and stay as they are.`;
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
  )} already on your shelf. ${who} ${missing}: ${listOf(
    words,
    'and',
  )}. Nothing you have changes.`;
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
        )} only an ISBN. After the import, Stoddle can ask Open Library for ${
          found.isbnOnly === 1 ? 'its title' : 'their titles'
        }.`
      : '',
  ];
  return line.filter(Boolean).join(' ');
}

const UNREADABLE =
  "Stoddle can't read this kind of file. Save it as a CSV or a text file, then choose it again.";

export function ImportScreen({ onPaste }: { onPaste: () => void }) {
  const styles = useStyles();
  const colors = useColors();
  // The dial floats over the screen: the content ends above it.
  const dialPad = useDialInset();
  const consent = useLookupConsent();
  const [step, setStep] = useState<Step>({ kind: 'start', error: null });
  const [busy, setBusy] = useState(false);
  /** Why covers and page counts didn't start, if they didn't. */
  const [note, setNote] = useState<string | null>(null);
  const [source, setSource] = useState<ImportSourceGuide | null>(null);
  const startCovers = useImportCovers();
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
            error: 'Choose a Stoddle export by itself, without other files.',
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
              ? 'There are no books in those files.'
              : 'There are no books in that file.',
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
      setStep({ kind: 'start', error: "Stoddle couldn't read that file." });
    } finally {
      setBusy(false);
    }
  }

  async function runImport(books: ImportedBook[]) {
    setBusy(true);
    try {
      const result = await useLibrary.getState().importBooks(books);
      setStep({ kind: 'done', ...result });
      await getCovers();
    } catch {
      setStep({
        kind: 'start',
        error:
          "The import didn't work. Nothing was added, so you can try again.",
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
      setStep({ kind: 'start', error: "Stoddle couldn't read that file." });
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
      await getCovers();
    } catch {
      setStep({
        kind: 'start',
        error:
          "The restore didn't work. Nothing was added, so you can try again.",
      });
    } finally {
      setBusy(false);
    }
  }

  async function getCovers() {
    setBusy(true);
    try {
      setNote(await startCovers({ details: true }));
    } catch (error) {
      // The books are saved by now: never say they weren't.
      console.warn('[import]', error);
    } finally {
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
          <Group
            header="Where are your books?"
            footer="Tap one to see how to get your file, and what comes with it."
          >
            {IMPORT_SOURCES.map(guide => (
              <Row
                key={guide.id}
                title={guide.name}
                subtitle={guide.subtitle}
                right={<InfoIcon color={colors.buckram} size={sizes.rowIcon} />}
                accessibilityLabel={guide.label}
                onPress={() => setSource(guide)}
              />
            ))}
          </Group>
          <Group header="No file?">
            <Row
              title="Paste a list"
              subtitle="Titles or ISBNs, one per line"
              chevron
              onPress={onPaste}
            />
          </Group>
          <View style={styles.choose}>
            {step.error && <Text style={styles.error}>{step.error}</Text>}
            <Button title="Choose files" busy={busy} onPress={choose} />
            <Text style={styles.hint}>
              Have your file already? Choose one or more. They're read on your
              phone, and nothing is sent.
            </Text>
          </View>
          <ImportSourceSheet source={source} onClose={() => setSource(null)} />
        </>
      )}

      {step.kind === 'preview' && (
        <>
          <Group
            header={
              step.source !== 'files'
                ? `From ${SITE_NAMES[step.source]}`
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
                ? 'Every book in these files is already on your shelf.'
                : 'Every book in this file is already on your shelf.'}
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
                    )} already on your shelf.`}
              </Text>
            )}
          </View>
          {missing > 0 && consent.choice !== 'never' && (
            <Group
              footer={
                note ||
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
                onPress={busy ? undefined : getCovers}
              />
            </Group>
          )}
        </>
      )}
    </PageScroll>
  );
}

const useStyles = makeStyles((colors, type) => ({
  scroll: { flex: 1, backgroundColor: colors.paper },
  content: { padding: spacing.md, gap: spacing.lg, paddingBottom: spacing.xl },
  choose: { gap: spacing.row },
  hint: {
    ...type.footnote,
    color: colors.faded,
    textAlign: 'center',
    paddingHorizontal: spacing.md,
  },
  done: { gap: spacing.sm, paddingHorizontal: spacing.md },
  title: { ...type.headline2, color: colors.ink },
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
