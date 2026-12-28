// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The days you read (1.1, F16): a month, Monday first, with the days you read filled in and your
 * streak beside its name. The arrows or a sideways swipe go to earlier months, back to the first
 * one with reading and never past this one. A tap on a day shows its books under the month.
 */
import React, { useMemo, useState } from 'react';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { bindingForTitle } from '../../domain/bindings';
import { readingTotals } from '../../domain/library';
import type { LibraryBook } from '../../domain/library';
import {
  firstMonth,
  monthOf,
  monthWeeks,
  readingDays,
  shiftMonth,
} from '../../domain/readingCalendar';
import { localDate } from '../../domain/week';
import type { LibrarySession } from '../../stores/library';
import { deviceTimeZone } from '../../stores/stats';
import { edgeRefs, useWaitForEdges } from '../../ui/EdgeSwipe';
import { dateFromIso, formatMinutes } from '../../ui/format';
import { haptics } from '../../ui/haptics';
import { ChevronRightIcon } from '../../ui/icons';
import { duration } from '../../ui/motion';
import {
  makeStyles,
  radius,
  sizes,
  spacing,
  tabular,
  useColors,
} from '../../ui/theme';
import { MyCover } from '../MyCover';
import { holdBook } from '../holdBook';

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const DISC = 34;
/** The ring round the chosen day, and the gap inside it. */
const RING = 2;
/** Days grow with the text only this far, so seven still fit across. */
const DAY_GROWTH = 1.25;
/** And the month only this far, so its name isn't broken between the arrows. */
const MONTH_GROWTH = 1.8;
/** From this text size the streak goes under the month. */
const STACK_FROM = 1.6;
const SWIPE = 40;

const pagesText = (pages: number) =>
  pages === 1 ? '1 page' : `${pages} pages`;
const monthName = (month: string) =>
  dateFromIso(`${month}-01`).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  });
