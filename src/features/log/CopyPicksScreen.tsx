// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Which quotes, or words, are pages of your copy (1.2, F24): a tick puts one in the book and takes
 * it out again. It stays in its list either way. What friends left is in the book until the owner
 * takes its tick away.
 */
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { inQuotes } from '../../domain/quotes';
import { pickKey } from '../../domain/bookPicks';
import { leftKey } from '../../domain/loans';
import { useBookPicks, usePickables } from '../../stores/bookPicks';
import { useLibrary } from '../../stores/library';
import { useLoans } from '../../stores/loans';
import { EdgeBack } from '../../ui/EdgeSwipe';
import { useDialInset } from '../../ui/dialInset';
import { Group } from '../../ui/Group';
import { haptics } from '../../ui/haptics';
import { PlusIcon } from '../../ui/icons';
import { useMistScroll } from '../../ui/mistScroll';
import { makeStyles, sizes, spacing, useColors } from '../../ui/theme';
import { TickRow } from '../../ui/TickRow';
import { CopyBar } from './CopyBar';
import { DraftQuotes } from './DraftQuotes';
import type { LogParams } from './LogNavigator';

type Props = NativeStackScreenProps<LogParams, 'CopyPicks'>;

const onPage = (page: number | null) =>
  page === null ? 'No page' : `Page ${page}`;

export function CopyPicksScreen({ navigation, route }: Props) {
  const { id, what } = route.params;
  const styles = useStyles();
  const dialPad = useDialInset();
  const mistScroll = useMistScroll();
  const all = usePickables(id);
  const loans = useLoans(state => state.loans);
  const colors = useColors();
  const totalPages = useLibrary(
    state => state.books.find(b => b.id === id)?.totalPages ?? 0,
  );
  const [adding, setAdding] = useState(false);
  const [failed, setFailed] = useState(false);
  const list = all[what];
  const ticked = useMemo(() => new Set(all.picked.map(pickKey)), [all]);
  const left = useMemo(
    () =>
      loans.flatMap(({ id: loan, bookId, role, peer, extras }) => {
        // What waits for a yes isn't in the book yet.
        if (role !== 'lender' || bookId !== id || !extras || extras.ask)
          return [];
        const lines =
          what === 'quotes'
            ? (extras.quotes ?? []).map((q, i) => ({
                key: leftKey('quote', i),
                title: inQuotes(q.text),
                page: q.page,
              }))
            : (extras.words ?? []).map((w, i) => ({
                key: leftKey('word', i),
                title: w.word,
                page: w.page,
              }));
        return lines.length > 0
          ? [
              {
                loan,
                name: peer.name || 'a friend',
                out: extras.out ?? [],
                lines,
              },
            ]
          : [];
      }),
    [loans, id, what],
  );

  function save(work: Promise<void>) {
    haptics.choose();
    setFailed(false);
    work.catch(error => {
      console.warn('[bookPicks]', error);
      setFailed(true);
    });
  }

  return (
    <EdgeBack
      style={styles.page}
      testID="copy-picks"
      onBack={() => navigation.goBack()}
      onAccessibilityEscape={() => navigation.goBack()}
    >
      <CopyBar
        title={what === 'quotes' ? 'Quotes' : 'Words'}
        onBack={() => navigation.goBack()}
      >
        {what === 'quotes' ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add a quote"
            onPress={() => {
              haptics.choose();
              setAdding(true);
            }}
            style={styles.add}
          >
            <PlusIcon color={colors.buckram} size={sizes.rowIcon} />
          </Pressable>
        ) : null}
      </CopyBar>
      <ScrollView
        {...mistScroll}
        style={styles.flex}
        contentContainerStyle={[styles.content, { paddingBottom: dialPad }]}
      >
        <Text style={styles.why} accessibilityLiveRegion="polite">
          {failed
            ? "That didn't save. Try again."
            : list.length === 0
            ? what === 'quotes'
              ? 'No quotes yet. The ones you keep as you read show here.'
              : 'No words yet. The ones you keep as you read show here.'
            : `Tick the ${what} that go in your copy as pages. The others stay in your list.`}
        </Text>
        {what === 'quotes' ? (
          <DraftQuotes
            bookId={id}
            totalPages={totalPages}
            adding={adding}
            onClose={() => setAdding(false)}
          />
        ) : null}
        {list.length > 0 ? (
          <Group>
            {list.map(one => (
              <TickRow
                key={pickKey(one)}
                title={what === 'quotes' ? inQuotes(one.text) : one.text}
                subtitle={[one.meaning, onPage(one.page)]
                  .filter(Boolean)
                  .join(' · ')}
                ticked={ticked.has(pickKey(one))}
                onChange={on => save(useBookPicks.getState().pick(id, one, on))}
              />
            ))}
          </Group>
        ) : null}
        {left.map(({ loan, name, out, lines }) => (
          <Group key={loan} header={`Left by ${name}`}>
            {lines.map(({ key, title, page }) => (
              <TickRow
                key={key}
                title={title}
                subtitle={onPage(page)}
                ticked={!out.includes(key)}
                onChange={on =>
                  save(useLoans.getState().keepLeft(loan, key, on))
                }
              />
            ))}
          </Group>
        ))}
      </ScrollView>
    </EdgeBack>
  );
}

const useStyles = makeStyles((colors, type) => ({
  page: { flex: 1, backgroundColor: colors.paper },
  flex: { flex: 1 },
  content: { padding: spacing.md, gap: spacing.lg },
  add: {
    width: sizes.minTap,
    height: sizes.minTap,
    alignItems: 'center',
    justifyContent: 'center',
  },
  why: { ...type.subhead, color: colors.faded, textAlign: 'center' },
}));
