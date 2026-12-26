// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The goals questions (F22, user-approved drafts 2026-12-26): one to a page, with no dial. The
 * question is at the top, its number in the middle to drag, and a small line at the left that
 * changes with it. Each question is a gem at the foot. At the end Next draws in to a round tick,
 * where the dial is and as big, and the gems move round it. The tick folds them in, and turns into
 * the year when the dial shows it.
 */
import React, { useEffect, useRef, useState } from 'react';
import type { ComponentType, ReactNode } from 'react';
import {
  AccessibilityInfo,
  BackHandler,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import Animated, {
  FadeIn,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  goalEvery,
  goalLine,
  goalNumbers,
  goalQuestion,
  goalStart,
  goalUnit,
} from '../../domain/goalQuestions';
import { GOAL_KINDS, hasGoals, shortYear } from '../../domain/goals';
import type { GoalKind, Goals } from '../../domain/goals';
import { EdgeBack } from '../../ui/EdgeSwipe';
import { BackBar } from '../../ui/BackButton';
import { CentreWipe } from '../../ui/CentreWipe';
import { dialBottom } from '../../ui/dialInset';
import { haptics } from '../../ui/haptics';
import { CheckIcon, ClockIcon, DaysIcon, QuillIcon } from '../../ui/icons';
import type { IconProps } from '../../ui/icons';
import { duration, ease, spring } from '../../ui/motion';
import { NumberWheel } from '../../ui/NumberWheel';
import { LogTabIcon } from '../../ui/TabIcons';
import { makeStyles, sizes, spacing, useColors } from '../../ui/theme';

const BooksIcon = (props: IconProps) => (
  <LogTabIcon {...props} focused={false} play={0} />
);
const ICONS: Record<GoalKind, ComponentType<IconProps>> = {
  books: BooksIcon,
  authors: QuillIcon,
  days: DaysIcon,
  minutes: ClockIcon,
};

const GEM = 48;
const GEM_GAP = 14;
/** The gems round the tick: how far out, and how far apart in degrees. */
const ARC = { radius: 88, apart: 48 };
/** Each gem leaves a little after the one before. */
const STAGGER_MS = 50;
/** The gems fold in and the tick turns, before the page goes. */
export const FOLD_MS = 620;
const LINE_WIDTH = 94;

const MOVE = {
  duration: 500,
  easing: ease.out,
  reduceMotion: ReduceMotion.Never,
};
const TURN = { ...MOVE, easing: ease.inOut };

export function GoalsFlow({
  year,
  initial,
  turnsInto: yearAfter = null,
  steps,
  onDone,
  onLeave,
}: {
  /** The year the goals are for. */
  year: number;
  initial: Goals;
  /** The year the tick turns into as it folds, when the dial shows it: only with no goal set. */
  turnsInto?: number | null;
  /**
   * Setup's row of steps, in place of the questions' own gems. Setup goes on after the last answer:
   * no tick, no gems to fold in.
   */
  steps?: ReactNode;
  /** The tick: the goals as answered. Called once the gems have folded in. */
  onDone: (goals: Goals) => void;
  /** Back from the first question: nothing is kept. */
  onLeave: () => void;
}) {
  const colors = useColors();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const still = useReducedMotion();
  const [step, setStep] = useState(0);
  const [goals, setGoals] = useState<Goals>(initial);
  /** The number each question shows, kept as the reader goes back and forth. */
  const [numbers, setNumbers] = useState<Record<GoalKind, number>>(() => ({
    books: initial.books ?? goalStart('books'),
    authors: initial.authors ?? goalStart('authors'),
    days: initial.days ?? goalStart('days'),
    minutes: initial.minutes ?? goalStart('minutes'),
  }));
  const [folding, setFolding] = useState(false);
  const turnsInto = hasGoals(goals) ? null : yearAfter;
  const kind = GOAL_KINDS[step] as GoalKind | undefined;
  const ended = kind === undefined;
  const end = useSharedValue(0);
  const turned = useSharedValue(0);

  useEffect(() => {
    const to = ended ? 1 : 0;
    end.value = still ? to : withTiming(to, MOVE);
  }, [ended, end, still]);

  const title = kind
    ? goalQuestion(kind, year)
    : hasGoals(goals)
    ? `That is ${year}, then.`
    : 'No goals, then.';
  // The page changes in place, so a screen reader is told what it says now.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) first.current = false;
    else AccessibilityInfo.announceForAccessibility(title);
  }, [title]);

  const answer = (value: number | null) => {
    if (!kind) return;
    haptics.choose();
    const answered = { ...goals, [kind]: value };
    setGoals(answered);
    if (steps && step === GOAL_KINDS.length - 1) onDone(answered);
    else setStep(step + 1);
  };
  const back = () => {
    if (folding) return;
    if (step === 0) onLeave();
    else setStep(step - 1);
  };
  const backRef = useRef(back);
  backRef.current = back;
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      backRef.current();
      return true;
    });
    return () => sub.remove();
  }, []);

  const done = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (done.current) clearTimeout(done.current);
    },
    [],
  );
  const finish = () => {
    if (folding) return;
    haptics.logged();
    setFolding(true);
    if (still) {
      onDone(goals);
      return;
    }
    if (turnsInto !== null) turned.value = withTiming(1, TURN);
    done.current = setTimeout(() => onDone(goals), FOLD_MS);
  };

  const bottom = dialBottom(insets.bottom);
  const dial = sizes.dial;
  const nextBottom = bottom + spacing.xl;
  const wide = width - spacing.lg * 2;
  const nextStyle = useAnimatedStyle(() => {
    const t = end.value;
    const mix = (a: number, b: number) => a + (b - a) * t;
    return {
      left: mix((width - wide) / 2, (width - dial) / 2),
      width: mix(wide, dial),
      height: mix(sizes.button, dial),
      bottom: mix(nextBottom, bottom),
      borderRadius: mix(sizes.button, dial) / 2,
    };
  });
  const wordStyle = useAnimatedStyle(() => ({
    opacity: Math.max(0, 1 - end.value * 2),
  }));
  const tickStyle = useAnimatedStyle(() => ({
    opacity: Math.max(0, end.value * 2 - 1),
    transform: [{ scale: 0.6 + 0.4 * end.value }],
  }));

  const rowWidth = GOAL_KINDS.length * GEM + (GOAL_KINDS.length - 1) * GEM_GAP;
  const gemsBottom = nextBottom + sizes.button + spacing.md;
  const foot = gemsBottom + GEM + spacing.md;

  return (
    <EdgeBack
      style={styles.page}
      testID="goals-flow"
      onBack={back}
      disabled={folding}
      after="return"
      accessibilityViewIsModal
      onAccessibilityEscape={back}
    >
      <BackBar top={insets.top} onPress={back} disabled={folding} />
      <Text
        style={styles.title}
        accessibilityRole="header"
        maxFontSizeMultiplier={1.4}
      >
        {title}
      </Text>
      <View style={[styles.middle, { marginBottom: foot }]}>
        {kind ? (
          <View key={kind} style={styles.wheelRow}>
            <View style={styles.lineRoom} pointerEvents="none">
              <Animated.Text
                key={goalLine(kind, numbers[kind])}
                entering={still ? undefined : FadeIn.duration(duration.quick)}
                style={styles.line}
                maxFontSizeMultiplier={1.3}
              >
                {goalLine(kind, numbers[kind])}
              </Animated.Text>
            </View>
            <NumberWheel
              values={goalNumbers(kind, initial[kind])}
              initial={numbers[kind]}
              every={goalEvery(kind)}
              label={title}
              format={n =>
                `${n} ${goalUnit(kind, n, year)}. ${goalLine(kind, n)}`
              }
              onChange={n => setNumbers(all => ({ ...all, [kind]: n }))}
              testID={`goals-${kind}`}
            />
          </View>
        ) : (
          <ScrollView
            contentContainerStyle={styles.results}
            showsVerticalScrollIndicator={false}
          >
            {GOAL_KINDS.map(each =>
              goals[each] === null ? null : (
                <View key={each} style={styles.result} accessible>
                  <Text style={styles.resultNumber} allowFontScaling={false}>
                    {goals[each]}
                  </Text>
                  <Text style={styles.resultUnit}>
                    {goalUnit(each, goals[each]!, year)}
                  </Text>
                </View>
              ),
            )}
            <Text style={styles.last}>
              {hasGoals(goals)
                ? 'The bookmark has been notified.'
                : 'Quite right. The books will still be here.'}
            </Text>
          </ScrollView>
        )}
      </View>

      {steps ? (
        <View style={[styles.setup, { bottom: gemsBottom }]}>{steps}</View>
      ) : null}
      {ended || steps ? null : (
        // Only as big as the row, so a finger exploring the page still finds what is above it.
        <View
          accessible
          accessibilityLabel={`Question ${step + 1} of ${GOAL_KINDS.length}`}
          pointerEvents="none"
          style={[
            styles.steps,
            {
              left: (width - rowWidth) / 2,
              width: rowWidth,
              bottom: gemsBottom,
            },
          ]}
        />
      )}
      <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
        {(steps ? [] : GOAL_KINDS).map((each, i) => (
          <Gem
            key={each}
            icon={ICONS[each]}
            index={i}
            label={`Back to: ${goalQuestion(each, year)}`}
            onPress={
              i < step && !folding
                ? () => {
                    haptics.choose();
                    setStep(i);
                  }
                : undefined
            }
            state={
              ended ? 'arc' : i < step ? 'done' : i === step ? 'now' : 'next'
            }
            folding={folding}
            still={still}
            row={{
              x: (width - rowWidth) / 2 + i * (GEM + GEM_GAP),
              bottom: gemsBottom,
            }}
            centre={{ x: width / 2, bottom: bottom + dial / 2 }}
          />
        ))}
      </View>

      <Animated.View style={[styles.next, nextStyle]}>
        <Pressable
          testID="goals-next"
          accessibilityRole="button"
          accessibilityLabel={ended ? 'Done' : 'Next'}
          onPress={() => (kind ? answer(numbers[kind]) : finish())}
          style={({ pressed }) => [styles.press, pressed && styles.pressed]}
        >
          <Animated.Text
            style={[styles.nextWord, wordStyle]}
            numberOfLines={1}
            maxFontSizeMultiplier={1.4}
          >
            Next
          </Animated.Text>
          <Animated.View style={[styles.tick, tickStyle]}>
            <CheckIcon
              color={colors.onAccent}
              size={sizes.dialIcon + spacing.xs}
              strokeWidth={2.6}
            />
          </Animated.View>
        </Pressable>
      </Animated.View>
      {folding && turnsInto !== null ? (
        <View
          pointerEvents="none"
          style={[styles.turn, { left: (width - dial) / 2, bottom }]}
        >
          <CentreWipe open={turned} width={dial} height={dial}>
            <View style={styles.yearDisc}>
              <Text style={styles.year} allowFontScaling={false}>
                {shortYear(turnsInto)}
              </Text>
            </View>
          </CentreWipe>
        </View>
      ) : null}
      {kind ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => answer(null)}
          style={[
            styles.skip,
            { bottom: nextBottom - sizes.minTap - spacing.xs },
          ]}
        >
          <Text style={styles.skipText} maxFontSizeMultiplier={1.4}>
            Skip this one
          </Text>
        </Pressable>
      ) : null}
    </EdgeBack>
  );
}