const dayName = (date: string) =>
  dateFromIso(date).toLocaleDateString(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

export function ReadingCalendar({
  books,
  sessions,
  covers,
  onBook,
}: {
  books: LibraryBook[];
  sessions: LibrarySession[];
  covers: Record<string, string>;
  onBook: (id: string) => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const reduceMotion = useReducedMotion();
  const stacked = useWindowDimensions().fontScale >= STACK_FROM;
  const timeZone = deviceTimeZone();
  const today = localDate(Date.now(), timeZone);
  const { days, streak } = useMemo(
    () => ({
      days: readingDays(sessions, timeZone),
      streak: readingTotals(sessions, Date.now(), timeZone).streak,
    }),
    // `today`: past midnight the streak is counted again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sessions, timeZone, today],
  );
  const thisMonth = monthOf(today);
  const [month, setMonth] = useState(thisMonth);
  // Today starts open when there is reading on it.
  const [chosen, setChosen] = useState<string | null>(
    days.has(today) ? today : null,
  );
  const earliest = firstMonth(days, today);
  const canGoBack = month > earliest;
  const canGoOn = month < thisMonth;

  function go(by: -1 | 1) {
    if (by < 0 ? !canGoBack : !canGoOn) return;
    haptics.tick();
    setMonth(shiftMonth(month, by));
    setChosen(null);
  }

  const edges = useWaitForEdges();
  const swipe = Gesture.Pan()
    .requireExternalGestureToFail(...edgeRefs(edges))
    .activeOffsetX([-20, 20])
    .failOffsetY([-12, 12])
    .onEnd(event => {
      'worklet';
      if (Math.abs(event.translationX) >= SWIPE)
        scheduleOnRN(go, event.translationX > 0 ? -1 : 1);
    });

  const read = chosen === null ? undefined : days.get(chosen);
  const streakText = streak === 1 ? '1 day' : `${streak} days`;

  return (
    <View style={styles.card} testID="reading-calendar">
      <View style={[styles.top, stacked && styles.topStacked]}>
        <View style={styles.month}>
          <Arrow
            label="Earlier month"
            back
            disabled={!canGoBack}
            onPress={() => go(-1)}
          />
          <Text
            style={styles.monthName}
            maxFontSizeMultiplier={MONTH_GROWTH}
            accessibilityRole="header"
            accessibilityLiveRegion="polite"
          >
            {monthName(month)}
          </Text>
          <Arrow
            label="Later month"
            disabled={!canGoOn}
            onPress={() => go(1)}
          />
        </View>
        <View
          accessible
          accessibilityLabel={`Streak: ${streakText}`}
          style={stacked ? styles.streakStacked : styles.streak}
        >
          <Text style={styles.streakValue}>{streakText}</Text>
          <Text style={styles.streakLabel}>Streak</Text>
        </View>
      </View>

      <GestureDetector gesture={swipe}>
        <Animated.View
          key={month}
          entering={reduceMotion ? undefined : FadeIn.duration(duration.quick)}
        >
          <View
            style={styles.week}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            {WEEKDAYS.map((letter, i) => (
              <Text
                key={i}
                style={styles.weekday}
                maxFontSizeMultiplier={DAY_GROWTH}
              >
                {letter}
              </Text>
            ))}
          </View>
          {monthWeeks(month).map((week, i) => (
            <View key={i} style={styles.week}>
              {week.map((date, at) => {
                if (date === null) return <View key={at} style={styles.cell} />;
                const day = days.get(date);
                const later = date > today;
                return (
                  <Pressable
                    key={date}
                    testID={`day-${date}`}
                    accessibilityRole="button"
                    accessibilityLabel={`${dayName(date)}${
                      date === today ? ', today' : ''
                    }, ${
                      day ? `${formatMinutes(day.minutes)} read` : 'no reading'
                    }`}
                    accessibilityState={{
                      disabled: later,
                      selected: date === chosen,
                    }}
                    accessibilityElementsHidden={later}
                    importantForAccessibility={
                      later ? 'no-hide-descendants' : 'auto'
                    }
                    disabled={later}
                    onPress={() => {
                      haptics.choose();
                      setChosen(date === chosen ? null : date);
                    }}
                    style={styles.cell}
                  >
                    <View
                      style={[
                        styles.ring,
                        date === chosen && styles.ringChosen,
                      ]}
                    >
                      <View
                        style={[
                          styles.disc,
                          day && styles.discRead,
                          date === today && !day && styles.discToday,
                        ]}
                      >
                        <Text
                          maxFontSizeMultiplier={DAY_GROWTH}
                          style={[
                            styles.day,
                            later && styles.dayLater,
                            day && styles.dayRead,
                          ]}
                        >
                          {Number(date.slice(8))}
                        </Text>
                      </View>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </Animated.View>
      </GestureDetector>

      {chosen !== null && (
        <View style={styles.detail} accessibilityLiveRegion="polite">
          <View style={styles.detailTop}>
            <Text style={styles.detailName}>{dayName(chosen)}</Text>
            {read && (
              <Text style={styles.quiet}>{formatMinutes(read.minutes)}</Text>
            )}
          </View>
          {!read && <Text style={styles.note}>No reading that day.</Text>}
          {read?.books.map(({ bookId, pages, minutes }) => {
            const book = books.find(b => b.id === bookId);
            if (!book) return null;
            const line = `${pagesText(pages)}, ${formatMinutes(minutes)}`;
            return (
              <Pressable
                key={bookId}
                accessibilityRole="button"
                accessibilityLabel={`${book.title}, ${line}`}
                onPress={() => onBook(bookId)}
                {...holdBook(bookId)}
                style={({ pressed }) => [
                  styles.book,
                  pressed && styles.pressed,
                ]}
              >
                <MyCover
                  bookId={bookId}
                  binding={book.binding ?? bindingForTitle(book.title)}
                  size="row"
                  image={covers[bookId]}
                />
                <View style={styles.bookText}>
                  <Text
                    style={styles.bookTitle}
                    numberOfLines={stacked ? undefined : 2}
                  >
                    {book.title}
                  </Text>
                  <Text style={styles.note}>{line}</Text>
                </View>
                {/* Large titles need its room. */}
                {!stacked && (
                  <ChevronRightIcon color={colors.faint} size={18} />
                )}
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

function Arrow({
  label,
  back,
  disabled,
  onPress,
}: {
  label: string;
  back?: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.arrow, back && styles.arrowBack]}
    >
      <ChevronRightIcon
        color={disabled ? colors.faint : colors.buckram}
        size={20}
      />
    </Pressable>
  );
}

const useStyles = makeStyles((colors, type, fonts) => ({
  pressed: { backgroundColor: colors.pressed },
  card: {
    marginHorizontal: spacing.md,
    paddingHorizontal: spacing.row,
    paddingTop: spacing.sm,
    paddingBottom: spacing.row,
    borderRadius: radius.md,
    backgroundColor: colors.leaf,
  },
  top: { flexDirection: 'row', alignItems: 'center' },
  topStacked: { flexDirection: 'column', alignItems: 'flex-start' },
  month: { flexDirection: 'row', alignItems: 'center', flexShrink: 1 },
  monthName: { ...type.headline, color: colors.ink, flexShrink: 1 },
  arrow: {
    width: sizes.minTap,
    height: sizes.minTap,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrowBack: { transform: [{ rotate: '180deg' }], marginLeft: -spacing.sm },
  streak: {
    marginLeft: 'auto',
    alignItems: 'flex-end',
    paddingRight: spacing.xs,
  },
  streakStacked: { paddingHorizontal: spacing.xs, paddingBottom: spacing.sm },
  streakValue: { ...type.headline, ...tabular, color: colors.ink },
  streakLabel: { ...type.caption, color: colors.faded },
  week: { flexDirection: 'row' },
  weekday: {
    ...type.caption,
    flex: 1,
    color: colors.faded,
    textAlign: 'center',
  },
  cell: {
    flex: 1,
    height: sizes.minTap,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    padding: RING,
    borderWidth: RING,
    borderRadius: DISC,
    borderColor: colors.none,
  },
  ringChosen: { borderColor: colors.ink },
  disc: {
    width: DISC,
    height: DISC,
    borderRadius: DISC / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  discRead: { backgroundColor: colors.buckram },
  discToday: { borderWidth: 1.5, borderColor: colors.buckram },
  day: { ...type.subhead, ...tabular, color: colors.ink },
  dayLater: { color: colors.faint },
  // Heavier as well as filled, so it doesn't rest on colour alone.
  dayRead: { color: colors.onAccent, fontFamily: fonts.semiBold },
  detail: {
    gap: spacing.row,
    marginTop: spacing.sm,
    marginHorizontal: spacing.xs,
    paddingTop: spacing.row,
    borderTopWidth: 1,
    borderTopColor: colors.rule,
  },
  detailTop: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    columnGap: spacing.sm,
  },
  detailName: {
    ...type.subhead,
    color: colors.ink,
    fontFamily: fonts.semiBold,
  },
  quiet: { ...type.subhead, color: colors.faded },
  note: { ...type.footnote, color: colors.faded },
  book: { flexDirection: 'row', alignItems: 'center', gap: spacing.row },
  bookText: { flex: 1 },
  bookTitle: { ...type.body, color: colors.ink },
}));
