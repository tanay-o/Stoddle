// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Bloom: a moving sky over the whole screen with everything in bubbles. The balance, what is left
 * of today's everyday Bloom, the last few rows of the ledger, the ways that pay most, and what
 * Bloom opens. History and the ways to earn have their own pages behind View more. Bloom stays on
 * this phone.
 */
import React, { useMemo } from 'react';
import { ScrollView, Text } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import {
  EVERYDAY_DAILY_CAP,
  UNLOCK_COST,
  capRemaining,
} from '../../domain/bloom';
import { visibleHistory } from '../../domain/bloomHistory';
import { localDate } from '../../domain/week';
import { useBloom } from '../../stores/bloom';
import { deviceTimeZone } from '../../stores/device';
import { useMistScroll } from '../../ui/mistScroll';
import { makeStyles } from '../../ui/theme';
import { BalanceBubble } from './bloom/BalanceBubble';
import {
  BloomBubble,
  BloomLine,
  BloomPill,
  ViewMore,
} from './bloom/BloomBubble';
import { HistoryLine } from './bloom/HistoryLine';
import type { BloomParams } from './bloom/bloomOptions';
import {
  BloomPage,
  useBloomPadding,
  useBloomPageStyles,
} from './bloom/BloomPage';
import { BLOOM_FOOTER, TOP_WAYS, useBloomWords } from './bloom/words';

/** How many rows of each list the page shows before View more. */
const PREVIEW_ROWS = 4;

export function BloomScreen({
  navigation,
  over,
}: NativeStackScreenProps<BloomParams, 'Bloom'> & {
  /** Opened over a book, where the stack has no swipe back (1.2). */
  over?: boolean;
}) {
  const page = useBloomPageStyles();
  const styles = useStyles();
  const padding = useBloomPadding();
  const mistScroll = useMistScroll();
  const rows = useBloom(state => state.rows);
  const balance = useBloom(state => state.balance);
  const words = useBloomWords();

  const now = Date.now();
  const left = capRemaining(rows, localDate(now, deviceTimeZone()));
  const history = useMemo(() => visibleHistory(rows), [rows]);

  return (
    <BloomPage over={over} onBack={() => navigation.goBack()}>
      <ScrollView
        {...mistScroll}
        style={page.scroll}
        contentContainerStyle={[page.content, padding]}
      >
        <BalanceBubble balance={balance} />
        <BloomPill
          text={`${left} of ${EVERYDAY_DAILY_CAP} everyday Bloom left today`}
        />

        <BloomBubble title="Recent">
          {history.length === 0 ? (
            <Text style={styles.text}>
              Nothing yet. Read a little and it starts to grow.
            </Text>
          ) : null}
          {history.slice(0, PREVIEW_ROWS).map(row => (
            <HistoryLine key={row.key} row={row} words={words} now={now} />
          ))}
          {history.length > PREVIEW_ROWS ? (
            <ViewMore
              label="Show more history"
              onPress={() =>
                navigation.navigate('BloomList', { list: 'history' })
              }
            />
          ) : null}
        </BloomBubble>

        <BloomBubble title="Ways to earn">
          {TOP_WAYS.map(way => (
            <BloomLine
              key={way.title}
              testID="way-row"
              title={way.title}
              value={`+${way.amount}`}
            />
          ))}
          <ViewMore
            label="Show more ways to earn"
            onPress={() => navigation.navigate('BloomList', { list: 'earn' })}
          />
        </BloomBubble>

        <BloomBubble title="What it opens">
          <Text style={styles.text}>
            Open a new cover for {UNLOCK_COST.normal} Bloom. Each is a real
            edition of your book, some rarer than others.
          </Text>
          <Text style={styles.footer}>{BLOOM_FOOTER}</Text>
        </BloomBubble>
      </ScrollView>
    </BloomPage>
  );
}

const useStyles = makeStyles((colors, type) => ({
  text: { ...type.bodySerif, color: colors.ink },
  footer: { ...type.footnote, color: colors.faded },
}));
