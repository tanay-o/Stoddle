// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Settings → Reading → Covers (2026-12-05, user's decision): how many of your books have a cover
 * and how many still show their binding, a button to look for the missing ones now, and a way to
 * bring back covers you took off. Uses the same Open Library cover lookup as Shelf; sends nothing
 * with Internet lookups set to Never. A cover a book already has is never replaced.
 */
import React, { useState } from 'react';

import { useAppearance } from '../../stores/appearance';
import { useLibrary } from '../../stores/library';
import type { CoverRetry } from '../../stores/library';
import { Group, Row } from '../../ui/Group';
import { useConfirm } from '../../ui/useConfirm';
import { SettingsPage } from './SettingsPage';

const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

/** What the last Find missing covers did, for the footer under the button. */
export function retryLine(result: CoverRetry): string {
  if (result.kind === 'never')
    return 'Internet lookups is set to Never, so Stoddle looked nothing up.';
  if (result.kind === 'offline')
    return "You're offline. Stoddle looks again when you're back online.";
  if (result.fetched === 0 && result.missing === 0)
    return 'Every book that can have a cover has one.';
  const found = plural(result.fetched, 'cover found', 'covers found');
  return result.missing === 0
    ? `${found}.`
    : `${found}. ${plural(
        result.missing,
        'book',
        'books',
      )} not on Open Library yet: Stoddle keeps looking.`;
}

export function CoversScreen() {
  const never = useAppearance(state => state.internet === 'never');
  const withCover = useLibrary(
    state => state.books.filter(b => !b.pick && state.covers[b.id]).length,
  );
  const binding = useLibrary(
    state => state.books.filter(b => !b.pick && !state.covers[b.id]).length,
  );
  const takenOff = useLibrary(state => state.coversTakenOff);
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

  return (
    <SettingsPage>
      <Group footer="A book shows its binding until Open Library has its cover. A cover a book already has is never replaced.">
        <Row title="With a cover" value={String(withCover)} />
        <Row title="Still a binding" value={String(binding)} />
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
          disabled={never || busy || binding === 0}
          onPress={find}
        />
      </Group>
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
