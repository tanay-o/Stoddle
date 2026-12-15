// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Settings → Reading → Covers (2026-12-05, user's decision): how many of your books have a cover
 * and how many still show their binding, a button to look for the missing ones now, and a way to
 * bring back covers you took off. Uses the same Open Library cover lookup as Shelf; sends nothing
 * with Internet lookups set to Never. A cover a book already has is never replaced.
 *
 * A binding is never "done" (user's decision 2026-12-15): every book counts, Stoddle picks too,
 * each book still on its binding is listed with why, and tapping it opens the book, where Edit
 * book can give it a photo or an edition's cover.
 */
import React, { useMemo, useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { bindingReasonText, bindings } from '../../domain/coverStatus';
import { useAppearance } from '../../stores/appearance';
import { useLibrary } from '../../stores/library';
import type { CoverRetry } from '../../stores/library';
import { Group, Row } from '../../ui/Group';
import { useConfirm } from '../../ui/useConfirm';
import { nested } from '../navigationRef';
import type { MeParams } from './MeNavigator';
import { SettingsPage } from './SettingsPage';

const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

/** What the last Find missing covers did, for the footer under the button. */
export function retryLine(result: CoverRetry): string {
  if (result.kind === 'never')
    return 'Internet lookups is set to Never, so Stoddle looked nothing up.';
  if (result.kind === 'offline')
    return "You're offline. Stoddle looks again when you're back online.";
  const found =
    result.fetched > 0
      ? `${plural(result.fetched, 'cover found', 'covers found')}.`
      : 'No new covers found.';
  if (result.left === 0)
    return result.fetched > 0
      ? `${found} Every book has a cover.`
      : 'Every book has a cover.';
  return `${found} ${plural(
    result.left,
    'book is',
    'books are',
  )} still a binding: see why below.`;
}

type Props = NativeStackScreenProps<MeParams, 'Covers'>;

export function CoversScreen({ navigation }: Props) {
  const never = useAppearance(state => state.internet === 'never');
  const books = useLibrary(state => state.books);
  const covers = useLibrary(state => state.covers);
  const outcomes = useLibrary(state => state.coverOutcomes);
  const takenOffIds = useLibrary(state => state.coversTakenOffIds);
  const takenOff = useLibrary(state => state.coversTakenOff);
  const left = useMemo(
    () => bindings(books, covers, outcomes, new Set(takenOffIds)),
    [books, covers, outcomes, takenOffIds],
  );
  const withCover = books.length - left.length;
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState<string | null>(null);
  const { ask, sheet } = useConfirm();

  const run = (job: () => Promise<CoverRetry>) => {
    setBusy(true);
    setLast(null);
    job()
      .then(result => setLast(retryLine(result)))
      .catch(error => {
        console.warn('[covers]', error);
        setLast("Open Library couldn't be reached. Try again later.");
      })
      .finally(() => setBusy(false));
  };

  const find = () => run(() => useLibrary.getState().retryMissingCovers());
  const bringBack = () =>
    ask({
      message: `${plural(
        takenOff,
        'cover you took off',
        'covers you took off',
      )} will be looked up again with the other missing covers.`,
      action: {
        title: 'Bring Back',
        onPress: () => run(() => useLibrary.getState().bringBackCovers()),
      },
    });
  const open = (id: string) =>
    navigation?.getParent()?.navigate('Log', nested('Book', { id }));

  return (
    <SettingsPage>
      <Group footer="A book shows its binding until it has a cover: Stoddle keeps looking until every book has one. A cover a book already has is never replaced.">
        <Row title="With a cover" value={String(withCover)} />
        <Row title="Still a binding" value={String(left.length)} />
      </Group>
      <Group
        footer={
          never
            ? 'Internet lookups is set to Never. Change it in Privacy to look covers up.'
            : last ??
              'Stoddle also looks each time Shelf opens, when you come back to the app and when the phone is online again.'
        }
      >
        <Row
          title="Find missing covers"
          tone="accent"
          value={busy ? 'Looking…' : null}
          disabled={never || busy || left.length === 0}
          onPress={find}
        />
      </Group>
      {left.length > 0 && (
        <Group
          header="Still a binding"
          footer="Open a book to add a photo of its cover or pick an edition in Edit Book."
        >
          {left.map(book => (
            <Row
              key={book.id}
              title={book.title}
              subtitle={[book.author, bindingReasonText(book.reason, never)]}
              chevron
              onPress={() => open(book.id)}
            />
          ))}
        </Group>
      )}
      {takenOff > 0 && (
        <Group footer="Covers you took off in Edit book stay off until you bring them back.">
          <Row
            title="Bring back removed covers"
            value={String(takenOff)}
            disabled={never || busy}
            onPress={bringBack}
          />
        </Group>
      )}
      {sheet}
    </SettingsPage>
  );
}
