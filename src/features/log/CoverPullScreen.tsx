// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The cover pull (0.10.0), opened from the sealed card in the book view. Everything else falls
 * away: the card flies from its place to the middle of the screen, then fans out into up to five
 * sealed edition posters and the team's poster (`PosterPicker`). The poster tapped is opened: Bloom
 * is spent and its cover fetched (`useUnlocks.unlock`, as the Internet setting allows), the card
 * charges and opens to the cover with the rarity stamp and confetti (`UnlockReveal`), then the cover can be
 * admired (`CoverAdmire`) and worn or kept. A failed opening says why and spends nothing.
 */
import React, { useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { bindingForTitle } from '../../domain/bindings';
import { unlockConfetti } from '../../domain/celebrations';
import { pullChoices, readNumberOf } from '../../domain/unlocks';
import type { PullChoice, Tier } from '../../domain/unlocks';
import { useAppearance } from '../../stores/appearance';
import { useLibrary } from '../../stores/library';
import { useUnlocks } from '../../stores/unlocks';
import { Confetti } from '../../ui/Confetti';
import { Foil } from '../../ui/Foil';
import { haptics } from '../../ui/haptics';
import { motionTiming } from '../../ui/motion';
import { makeStyles, radius, spacing, useColors } from '../../ui/theme';
import { meshErrorText } from '../meshErrorText';
import {
  LOOKUPS_OFF_UNLOCK,
  UNLOCK_CONSENT,
  UNLOCK_FAILED,
  confirmLookup,
  explainLookupsOff,
  useLookupConsent,
} from '../lookupConsent';
import { CoverAdmire } from './CoverAdmire';
import { CARD } from './LockedCard';
import type { LogParams } from './LogNavigator';
import { PosterPicker, posterFacts } from './PosterPicker';
import { UnlockReveal } from './UnlockReveal';

type Props = NativeStackScreenProps<LogParams, 'CoverPull'>;

type Stage =
  | { kind: 'arrive' }
  | { kind: 'pick' }
  | { kind: 'opening'; choice: Extract<PullChoice, { kind: 'edition' }> }
  | {
      kind: 'reveal';
      choice: Extract<PullChoice, { kind: 'edition' }>;
      tier: Tier;
      image: string;
    }
  | {
      kind: 'admire';
      choice: Extract<PullChoice, { kind: 'edition' }>;
      tier: Tier;
      image: string;
    };

export function CoverPullScreen({ route, navigation }: Props) {
  const { id, from } = route.params;
  const styles = useStyles();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const consent = useLookupConsent();
  const book = useLibrary(state => state.books.find(b => b.id === id));
  const cover = useLibrary(state => state.covers[id]);
  const editions = useUnlocks(state => state.editions[id]);
  const unlocks = useUnlocks(state => state.unlocks);
  const celebrations = useAppearance(state => state.celebrations);
  const [stage, setStage] = useState<Stage>({ kind: 'arrive' });
  const [note, setNote] = useState<string | null>(null);
  const [confetti, setConfetti] = useState({
    burst: 0,
    pieces: 0,
    gilt: false,
  });

  /** Drawn once when the pull opens, so the posters and their rarities hold still. */
  const [choices] = useState<PullChoice[]>(() => {
    const done = new Set(
      unlocks.filter(u => u.bookId === id).map(u => u.coverId),
    );
    return pullChoices(
      (editions ?? []).filter(e => !done.has(e.coverId)),
      Math.random,
    );
  });

  // The page fades in over the book view while the card flies from its place to the middle.
  const page = useSharedValue(0);
  const fly = useSharedValue(reduceMotion || !from ? 1 : 0);
  const picker = useSharedValue(0);
  const centreX = window.width / 2 - CARD.width / 2;
  const centreY = window.height / 2 - CARD.height / 2;
  useEffect(() => {
    page.value = withTiming(1, motionTiming('quick', 'out', reduceMotion));
    fly.value = withTiming(1, motionTiming('standard', 'inOut', reduceMotion));
    const toPick = setTimeout(
      () => setStage(s => (s.kind === 'arrive' ? { kind: 'pick' } : s)),
      reduceMotion ? 0 : 380,
    );
    picker.value = withDelay(
      reduceMotion ? 0 : 380,
      withTiming(1, motionTiming('standard', 'out', reduceMotion)),
    );
    return () => clearTimeout(toPick);
  }, [page, fly, picker, reduceMotion]);

  const pageStyle = useAnimatedStyle(() => ({ opacity: page.value }));
  const cardStyle = useAnimatedStyle(() => {
    const sx = from ? from.x + from.width / 2 - CARD.width / 2 : centreX;
    const sy = from ? from.y + from.height / 2 - CARD.height / 2 : centreY;
    const s = from ? from.width / CARD.width : 1;
    return {
      opacity: 1 - picker.value,
      transform: [
        { translateX: sx + (centreX - sx) * fly.value },
        { translateY: sy + (centreY - sy) * fly.value },
        { scale: s + (1 - s) * fly.value },
      ],
    };
  });
  const pickerStyle = useAnimatedStyle(() => ({
    opacity: picker.value,
    transform: [{ scale: 0.9 + 0.1 * picker.value }],
  }));

  const binding = book
    ? book.binding ?? bindingForTitle(book.title)
    : 'buckram';

  async function open(choice: Extract<PullChoice, { kind: 'edition' }>) {
    if (!book) return;
    setNote(null);
    if (consent.choice === 'never') {
      setNote(LOOKUPS_OFF_UNLOCK);
      explainLookupsOff();
      return;
    }
    if (!(await confirmLookup(consent, UNLOCK_CONSENT))) return;
    setStage({ kind: 'opening', choice });
    let result: Awaited<
      ReturnType<ReturnType<typeof useUnlocks.getState>['unlock']>
    >;
    try {
      result = await useUnlocks.getState().unlock(
        id,
        choice.coverId,
        // The poster's own draw, so it opens as the rarity it showed.
        () => choice.roll,
        undefined,
        readNumberOf(id, useLibrary.getState().reads),
      );
    } catch {
      haptics.notEnough();
      setNote('Unable to open this cover. Try again.');
      setStage({ kind: 'pick' });
      return;
    }
    if (result.ok) {
      // A book on its binding now wears this cover (2026-12-15): Shelf shows it at once.
      useLibrary
        .getState()
        .refresh()
        .catch(error => console.warn('[covers]', error));
      setStage({
        kind: 'reveal',
        choice,
        tier: result.tier,
        image: result.image,
      });
    } else {
      haptics.notEnough();
      setNote(UNLOCK_FAILED[result.reason]);
      setStage({ kind: 'pick' });
    }
  }

  async function wear(image: string) {
    if (!book) return;
    try {
      if (cover) await useUnlocks.getState().keepWorn(id, cover);
      await useLibrary.getState().editBook(
        id,
        {
          title: book.title,
          author: book.author,
          totalPages: book.totalPages,
          binding: book.binding,
        },
        image,
      );
      navigation.goBack();
    } catch (e) {
      setNote(meshErrorText(e));
    }
  }

  const facts = useMemo(
    () =>
      stage.kind === 'admire'
        ? posterFacts(stage.choice)
            .filter(
              f =>
                f.label !== 'Rarity' && f.label !== 'ISBN' && f.value !== '—',
            )
            .map(f => (f.label === 'Pages' ? `${f.value} pages` : f.value))
        : [],
    [stage],
  );

  if (!book) return null;
  return (
    <View style={styles.root} testID="cover-pull">
      <Animated.View
        style={[StyleSheet.absoluteFill, styles.page, pageStyle]}
        pointerEvents="none"
      />
      {stage.kind === 'arrive' && (
        <Animated.View style={[styles.flyer, cardStyle]} pointerEvents="none">
          <Foil width={CARD.width} height={CARD.height} rx={radius.fore} />
        </Animated.View>
      )}

      {(stage.kind === 'pick' || stage.kind === 'opening') && (
        <Animated.View
          style={[
            styles.centre,
            { paddingTop: insets.top, paddingBottom: insets.bottom },
            pickerStyle,
          ]}
          pointerEvents={stage.kind === 'opening' ? 'none' : 'auto'}
        >
          <Text style={styles.title} accessibilityRole="header">
            Choose a cover
          </Text>
          <Text style={styles.subtitle} numberOfLines={1}>
            {book.title}
          </Text>
          <PosterPicker
            choices={choices}
            onPick={c => open(c).catch(() => {})}
          />
          {stage.kind === 'opening' ? (
            <Text style={styles.note}>Opening…</Text>
          ) : note ? (
            <Text
              style={[styles.note, { color: colors.danger }]}
              accessibilityLiveRegion="polite"
            >
              {note}
            </Text>
          ) : null}
        </Animated.View>
      )}

      {stage.kind === 'reveal' && (
        <View style={styles.centre}>
          <UnlockReveal
            foil
            tier={stage.tier}
            image={stage.image}
            title={book.title}
            binding={binding}
            onStamp={tier => {
              const size = unlockConfetti(tier);
              if (size && celebrations)
                setConfetti(c => ({ burst: c.burst + 1, ...size }));
            }}
            onRevealed={() =>
              setStage(s =>
                s.kind === 'reveal' ? { ...s, kind: 'admire' } : s,
              )
            }
          />
        </View>
      )}

      {stage.kind === 'admire' && (
        <CoverAdmire
          image={stage.image}
          title={book.title}
          binding={binding}
          tier={stage.tier}
          facts={facts}
          onUse={() => {
            wear(stage.image).catch(() => {});
          }}
          onKeep={() => navigation.goBack()}
        />
      )}

      {stage.kind !== 'admire' && stage.kind !== 'reveal' && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close"
          hitSlop={12}
          onPress={() => navigation.goBack()}
          style={[styles.close, { top: insets.top + spacing.sm }]}
        >
          <Text style={styles.closeText}>Close</Text>
        </Pressable>
      )}
      <Confetti
        burst={confetti.burst}
        pieces={confetti.pieces}
        gilt={confetti.gilt}
      />
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  root: { flex: 1 },
  page: { backgroundColor: colors.paper },
  flyer: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: CARD.width,
    height: CARD.height,
    borderRadius: radius.fore,
    overflow: 'hidden',
  },
  centre: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  title: { ...type.title1, color: colors.ink },
  subtitle: {
    ...type.subhead,
    color: colors.faded,
    paddingHorizontal: spacing.xl,
  },
  note: {
    ...type.footnote,
    color: colors.faded,
    textAlign: 'center',
    paddingHorizontal: spacing.xl,
  },
  close: { position: 'absolute', right: spacing.md },
  closeText: { ...type.body, color: colors.buckram },
}));
