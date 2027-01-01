// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The waiting screen while a lent book goes from one phone to the other (1.2, user-approved pictures
 * 2026-12-27): stay near, how much of it is there, and at the end that both phones know. The same
 * for pages going back. It can be left at any time: the sending goes on, and `TransferSign` shows
 * it. Mounted once, over the tabs and the dial.
 */
import React, { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { BackHandler, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, {
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { bindingForTitle } from '../../domain/bindings';
import { sizeLabel } from '../../domain/loanTransfer';
import type { Part } from '../../domain/loanTransfer';
import type { Loan } from '../../domain/loans';
import { useIdentity } from '../../stores/identity';
import { useLibrary } from '../../stores/library';
import { useLoanFiles, useTransfer } from '../../stores/loanFiles';
import { useLoans } from '../../stores/loans';
import { usePrintedSize } from '../../stores/printedSizes';
import { useNearby } from '../../stores/nearby';
import { useTransferPage } from '../../stores/transferPage';
import { BackBar } from '../../ui/BackButton';
import { BookCover } from '../../ui/BookCover';
import { coverBox } from '../../ui/coverBox';
import { Button } from '../../ui/Button';
import { Group } from '../../ui/Group';
import { ProgressBar } from '../../ui/ProgressBar';
import { formatTime } from '../../ui/format';
import { haptics } from '../../ui/haptics';
import { CheckIcon } from '../../ui/icons';
import { duration, motionTiming } from '../../ui/motion';
import { makeStyles, sizes, spacing, useColors } from '../../ui/theme';
import { PersonAvatar } from '../PersonAvatar';
import { goTo } from '../navigationRef';
import { dayAndMonth, transferWords } from './transferWords';

export function TransferPage() {
  const loanId = useTransferPage(state => state.loanId);
  const loan = useLoans(
    state => state.loans.find(each => each.id === loanId) ?? null,
  );
  return loan ? <Page key={loan.id} loan={loan} /> : null;
}

function Page({ loan }: { loan: Loan }) {
  const styles = useStyles();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const close = useTransferPage(state => state.close);
  const transfer = useTransfer(loan);
  const near = useNearby(
    state =>
      loan.peer.address !== null && state.present.includes(loan.peer.address),
  );
  const agreedAt = useLoanFiles(state => state.agreedAt[loan.id]);
  useEveryFewSeconds(transfer !== null && !transfer.there && near);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      close();
      return true;
    });
    return () => sub.remove();
  }, [close]);

  const words = transferWords(
    loan,
    transfer,
    near,
    loan.returnBy === null ? null : dayAndMonth(loan.returnBy),
  );
  const over =
    loan.state !== 'offered' && (transfer === null || transfer.there);
  /** Not on its way: offered, refused or taken back. */
  const noted =
    loan.state === 'offered' ||
    loan.state === 'declined' ||
    loan.state === 'withdrawn';
  const toRead = over && loan.role === 'borrower' && transfer?.way === 'in';
  const share =
    transfer && transfer.bytes > 0 ? transfer.moved / transfer.bytes : 0;
  /** Felt once, as the last of it arrives while the page is open. */
  const [wasOver] = useState(over);
  useEffect(() => {
    if (over && !noted && !wasOver) haptics.moved();
  }, [over, noted, wasOver]);
  const times = [loan.createdAt, agreedAt];

  return (
    <Animated.View
      entering={FadeIn.duration(duration.standard)}
      exiting={FadeOut.duration(duration.standard)}
      style={[StyleSheet.absoluteFill, styles.page]}
      testID="transfer-page"
      accessibilityViewIsModal
      onAccessibilityEscape={close}
    >
      <BackBar top={insets.top} onPress={close} />
      <ScrollView
        contentContainerStyle={styles.content}
        alwaysBounceVertical={false}
      >
        <Between
          loan={loan}
          at={noted ? 0 : over ? 1 : share}
          // Yours stands on the left on both phones: the book goes away from you, or to you.
          away={transfer ? transfer.way === 'out' : loan.role === 'lender'}
          stopped={!over && !near}
        />
        <Text style={styles.title} accessibilityRole="header">
          {words.title}
        </Text>
        <Text style={styles.line} accessibilityLiveRegion="polite">
          {words.line}
        </Text>
        {words.bar ? (
          <View style={styles.bar}>
            <ProgressBar
              value={share}
              large
              label={`${words.bar.left}. ${words.bar.right}`}
            />
            <View style={styles.under}>
              <Text style={styles.moved}>{words.bar.left}</Text>
              <Text style={styles.left}>{words.bar.right}</Text>
            </View>
          </View>
        ) : null}
        {words.bar && transfer && transfer.parts.length > 0 ? (
          <Group>
            {transfer.parts.map(part => (
              <Line key={part.label} text={part.label} right={partLine(part)}>
                {part.state === 'there' ? (
                  <CheckIcon color={colors.buckram} size={sizes.searchIcon} />
                ) : null}
              </Line>
            ))}
          </Group>
        ) : null}
        {words.ends.length > 0 ? (
          <Group>
            {words.ends.map(({ text, done }, i) => (
              <Line
                key={text}
                text={text}
                right={times[i] ? formatTime(times[i]) : ''}
              >
                {done ? (
                  <CheckIcon color={colors.buckram} size={sizes.searchIcon} />
                ) : null}
              </Line>
            ))}
          </Group>
        ) : null}
      </ScrollView>
      <View
        style={[
          styles.foot,
          { paddingBottom: Math.max(insets.bottom, spacing.md) },
        ]}
      >
        <Button
          title={toRead ? 'See the book' : over ? 'Done' : 'Carry on reading'}
          variant={over ? 'primary' : 'plain'}
          onPress={() => {
            close();
            if (toRead) goTo('Log', 'Book', { id: loan.bookId });
          }}
        />
      </View>
    </Animated.View>
  );
}

