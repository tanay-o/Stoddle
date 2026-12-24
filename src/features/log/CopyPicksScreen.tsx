// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Which quotes, or words, are pages of your copy (1.2, F24): a tick puts one in the book and takes
 * it out again. It stays in its list either way. What friends left is in the book already, so it is
 * shown without a tick.
 */
import React, { useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { pickKey } from '../../domain/bookPicks';
import type { Pickable } from '../../domain/bookPicks';
import { useBookPicks, usePickables } from '../../stores/bookPicks';
import { useLoans } from '../../stores/loans';
import { useDialInset } from '../../ui/dialInset';
import { Group, Row } from '../../ui/Group';
import { haptics } from '../../ui/haptics';
import { useMistScroll } from '../../ui/mistScroll';
import { makeStyles, spacing } from '../../ui/theme';
import { TickRow } from '../../ui/TickRow';
import { CopyBar } from './CopyBar';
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
  const [failed, setFailed] = useState(false);
  const list = all[what];
  const ticked = useMemo(() => new Set(all.picked.map(pickKey)), [all]);
  const left = useMemo(
    () =>
      loans.flatMap(({ id: loan, bookId, role, peer, extras }) => {
        if (role !== 'lender' || bookId !== id || !extras) return [];
        const lines =
          what === 'quotes'
            ? (extras.quotes ?? []).map(q => ({
                title: `“${q.text}”`,
                page: q.page,
              }))
            : (extras.words ?? []).map(w => ({ title: w.word, page: w.page }));
        return lines.length > 0
          ? [{ loan, name: peer.name || 'a friend', lines }]
          : [];
      }),
    [loans, id, what],
  );

  function tick(one: Pickable, on: boolean) {
    haptics.choose();
    setFailed(false);
    useBookPicks
      .getState()
      .pick(id, one, on)
      .catch(error => {
        console.warn('[bookPicks]', error);
        setFailed(true);
      });
  }

  return (
    <View
      style={styles.page}
      testID="copy-picks"
      onAccessibilityEscape={() => navigation.goBack()}
    >
      <CopyBar
        title={what === 'quotes' ? 'Quotes' : 'Words'}
        onBack={() => navigation.goBack()}
      />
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
        {list.length > 0 ? (
          <Group>
            {list.map(one => (
              <TickRow
                key={pickKey(one)}
                title={what === 'quotes' ? `“${one.text}”` : one.text}
                subtitle={[one.meaning, onPage(one.page)]
                  .filter(Boolean)
                  .join(' · ')}
                ticked={ticked.has(pickKey(one))}
                onChange={on => tick(one, on)}
              />
            ))}
          </Group>
        ) : null}
        {left.map(({ loan, name, lines }) => (
          <Group key={loan} header={`Left by ${name}`}>
            {lines.map(({ title, page }, i) => (
              <Row key={i} title={title} subtitle={onPage(page)} />
            ))}
          </Group>
        ))}
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  page: { flex: 1, backgroundColor: colors.paper },
  flex: { flex: 1 },
  content: { padding: spacing.md, gap: spacing.lg },
  why: { ...type.subhead, color: colors.faded, textAlign: 'center' },
}));
