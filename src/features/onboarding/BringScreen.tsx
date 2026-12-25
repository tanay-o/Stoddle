// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Bring my books, from Welcome (1.2): where they are, then what the file holds, then in. A Stoddle
 * export brings the profile too, so setup skips what it answers. No cover is looked up until the
 * Internet page is answered.
 */
import React, { useState } from 'react';
import { Text } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import type { RestorePlan } from '../../domain/exportData';
import { pileCounts } from '../../domain/importCsv';
import { BOOK_STATUSES } from '../../domain/library';
import { planRestoreFrom } from '../../stores/exportData';
import { useLibrary } from '../../stores/library';
import { useOnboardingDraft } from '../../stores/onboardingDraft';
import { Group, Row } from '../../ui/Group';
import { haptics } from '../../ui/haptics';
import { InfoIcon } from '../../ui/icons';
import { makeStyles, sizes, useColors } from '../../ui/theme';
import { ImportSourceSheet } from '../log/ImportSourceSheet';
import { alreadyLine } from '../log/ImportScreen';
import { IMPORT_SOURCES } from '../log/importSources';
import type { ImportSourceGuide } from '../log/importSources';
import { PILE_TITLES } from '../log/piles';
import { pickBooks } from '../log/pickBooks';
import type { PickedBooks, PickedExport } from '../log/pickBooks';
import { RestorePreview } from '../log/RestorePreview';
import { Counts } from './Counts';
import type { OnboardingParams } from './OnboardingNavigator';
import { SetupPage } from './SetupPage';
import { bringBack } from './useBringBack';
import { useSetupNext } from './useSetupNext';

type Props = NativeStackScreenProps<OnboardingParams, 'Bring'>;

const SITES = { goodreads: 'From Goodreads.', storygraph: 'From StoryGraph.' };

export function BringScreen({ navigation }: Props) {
  const styles = useStyles();
  const colors = useColors();
  const goOn = useSetupNext(null);
  const [picked, setPicked] = useState<PickedBooks | PickedExport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [source, setSource] = useState<ImportSourceGuide | null>(null);

  async function run(job: () => Promise<void>, sorry: string) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await job();
    } catch (e) {
      console.warn('[setup]', e);
      setError(sorry);
    } finally {
      setBusy(false);
    }
  }
  const choose = () =>
    run(async () => {
      const found = await pickBooks();
      if (found?.kind === 'error') setError(found.error);
      else if (found) setPicked(found);
    }, "Stoddle couldn't read that file.");
  const bringIn = (books: PickedBooks) =>
    run(async () => {
      await useLibrary.getState().importBooks(books.books);
      useOnboardingDraft.getState().brought();
      haptics.saved();
      goOn();
    }, "The import didn't work. Nothing was added, so you can try again.");
  const bringAll = (plan: RestorePlan) =>
    run(async () => {
      await bringBack(plan);
      haptics.saved();
      goOn();
    }, "The restore didn't work. Nothing was added, so you can try again.");
  const back = () => {
    if (picked) setPicked(null);
    else navigation.goBack();
  };

  if (picked?.kind === 'restore')
    return (
      <SetupPage
        title="Your reading is here."
        onBack={back}
        backDisabled={busy}
        note={error}
      >
        <RestorePreview
          plan={picked.plan}
          busy={busy}
          onMain={id => {
            if (id === picked.plan.mainId) return;
            run(async () => {
              const planned = await planRestoreFrom(picked.text, id);
              if (planned.ok) setPicked({ ...picked, plan: planned.plan });
            }, "Stoddle couldn't read that file.");
          }}
          onRestore={() => {
            bringAll(picked.plan);
          }}
        />
      </SetupPage>
    );
  if (picked) {
    const count = picked.add.length;
    const piles = pileCounts(picked.add);
    const nothing = count === 0 && picked.fills.length === 0;
    return (
      <SetupPage
        title={`${count} ${count === 1 ? 'book' : 'books'} found.`}
        line={picked.source === 'files' ? null : SITES[picked.source]}
        onBack={back}
        backDisabled={busy}
        next={nothing ? 'Go on' : 'Bring them in'}
        busy={busy}
        onNext={() => {
          if (nothing) goOn();
          else bringIn(picked);
        }}
        note={error}
      >
        <Counts of={BOOK_STATUSES.map(s => [piles[s], PILE_TITLES[s]])} />
        {picked.already > 0 ? (
          <Text style={styles.already}>
            {alreadyLine(picked.already, picked.fills)}
          </Text>
        ) : null}
      </SetupPage>
    );
  }
  return (
    <SetupPage
      title="Where are your books?"
      onBack={back}
      backDisabled={busy}
      next="Choose files"
      busy={busy}
      onNext={choose}
      skip="Start without them"
      onSkip={goOn}
      note={error}
    >
      <Group footer="Tap one to see how to get your file.">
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
        <Row
          title="Paste a list"
          subtitle="Titles or ISBNs, one per line"
          chevron
          onPress={() => navigation.navigate('PasteList')}
        />
      </Group>
      <ImportSourceSheet source={source} onClose={() => setSource(null)} />
    </SetupPage>
  );
}

const useStyles = makeStyles((colors, type) => ({
  already: { ...type.subhead, color: colors.faded, textAlign: 'center' },
}));