type GemState = 'next' | 'now' | 'done' | 'arc';

/** One question's gem: always a circle of its own, in the row and then round the tick. */
function Gem({
  icon: IconOf,
  index,
  label,
  onPress,
  state,
  folding,
  still,
  row,
  centre,
}: {
  icon: ComponentType<IconProps>;
  index: number;
  label: string;
  /** Goes back to its question; only once that is answered. */
  onPress?: () => void;
  state: GemState;
  folding: boolean;
  still: boolean;
  /** Its left edge and bottom in the row. */
  row: { x: number; bottom: number };
  /** The tick's centre. */
  centre: { x: number; bottom: number };
}) {
  const colors = useColors();
  const styles = useStyles();
  const out = useSharedValue(state === 'arc' ? 1 : 0);
  const fold: SharedValue<number> = useSharedValue(0);
  const arc = state === 'arc';
  useEffect(() => {
    const to = arc ? 1 : 0;
    out.value = still
      ? to
      : withDelay(
          index * STAGGER_MS,
          withSpring(to, spring.glide),
          ReduceMotion.Never,
        );
  }, [arc, index, out, still]);
  useEffect(() => {
    fold.value = folding && !still ? withTiming(1, MOVE) : 0;
  }, [folding, fold, still]);

  const angle =
    ((index - (GOAL_KINDS.length - 1) / 2) * ARC.apart * Math.PI) / 180;
  const toX = centre.x + Math.sin(angle) * ARC.radius - GEM / 2 - row.x;
  // Up is negative on screen, and the places are measured from the bottom.
  const toY =
    row.bottom - (centre.bottom + Math.cos(angle) * ARC.radius - GEM / 2);
  const inX = centre.x - GEM / 2 - row.x;
  const inY = row.bottom - (centre.bottom - GEM / 2);
  const place = useAnimatedStyle(() => {
    const f = fold.value;
    return {
      opacity: 1 - f,
      transform: [
        { translateX: toX * out.value + (inX - toX) * f },
        { translateY: toY * out.value + (inY - toY) * f },
        { scale: 1 - 0.6 * f },
      ],
    };
  });
  const tint =
    state === 'done'
      ? colors.onAccent
      : state === 'next'
      ? colors.faded
      : colors.buckram;
  return (
    <Animated.View
      testID={`goals-gem-${index}`}
      pointerEvents={onPress ? 'auto' : 'none'}
      style={[
        styles.gem,
        state === 'done' && styles.gemDone,
        state === 'now' && styles.gemNow,
        { left: row.x, bottom: row.bottom },
        place,
      ]}
    >
      <Pressable
        accessible={!!onPress}
        accessibilityRole="button"
        accessibilityLabel={label}
        disabled={!onPress}
        onPress={onPress}
        style={styles.gemPress}
      >
        <IconOf color={tint} size={sizes.rowIcon} />
      </Pressable>
    </Animated.View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  page: { flex: 1, backgroundColor: colors.paper },
  title: {
    ...type.ceremony,
    lineHeight: 40,
    color: colors.ink,
    textAlign: 'center',
    marginTop: spacing.md,
    marginHorizontal: spacing.lg,
    // Two lines, so the number stays where it is from one question to the next.
    minHeight: 80,
  },
  middle: { flex: 1 },
  wheelRow: { flex: 1, flexDirection: 'row' },
  lineRoom: {
    width: LINE_WIDTH + spacing.md,
    paddingLeft: spacing.md,
    justifyContent: 'center',
  },
  line: { ...type.caption, color: colors.faded },
  results: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  result: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth * 2,
    borderBottomColor: colors.rule,
  },
  resultNumber: {
    ...type.goalResult,
    color: colors.buckram,
    minWidth: 104,
    textAlign: 'right',
  },
  resultUnit: { ...type.body, color: colors.ink, flex: 1 },
  last: {
    ...type.caption,
    color: colors.faded,
    textAlign: 'center',
    marginTop: spacing.md,
  },
  steps: { position: 'absolute', height: GEM },
  setup: { position: 'absolute', left: 0, right: 0 },
  gem: {
    position: 'absolute',
    width: GEM,
    height: GEM,
    borderRadius: GEM / 2,
    borderWidth: 1.5,
    borderColor: colors.rule,
    backgroundColor: colors.leaf,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gemNow: { borderWidth: 2, borderColor: colors.gilt },
  gemPress: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gemDone: { backgroundColor: colors.buckram, borderColor: colors.buckram },
  next: {
    position: 'absolute',
    overflow: 'hidden',
    backgroundColor: colors.buckram,
  },
  press: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.8 },
  nextWord: { ...type.headline, color: colors.onAccent },
  tick: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  turn: { position: 'absolute', width: sizes.dial, height: sizes.dial },
  yearDisc: {
    width: sizes.dial,
    height: sizes.dial,
    borderRadius: sizes.dial / 2,
    backgroundColor: colors.buckram,
    alignItems: 'center',
    justifyContent: 'center',
  },
  year: { ...type.yearDial, color: colors.onAccent },
  skip: {
    position: 'absolute',
    alignSelf: 'center',
    minHeight: sizes.minTap,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  skipText: { ...type.body, color: colors.faded },
}));
