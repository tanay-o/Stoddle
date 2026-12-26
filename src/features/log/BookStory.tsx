// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A book's story in its book view (1.1, F15): the page you were on over the days of this read, a
 * dot for each sitting, hollow when you said how it felt, with a ribbon over it when you kept a
 * quote. The days you may finish in are a soft band after today. Tap or slide along the line, or
 * step with a screen reader, and the line under it tells that sitting.
 */
import React, { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import {
  GestureDetector,
  useCompetingGestures,
  usePanGesture,
  useTapGesture,
} from 'react-native-gesture-handler';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import { inQuotes } from '../../domain/quotes';
import type { BookRead, LibraryBook } from '../../domain/library';
import type { BookQuote } from '../../domain/quotes';
import {
  bookStory,
  nearestSitting,
  storyAxis,
} from '../../domain/readingStats';
import type {
  BookStory,
  FinishRange,
  NotedSession,
  Sitting,
} from '../../domain/readingStats';
import { FEELING_LABELS } from '../../domain/sessionNotes';
import { localDate } from '../../domain/week';
import { useWaitForEdges } from '../../ui/EdgeSwipe';
import { formatDate, formatMinutes } from '../../ui/format';
import { haptics } from '../../ui/haptics';
import { makeStyles, spacing, tabular, useColors } from '../../ui/theme';
import { Tile } from './BookTiles';
import { Grid } from './StatGrids';

const PLOT_HEIGHT = 140;
/** Room round the line for its dots and ribbons. */
const PAD_X = 10;
const PAD_TOP = 18;
const PAD_BOTTOM = 8;
const DOT = 4;
const CHOSEN_DOT = 6;
/** Past this many sittings, plain ones are left to the line: their dots would run together. */
const MAX_PLAIN_DOTS = 30;
const SLIDE_START = 8;
const LABEL_SCALE = 1.3;

/** "12 Dec · pages 310–352 · 50 min · Gripped". */
function sittingLine(sitting: Sitting, timeZone: string): string {
  const feelings = [...new Set(sitting.feelings)].map(f => FEELING_LABELS[f]);
  return [
    formatDate(localDate(sitting.endedAt, timeZone), false),
    `pages ${sitting.startPage}–${sitting.endPage}`,
    formatMinutes(sitting.minutes),
    ...feelings,
  ].join(' · ');
}

function finishLine({ from, to, openEnded }: FinishRange): string {
  if (openEnded)
    return `At this pace, you'd finish on ${formatDate(from)} or later.`;
  if (from === to)
    return `At this pace, you'd finish around ${formatDate(from)}.`;
  const sameYear = from.slice(0, 4) === to.slice(0, 4);
  return `At this pace, you'd finish between ${formatDate(
    from,
    !sameYear,
  )} and ${formatDate(to)}.`;
}

export function BookStoryCard({
  book,
  sessions,
  quotes,
  reads,
  timeZone,
}: {
  book: LibraryBook;
  /** Every session of this book, with its notes. */
  sessions: NotedSession[];
  /** This book's quotes kept on their own. */
  quotes: BookQuote[];
  /** This book's earlier reads. */
  reads: BookRead[];
  timeZone: string;
}) {
  const styles = useStyles();
  // The time is read along with the sessions, so a redraw doesn't work the story out again.
  const { story, now } = useMemo(() => {
    const at = Date.now();
    return {
      now: at,
      story: bookStory(book, sessions, reads, at, timeZone, quotes),
    };
  }, [book, sessions, quotes, reads, timeZone]);
  if (sessions.length === 0) return null;
  return (
    <Grid
      title="This book's story"
      rows={[
        <View style={styles.flex}>
          <Tile wide>
            {story ? (
              <Story
                story={story}
                status={book.status}
                now={now}
                timeZone={timeZone}
              />
            ) : (
              <>
                <Text style={styles.quiet}>Not enough yet</Text>
                <Text style={styles.small}>
                  Comes after two sessions with this book.
                </Text>
              </>
            )}
          </Tile>
        </View>,
      ]}
    />
  );
}

function Story({
  story,
  status,
  now,
  timeZone,
}: {
  story: BookStory;
  status: LibraryBook['status'];
  now: number;
  timeZone: string;
}) {
  const colors = useColors();
  const styles = useStyles();
  const { line, sittings, pages, finish } = story;
  const [width, setWidth] = useState(0);
  /** The sitting you picked; null stays on the latest. */
  const [picked, setPicked] = useState<number | null>(null);
  const lastIndex = sittings.length - 1;
  const chosen = Math.min(picked ?? lastIndex, lastIndex);
  const sitting = sittings[chosen]!;

  const axis = storyAxis(line, status, finish, now, timeZone);
  const span = axis.to - axis.from;
  const room = Math.max(1, width - 2 * PAD_X);
  const x = (at: number) => PAD_X + ((at - axis.from) / span) * room;
  const y = (page: number) =>
    PLOT_HEIGHT -
    PAD_BOTTOM -
    (page / Math.max(1, pages)) * (PLOT_HEIGHT - PAD_TOP - PAD_BOTTOM);

  function pick(index: number) {
    const next = Math.min(lastIndex, Math.max(0, index));
    if (next === chosen) return;
    haptics.tick();
    setPicked(next);
  }
  const pickAt = (touchX: number) =>
    pick(
      nearestSitting(sittings, axis.from + ((touchX - PAD_X) / room) * span),
    );

  // Sideways slides are the chart's; up and down still scroll the page.
  const edges = useWaitForEdges();
  const slide = usePanGesture({
    requireToFail: edges,
    testID: 'story-slide',
    activeOffsetX: [-SLIDE_START, SLIDE_START],
    failOffsetY: [-SLIDE_START, SLIDE_START],
    onUpdate: event => {
      'worklet';
      scheduleOnRN(pickAt, event.x);
    },
  });
  const tap = useTapGesture({
    testID: 'story-tap',
    onActivate: event => {
      'worklet';
      scheduleOnRN(pickAt, event.x);
    },
  });
  const gesture = useCompetingGestures(slide, tap);

  const told = sittingLine(sitting, timeZone);
  const quotes = sitting.quotes.map(quote => inQuotes(quote));
  const startDay = formatDate(localDate(axis.from, timeZone), false);
  const reading = status === 'reading';
  const lastPage = line[line.length - 1]!.page;
  const anyFeeling = sittings.some(s => s.feelings.length > 0);
  const anyQuote = sittings.some(s => s.quotes.length > 0);

  return (
    <>
      <GestureDetector gesture={gesture}>
        <View
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={`This book's story: ${sittings.length} ${
            sittings.length === 1 ? 'session' : 'sessions'
          } since ${startDay}, page ${lastPage} of ${pages}`}
          accessibilityValue={{ text: [told, ...quotes].join('. ') }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={event =>
            pick(
              chosen + (event.nativeEvent.actionName === 'increment' ? 1 : -1),
            )
          }
        >
          <Text style={styles.axis} maxFontSizeMultiplier={LABEL_SCALE}>
            {`Page ${pages}`}
          </Text>
          <View
            testID="story-plot"
            style={styles.plot}
            onLayout={event => setWidth(event.nativeEvent.layout.width)}
          >
            {width > 0 ? (
              <Svg width={width} height={PLOT_HEIGHT}>
                {axis.band ? (
                  <Rect
                    x={x(axis.band.from)}
                    y={y(pages)}
                    width={Math.max(2, x(axis.band.to) - x(axis.band.from))}
                    height={y(0) - y(pages)}
                    fill={colors.buckramSoft}
                  />
                ) : null}
                {[0, pages].map(page => (
                  <Line
                    key={page}
                    x1={0}
                    x2={width}
                    y1={y(page)}
                    y2={y(page)}
                    stroke={colors.rule}
                    strokeWidth={1}
                  />
                ))}
                <Line
                  x1={x(sitting.endedAt)}
                  x2={x(sitting.endedAt)}
                  y1={y(pages)}
                  y2={y(0)}
                  stroke={colors.faint}
                  strokeWidth={1}
                />
                <Path
                  d={line
                    .map(
                      (p, i) => `${i === 0 ? 'M' : 'L'}${x(p.at)} ${y(p.page)}`,
                    )
                    .join(' ')}
                  stroke={colors.buckram}
                  strokeWidth={2}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  fill="none"
                />
                {sittings.map((s, i) => {
                  const felt = s.feelings.length > 0;
                  const kept = s.quotes.length > 0;
                  if (
                    !felt &&
                    !kept &&
                    i !== chosen &&
                    sittings.length > MAX_PLAIN_DOTS
                  )
                    return null;
                  return (
                    <SittingMark
                      key={i}
                      x={x(s.endedAt)}
                      y={y(s.endPage)}
                      felt={felt}
                      kept={kept}
                      chosen={i === chosen}
                    />
                  );
                })}
              </Svg>
            ) : null}
          </View>
          <View style={styles.days}>
            <Text style={styles.axis} maxFontSizeMultiplier={LABEL_SCALE}>
              {startDay}
            </Text>
            {/* Today sits under its place on the line; the days after it are the band's. */}
            <View
              style={
                axis.band && width > 0
                  ? [styles.today, { left: x(now) - TODAY_WIDTH / 2 }]
                  : null
              }
            >
              <Text
                style={[styles.axis, axis.band && styles.centred]}
                maxFontSizeMultiplier={LABEL_SCALE}
              >
                {reading
                  ? 'Today'
                  : formatDate(localDate(axis.to, timeZone), false)}
              </Text>
            </View>
          </View>
        </View>
      </GestureDetector>

      <View style={styles.told}>
        <Text style={styles.sitting}>{told}</Text>
        {quotes.map((quote, i) => (
          <Text key={i} style={styles.quote} numberOfLines={3}>
            {quote}
          </Text>
        ))}
      </View>
      {finish ? <Text style={styles.small}>{finishLine(finish)}</Text> : null}
      {anyFeeling || anyQuote ? (
        <View style={styles.key}>
          {anyFeeling ? <KeyItem label="How it felt" felt /> : null}
          {anyQuote ? <KeyItem label="Quote" kept /> : null}
        </View>
      ) : null}
    </>
  );
}

const TODAY_WIDTH = 80;

/** One sitting on the line, ringed in the card's colour so it stands clear of it. */
function SittingMark({
  x,
  y,
  felt = false,
  kept = false,
  chosen = false,
}: {
  x: number;
  y: number;
  felt?: boolean;
  kept?: boolean;
  chosen?: boolean;
}) {
  const colors = useColors();
  const r = chosen ? CHOSEN_DOT : DOT;
  const foot = y - r - 3;
  return (
    <>
      {kept ? (
        <Path
          d={`M${x - 3} ${foot - 9}h6v9l-3 -3l-3 3z`}
          fill={colors.buckram}
        />
      ) : null}
      <Circle cx={x} cy={y} r={r + 2} fill={colors.leaf} />
      <Circle
        cx={x}
        cy={y}
        r={felt ? r - 0.5 : r}
        fill={felt ? colors.leaf : colors.buckram}
        stroke={felt ? colors.buckram : undefined}
        strokeWidth={felt ? 2 : 0}
      />
    </>
  );
}

function KeyItem({
  label,
  felt,
  kept,
}: {
  label: string;
  felt?: boolean;
  kept?: boolean;
}) {
  const styles = useStyles();
  return (
    <View style={styles.keyItem}>
      <Svg width={14} height={24}>
        <SittingMark x={7} y={kept ? 18 : 12} felt={felt} kept={kept} />
      </Svg>
      <Text style={styles.small}>{label}</Text>
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  flex: { flex: 1 },
  plot: { height: PLOT_HEIGHT },
  axis: { ...type.caption, ...tabular, color: colors.faded },
  days: { flexDirection: 'row', justifyContent: 'space-between' },
  today: { position: 'absolute', width: TODAY_WIDTH },
  centred: { textAlign: 'center' },
  told: { gap: spacing.xs, marginTop: spacing.xs },
  sitting: { ...type.subhead, color: colors.ink },
  quote: { ...type.bodySerif, color: colors.ink },
  quiet: { ...type.subhead, color: colors.faded },
  small: { ...type.footnote, color: colors.faded },
  key: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.md },
  keyItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
}));
