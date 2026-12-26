// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What View more opens, over the same sky: the whole history, a bubble for each day, or every way
 * to earn, with how much of each daily limit is left today.
 */
import React, { useMemo } from 'react';
import { FlatList, ScrollView, Text } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { EVERYDAY_DAILY_CAP, capRemaining } from '../../../domain/bloom';
import type { BloomRow } from '../../../domain/bloom';
import { historyByDay } from '../../../domain/bloomHistory';
import type { BloomDay } from '../../../domain/bloomHistory';
import { localDate } from '../../../domain/week';
import { useBloom } from '../../../stores/bloom';
import { deviceTimeZone } from '../../../stores/device';
import { formatDate } from '../../../ui/format';
import { useMistScroll } from '../../../ui/mistScroll';
import { makeStyles } from '../../../ui/theme';
import { BloomBubble, BloomLine, BloomPill } from './BloomBubble';
import { BloomPage, useBloomPadding, useBloomPageStyles } from './BloomPage';
import { HistoryLine } from './HistoryLine';
import { BLOOM_LIST_TITLES } from './bloomOptions';
import type { BloomParams } from './bloomOptions';
import { EVERYDAY, READING, useBloomWords } from './words';

function dayTitle({ day, when }: BloomDay): string {
  if (when === 'today') return 'Today';
  if (when === 'yesterday') return 'Yesterday';
  return formatDate(day);
}

function History({ rows }: { rows: BloomRow[] }) {
  const page = useBloomPageStyles();
  const styles = useStyles();
  const padding = useBloomPadding();
  const mistScroll = useMistScroll();
  const words = useBloomWords();
  const now = Date.now();
  const timeZone = deviceTimeZone();
  const today = localDate(now, timeZone);
  const days = useMemo(
    () => historyByDay(rows, Date.now(), timeZone),
    // `today` regroups the days once midnight has passed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rows, timeZone, today],
  );

  return (
    <FlatList
      {...mistScroll}
      style={page.scroll}
      contentContainerStyle={[page.content, padding]}
      data={days}
      keyExtractor={item => item.day}
      ListHeaderComponent={
        <BloomPill heading text={BLOOM_LIST_TITLES.history} />
      }
      ListEmptyComponent={
        <BloomBubble>
          <Text style={styles.text}>Nothing yet.</Text>
        </BloomBubble>
      }
      renderItem={({ item }) => (
        <BloomBubble title={dayTitle(item)}>
          {item.rows.map(row => (
            <HistoryLine key={row.key} row={row} words={words} now={now} />
          ))}
        </BloomBubble>
      )}
    />
  );
}

function Ways({ rows }: { rows: BloomRow[] }) {
  const page = useBloomPageStyles();
  const styles = useStyles();
  const padding = useBloomPadding();
  const mistScroll = useMistScroll();
  const today = localDate(Date.now(), deviceTimeZone());
  const left = capRemaining(rows, today);
  const usedToday = (kind: BloomRow['kind']) =>
    rows.filter(r => r.kind === kind && r.day === today).length;

  return (
    <ScrollView
      {...mistScroll}
      style={page.scroll}
      contentContainerStyle={[page.content, padding]}
    >
      <BloomPill heading text={BLOOM_LIST_TITLES.earn} />
      <BloomBubble title="Reading">
        {READING.map(way => (
          <BloomLine
            key={way.title}
            title={way.title}
            value={`+${way.amount}`}
          />
        ))}
      </BloomBubble>
      <BloomBubble title="Every day">
        {EVERYDAY.map(way => (
          <BloomLine
            key={way.title}
            title={
              way.kind && way.perDay
                ? `${way.title}: ${Math.max(
                    0,
                    way.perDay - usedToday(way.kind),
                  )} of ${way.perDay} today`
                : way.title
            }
            subtitle={way.note}
            value={`+${way.amount}`}
          />
        ))}
        <BloomLine
          title={`Everyday things: ${left} of ${EVERYDAY_DAILY_CAP} Bloom left today`}
        />
        <Text style={styles.footer}>
          Everyday things give up to {EVERYDAY_DAILY_CAP} Bloom a day. Reading
          is on top of that.
        </Text>
      </BloomBubble>
    </ScrollView>
  );
}

export function BloomListScreen({
  navigation,
  route,
  over,
}: NativeStackScreenProps<BloomParams, 'BloomList'> & {
  /** Opened over a book, where the stack has no swipe back (1.2). */
  over?: boolean;
}) {
  const rows = useBloom(state => state.rows);
  return (
    <BloomPage over={over} onBack={() => navigation.goBack()}>
      {route.params.list === 'history' ? (
        <History rows={rows} />
      ) : (
        <Ways rows={rows} />
      )}
    </BloomPage>
  );
}

const useStyles = makeStyles((colors, type) => ({
  text: { ...type.bodySerif, color: colors.ink },
  footer: { ...type.footnote, color: colors.faded },
}));
