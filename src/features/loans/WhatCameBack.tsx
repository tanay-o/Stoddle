// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What came back (1.2, user-approved pictures 2026-12-25): what a friend left in a book, each with a
 * tick, all ticked at first. Nothing is in the book until the button is tapped, and what is unticked
 * then goes from this phone. Closed before that, it waits in the book's view (`BookLoans`).
 */
import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { placeName } from '../../domain/pagePlace';
import { bindingForTitle } from '../../domain/bindings';
import { LEAF } from '../../domain/book3d';
import { ownPage } from '../../domain/copyPages';
import { pagesOnTheWay, waitingFor } from '../../domain/loanFiles';
import { leftThings, namedTogether } from '../../domain/loans';
import type { Loan } from '../../domain/loans';
import { useCameBack } from '../../stores/cameBack';
import { useLibrary } from '../../stores/library';
import { useLoanFiles, waitingPagesOf } from '../../stores/loanFiles';
import type { WaitingPage } from '../../stores/loanFiles';
import { useLoans } from '../../stores/loans';
import { Button } from '../../ui/Button';
import { dayLabel } from '../../ui/format';
import { Group } from '../../ui/Group';
import { haptics } from '../../ui/haptics';
import { CheckIcon } from '../../ui/icons';
import { loadPageTypefaces } from '../../ui/pageTypefaces';
import { makeStyles, radius, spacing, useColors } from '../../ui/theme';
import { Tick, TickRow } from '../../ui/TickRow';
import { Leaf, PickPage } from './PickPage';
import { MyCover } from '../MyCover';

const warn = (error: unknown) => console.warn('[loans]', error);
const ACROSS = 3;

/** "Page 212", or "Page 212, a photo". */
const pageName = ({ page }: WaitingPage) =>
  page.kind === 'photo'
    ? `${placeName(page.page)}, a photo`
    : placeName(page.page);

/** Mounted once, over the tabs: a book can come back from its view, Shelf, Messages or a chat. */
export function WhatCameBack() {
  const loanId = useCameBack(state => state.loanId);
  const close = useCameBack(state => state.close);
  const loan = useLoans(
    state => state.loans.find(each => each.id === loanId) ?? null,
  );
  return (
    <PickPage visible={loan !== null} title="What came back" onClose={close}>
      {loan ? <CameBack key={loan.id} loan={loan} onDone={close} /> : null}
    </PickPage>
  );
}

