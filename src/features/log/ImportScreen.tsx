// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Importing a library exported from Goodreads or StoryGraph: links to each site's export page,
 * the file picker, a preview of what would be added (by pile, and what is already here), then the
 * import. Afterwards, Get covers and page counts looks the imported books up by ISBN, as Settings
 * allows. The same picker restores a Stoddle export (0.16.0): a preview of what it adds,
 * then Restore, which never overwrites. The file is read on this phone.
 */
import React, { useState } from 'react';
import { Linking, Text, View } from 'react-native';

import { bookLookup, watchLookupWait } from '../../data/bookLookup';
import { pickImportText } from '../../data/pickCsv';
import { looksLikeAppExport } from '../../domain/exportData';
import type { RestorePlan } from '../../domain/exportData';
import { pileCounts, planImport, readImport } from '../../domain/importCsv';
import type { ImportSource, ImportedBook } from '../../domain/importCsv';
import { BOOK_STATUSES } from '../../domain/library';
import { planRestoreFrom, restore } from '../../stores/exportData';
import { RESTORE_ERRORS, RestorePreview } from './RestorePreview';
import { useLibrary } from '../../stores/library';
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

type Step =
  | { kind: 'start'; error: string | null }
  | {
      kind: 'preview';
      source: ImportSource;
      add: ImportedBook[];
      already: number;
    }
  /** `text` is the file, to plan again when another profile is chosen as main. */
  | { kind: 'restore'; plan: RestorePlan; text: string }
  | { kind: 'done'; added: number; already: number; restored?: boolean };

const plural = (count: number, one: string, many: string) =>
  `${count} ${count === 1 ? one : many}`;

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

  async function choose() {
    setBusy(true);
    try {
      const text = await pickImportText();
      if (text === null) return;
      if (looksLikeAppExport(text)) {
        const planned = await planRestoreFrom(text);
        setStep(
          planned.ok
            ? { kind: 'restore', plan: planned.plan, text }
            : { kind: 'start', error: RESTORE_ERRORS[planned.error] },
        );
        return;
      }
      const read = readImport(text, deviceTimeZone(), Date.now());
      if (!read.ok) {
        setStep({
          kind: 'start',
          error:
            read.error === 'EMPTY'
              ? 'That file has no books in it.'
              : "That file isn't a Goodreads, StoryGraph or Stoddle export.",
        });
        return;
      }
      const plan = planImport(useLibrary.getState().books, read.books);
      setStep({ kind: 'preview', source: read.source, ...plan });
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
      const { filled, failed, left, stoppedBy } = await useLibrary
        .getState()
        .fillDetails((done, total) => setProgress(`${done} of ${total}`));
      const done = `Filled in ${plural(filled, 'book', 'books')}`;
      setProgress(
        stoppedBy
          ? `${done}, ${left} left. ${lookupFailureText(
              { kind: stoppedBy },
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
          <Group
            header="Get your export"
            footer="Download your library as a CSV file from the site, then choose it here. To bring your library from another phone, export a Stoddle file there (Settings → Reading), then choose it here. The file is read on this phone and nothing is sent."
          >
            {Object.values(EXPORT_PAGES).map(page => (
              <Row
                key={page.name}
                title={`${page.name} export page`}
                tone="accent"
                chevron
                onPress={() => {
                  Linking.openURL(page.url).catch(() => {});
                }}
              />
            ))}
          </Group>
          {step.error && <Text style={styles.error}>{step.error}</Text>}
          <Button title="Choose the file" busy={busy} onPress={choose} />
        </>
      )}

      {step.kind === 'preview' && (
        <>
          <Group
            header={`From ${EXPORT_PAGES[step.source].name}`}
            footer={
              step.already === 1
                ? '1 book is already in your library and stays as it is.'
                : step.already > 1
                ? `${step.already} books are already in your library and stay as they are.`
                : null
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
          {step.add.length > 0 ? (
            <Button
              title={`Import ${plural(step.add.length, 'book', 'books')}`}
              busy={busy}
              onPress={() => runImport(step.add)}
            />
          ) : (
            <Text style={styles.note}>
              Every book in this file is already in your library.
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
              {`Added ${plural(step.added, 'book', 'books')}`}
            </Text>
            {step.already > 0 && (
              <Text style={styles.note}>
                {step.restored
                  ? `${plural(
                      step.already,
                      'book was',
                      'books were',
                    )} already here and got what they were missing.`
                  : `${plural(
                      step.already,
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
                `${plural(
                  missing,
                  'book has',
                  'books have',
                )} an ISBN but no cover or page count yet.`
              }
            >
              <Row
                title="Get covers and page counts"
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