const partLine = ({ state, moved, size }: Part) =>
  state === 'there'
    ? sizeLabel(size)
    : moved > 0
    ? `${sizeLabel(moved)} of ${sizeLabel(size)}`
    : state === 'going'
    ? `0 of ${sizeLabel(size)}`
    : 'Next';

function Line({
  text,
  right,
  children,
}: {
  text: string;
  right: string;
  children?: ReactNode;
}) {
  const styles = useStyles();
  return (
    <View style={styles.row} accessible>
      <Text style={styles.part}>{text}</Text>
      <Text style={styles.partRight}>{right}</Text>
      {children}
    </View>
  );
}

/** The time left runs on between two signs that something moved. */
function useEveryFewSeconds(on: boolean): void {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!on) return;
    const timer = setInterval(() => tick(n => n + 1), 5000);
    return () => clearInterval(timer);
  }, [on]);
}

const WIDE = 300;
const TALL = 190;
/** The dotted way from one picture to the other, and the book's middle along it. */
const FROM = { x: 78, y: 96 };
const TOP = { x: WIDE / 2, y: 16 };
const TO = { x: WIDE - 78, y: 96 };
/** You on the left, your friend on the right, and the book as far along as it is. */
function Between({
  loan,
  at,
  away,
  stopped,
}: {
  loan: Loan;
  /** 0 where it comes from, 1 there. */
  at: number;
  away: boolean;
  stopped: boolean;
}) {
  const styles = useStyles();
  const colors = useColors();
  const reduced = useReducedMotion();
  const me = useIdentity(state => state.address) ?? '';
  const myName = useIdentity(state => state.name) ?? '';
  const cover = useLibrary(state => state.covers[loan.bookId]);
  const printed = usePrintedSize(loan.bookId);
  const box = useMemo(
    () => coverBox('title', cover, printed),
    [cover, printed],
  );
  const t = away ? at : 1 - at;
  const place = useSharedValue(t);
  useEffect(() => {
    place.value = withTiming(t, motionTiming('emphasized', 'inOut', reduced));
  }, [place, reduced, t]);
  const book = useAnimatedStyle(() => {
    const p = place.value;
    const q = 1 - p;
    const along = (a: number, b: number, c: number) =>
      q * q * a + 2 * q * p * b + p * p * c;
    return {
      transform: [
        { translateX: along(FROM.x, TOP.x, TO.x) - box.width / 2 },
        // Over the pictures, so neither face is hidden once it is there.
        { translateY: along(FROM.y, TOP.y, TO.y) - box.height * 0.72 },
        { rotateZ: `${(p - 0.5) * 10}deg` },
      ],
    };
  });
  return (
    <View
      style={styles.between}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width={WIDE} height={TALL} style={StyleSheet.absoluteFill}>
        <Path
          d={`M${FROM.x} ${FROM.y}Q${TOP.x} ${TOP.y} ${TO.x} ${TO.y}`}
          stroke={stopped ? colors.rule : colors.buckram}
          strokeWidth={2.5}
          strokeDasharray="1 8"
          strokeLinecap="round"
          fill="none"
        />
      </Svg>
      <View style={[styles.face, styles.mine]}>
        <PersonAvatar address={me} name={myName} size={sizes.avatarLarge} />
      </View>
      <View style={[styles.face, styles.theirs]}>
        <PersonAvatar
          address={loan.peer.address ?? ''}
          name={loan.peer.name || '?'}
          size={sizes.avatarLarge}
        />
      </View>
      <Animated.View style={[styles.book, book]}>
        <BookCover
          binding={bindingForTitle(loan.edition.title)}
          size="title"
          title={loan.edition.title}
          image={cover}
          box={box}
        />
      </Animated.View>
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  page: { backgroundColor: colors.paper },
  content: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
    paddingBottom: spacing.lg,
    gap: spacing.md,
  },
  between: { width: WIDE, height: TALL, alignSelf: 'center' },
  face: { position: 'absolute', top: 104 },
  mine: { left: 0 },
  theirs: { right: 0 },
  book: { position: 'absolute', left: 0, top: 0 },
  title: { ...type.title1, color: colors.ink, textAlign: 'center' },
  line: { ...type.body, color: colors.faded, textAlign: 'center' },
  bar: { gap: spacing.sm, paddingVertical: spacing.sm },
  under: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    columnGap: spacing.md,
  },
  moved: { ...type.headline, color: colors.ink },
  left: { ...type.subhead, color: colors.faded },
  row: {
    minHeight: sizes.row,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.row,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  part: { ...type.body, color: colors.ink, flex: 1 },
  partRight: { ...type.subhead, color: colors.faded },
  foot: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
}));