function CameBack({ loan, onDone }: { loan: Loan; onDone: () => void }) {
  const styles = useStyles();
  const colors = useColors();
  const { bottom } = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const book = useLibrary(s => s.books.find(b => b.id === loan.bookId));
  const cover = useLibrary(s => s.covers[loan.bookId]);
  const files = useLoanFiles(s => s.files[loan.id]);
  const [pages, setPages] = useState<WaitingPage[] | null>(null);
  const [ready, setReady] = useState(false);
  const [off, setOff] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState(false);

  // Read again as more of them arrive while the page is open.
  useEffect(() => {
    let live = true;
    Promise.all([waitingPagesOf(loan), loadPageTypefaces().catch(() => {})])
      .then(([found]) => {
        if (!live) return;
        setPages(found);
        setReady(true);
      })
      .catch(warn);
    return () => {
      live = false;
    };
  }, [loan, files]);

  const things = useMemo(
    () => (loan.extras?.ask ? leftThings(loan.extras) : []),
    [loan.extras],
  );
  const now = Date.now();
  const late = pagesOnTheWay(loan, files ?? [], now);
  const coming = late ? late.all - late.there : 0;
  const name = loan.peer.name || 'Your friend';
  const shown = pages ?? [];
  const all = [
    ...shown.map(each => ({ key: each.name, called: pageName(each) })),
    ...things,
  ];
  const dropped = all.filter(({ key }) => off.has(key));
  const kept = all.length - dropped.length;
  const toggle = (key: string) => {
    haptics.choose();
    setOff(before => {
      const next = new Set(before);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  };

  const put = () => {
    setBusy(true);
    const keep = new Set(
      all.filter(({ key }) => !off.has(key)).map(({ key }) => key),
    );
    useLoans
      .getState()
      .putInBook(loan.id, shown, keep)
      .then(onDone)
      .catch(error => {
        warn(error);
        setBusy(false);
      });
  };
  const ask = () => {
    if (dropped.length === 0) {
      put();
      return;
    }
    Alert.alert(
      kept === 0 ? 'Put none in the book?' : `Put ${kept} in the book?`,
      `${namedTogether(
        dropped.map(({ called }) => called),
      )} will be deleted from this phone. ${name} keeps their own.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text:
            kept === 0
              ? `Delete ${dropped.length}`
              : `Put ${kept} in, delete ${dropped.length}`,
          style: 'destructive',
          onPress: put,
        },
      ],
    );
  };

  const day = dayLabel(loan.closedAt ?? now, now);
  const when = day === 'Today' ? 'today' : `on ${day}`;
  const wide = (width - spacing.md * 2 - spacing.md * (ACROSS - 1)) / ACROSS;
  const title = book?.title ?? loan.edition.title;
  return (
    <>
      <ScrollView contentContainerStyle={styles.list}>
        <View style={styles.book}>
          <MyCover
            bookId={loan.bookId}
            binding={book?.binding ?? bindingForTitle(title)}
            size="title"
            title={title}
            image={cover}
          />
          <View style={styles.words}>
            <Text style={styles.title}>{title}</Text>
            <Text style={styles.sub}>{`Back from ${name} ${when}`}</Text>
          </View>
        </View>
        {all.length > 0 ? (
          <Text style={styles.sub}>
            {`${name} left ${
              all.length === 1 ? 'this' : 'these'
            } in it. Untick anything you don't want.`}
          </Text>
        ) : null}
        {shown.length > 0 || coming > 0 ? (
          <View style={styles.pages}>
            {shown.map(each => {
              const on = !off.has(each.name);
              return (
                <Pressable
                  key={each.name}
                  accessibilityRole="checkbox"
                  accessibilityLabel={`${pageName(each)}. ${
                    ownPage(each.page).spoken
                  }`}
                  accessibilityState={{ checked: on }}
                  onPress={() => toggle(each.name)}
                  style={[styles.tile, { width: wide }]}
                >
                  <View style={!on && styles.out}>
                    {ready ? <Leaf page={each.page} width={wide} /> : null}
                  </View>
                  <View style={styles.tick}>
                    <Tick on={on} />
                  </View>
                  <Text style={styles.name}>{placeName(each.page.page)}</Text>
                </Pressable>
              );
            })}
            {coming > 0 ? (
              <View style={[styles.tile, { width: wide }]}>
                <View
                  style={[
                    styles.coming,
                    { height: (LEAF.height / LEAF.width) * wide },
                  ]}
                />
                <Text style={styles.name}>
                  {coming === 1 ? 'On its way' : `${coming} on their way`}
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}
        {things.length > 0 ? (
          <Group>
            {things.map(thing => (
              <TickRow
                key={thing.key}
                title={thing.title}
                subtitle={thing.subtitle}
                ticked={!off.has(thing.key)}
                onChange={() => toggle(thing.key)}
              />
            ))}
          </Group>
        ) : null}
        {coming > 0 ? (
          <Text style={styles.sub}>
            {coming === 1
              ? '1 more page is on its way. Keep both phones close. It waits for your yes too.'
              : `${coming} more pages are on their way. Keep both phones close. They wait for your yes too.`}
          </Text>
        ) : null}
      </ScrollView>
      {all.length > 0 ? (
        <View style={[styles.low, { paddingBottom: bottom + spacing.md }]}>
          <Button
            title={
              kept === 0
                ? 'Put none in the book'
                : all.length === 1
                ? 'Put it in the book'
                : dropped.length === 0
                ? `Put all ${kept} in the book`
                : `Put ${kept} in the book`
            }
            icon={<CheckIcon color={colors.onAccent} size={20} />}
            disabled={busy || pages === null}
            onPress={ask}
          />
        </View>
      ) : null}
    </>
  );
}

/** Opens What came back when there is anything to see on it. */
export function showCameBack(loanId: string): void {
  const loan = useLoans.getState().loans.find(each => each.id === loanId);
  const files = useLoanFiles.getState().files[loanId] ?? [];
  if (!loan || !useLibrary.getState().books.some(b => b.id === loan.bookId))
    return;
  if (waitingFor(loan, files) > 0 || pagesOnTheWay(loan, files, Date.now()))
    useCameBack.getState().show(loanId);
}

const useStyles = makeStyles((colors, type) => ({
  list: { padding: spacing.md, paddingBottom: spacing.xl, gap: spacing.md },
  book: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  words: { flex: 1, gap: spacing.xs },
  title: { ...type.headline, color: colors.ink },
  sub: { ...type.footnote, color: colors.faded },
  pages: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  tile: { gap: spacing.sm },
  out: { opacity: 0.4 },
  tick: { position: 'absolute', top: spacing.sm, left: spacing.sm },
  name: { ...type.footnote, color: colors.ink, textAlign: 'center' },
  coming: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.faint,
    borderRadius: radius.sm,
  },
  low: { paddingHorizontal: spacing.md, paddingTop: spacing.sm },
}));
