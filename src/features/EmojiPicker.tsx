// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The profile emoji picker, the same in Picture, Edit profile and onboarding (1.1): initials where
 * offered, the ten, the reader's own, and a plus. The plus opens a field in place that takes one
 * emoji or up to three letters; it joins the others and is picked at once.
 */
import React, { useEffect, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';

import type { BindingName } from '../domain/bindings';
import { singleEmoji } from '../domain/emoji';
import { cleanLetters } from '../domain/letters';
import {
  SYMBOLS,
  asLetters,
  emojiLabel,
  isSymbolName,
  lettersOf,
  toSymbol,
} from '../domain/profile';
import type { ProfileSymbol } from '../domain/profile';
import { useOwnEmoji } from '../stores/ownEmoji';
import { Button } from '../ui/Button';
import { EmojiFace } from '../ui/EmojiFace';
import { initials } from '../ui/format';
import { PlusIcon } from '../ui/icons';
import { duration } from '../ui/motion';
import {
  pictureColours,
  makeStyles,
  radius,
  sizes,
  spacing,
  useColors,
} from '../ui/theme';

const TILE = sizes.minTap;
const RING = 2;
const GAP = 1;
const DISC = TILE - 2 * (RING + GAP);
/** Room for a long one: a family with skin tones is many code units. */
const FIELD_MAX = 40;

export const EMOJI_HELP = 'Use the emoji key on your keyboard.';
export const EMOJI_WRONG = "That isn't a single emoji. Try another.";
export const OWN_HELP = 'One emoji, or up to three letters.';
export const OWN_WRONG =
  'It takes one emoji, or up to three letters. Try again.';

export function EmojiPicker({
  symbol,
  colour,
  name,
  onPick,
}: {
  symbol: ProfileSymbol | null;
  colour: BindingName;
  /** Offers the initials of this name as the first choice; without it a second tap clears. */
  name?: string;
  onPick: (symbol: ProfileSymbol | null) => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const reduceMotion = useReducedMotion();
  const own = useOwnEmoji(state => state.own);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState('');
  const [wrong, setWrong] = useState(false);
  useEffect(() => {
    useOwnEmoji
      .getState()
      .load()
      .catch(error => console.warn('[emoji]', error));
  }, []);

  const background = { backgroundColor: pictureColours[colour].fill };
  // The one worn always shows, also when it came with a restored profile.
  const extra =
    symbol && !isSymbolName(symbol) && !own.includes(symbol)
      ? [...own, symbol]
      : own;

  function add() {
    const text = draft.trim();
    // Words such as cat are names of emoji too, so what was typed is told apart first.
    const emoji = singleEmoji(text)
      ? toSymbol(text)
      : cleanLetters(text) === text
      ? asLetters(text)
      : null;
    if (!emoji) {
      setWrong(true);
      return;
    }
    useOwnEmoji
      .getState()
      .add(emoji)
      .catch(error => console.warn('[emoji]', error));
    setAdding(false);
    setDraft('');
    onPick(emoji);
  }

  return (
    <View>
      <View style={styles.grid} accessibilityRole="radiogroup">
        {name === undefined ? null : (
          <Tile
            label="Initials"
            picked={symbol === null}
            onPress={() => onPick(null)}
          >
            <View style={[styles.disc, background]}>
              <Text style={styles.initials} allowFontScaling={false}>
                {initials(name)}
              </Text>
            </View>
          </Tile>
        )}
        {[...SYMBOLS, ...extra].map(each => (
          <Tile
            key={each}
            label={emojiLabel(each)}
            picked={symbol === each}
            onPress={() =>
              onPick(name === undefined && symbol === each ? null : each)
            }
          >
            <View style={[styles.disc, background]}>
              {lettersOf(each) === null ? (
                <EmojiFace symbol={each} size={DISC * 0.52} />
              ) : (
                <Text style={styles.initials} allowFontScaling={false}>
                  {lettersOf(each)}
                </Text>
              )}
            </View>
          </Tile>
        ))}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add your own emoji or letters"
          accessibilityState={{ expanded: adding }}
          onPress={() => {
            setAdding(!adding);
            setWrong(false);
          }}
          style={styles.ring}
        >
          <View style={[styles.disc, styles.plus]}>
            <PlusIcon color={colors.buckram} size={20} />
          </View>
        </Pressable>
      </View>
      {adding && (
        <Animated.View
          entering={reduceMotion ? undefined : FadeIn.duration(duration.quick)}
          style={styles.own}
        >
          <Text style={styles.title}>Your own emoji or letters</Text>
          <View style={styles.line}>
            <TextInput
              accessibilityLabel="Your own emoji or letters"
              accessibilityHint={OWN_HELP}
              autoFocus
              value={draft}
              onChangeText={text => {
                setDraft(text);
                setWrong(false);
              }}
              onSubmitEditing={add}
              submitBehavior="submit"
              returnKeyType="done"
              autoCorrect={false}
              maxLength={FIELD_MAX}
              selectionColor={colors.buckram}
              style={styles.field}
            />
            <Button
              compact
              title="Add"
              disabled={draft.trim() === ''}
              onPress={add}
            />
          </View>
          <Text
            style={wrong ? styles.wrong : styles.help}
            accessibilityLiveRegion="polite"
          >
            {wrong ? OWN_WRONG : OWN_HELP}
          </Text>
        </Animated.View>
      )}
    </View>
  );
}

/** One round choice, ringed in ink when picked. */
function Tile({
  label,
  picked,
  onPress,
  children,
}: {
  label: string;
  picked: boolean;
  onPress: () => void;
  children: React.ReactNode;
}) {
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ selected: picked, checked: picked }}
      onPress={onPress}
      style={[styles.ring, picked && styles.picked]}
    >
      {children}
    </Pressable>
  );
}

const useStyles = makeStyles((colors, type, fonts) => ({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  ring: {
    width: TILE,
    height: TILE,
    padding: GAP,
    borderRadius: TILE / 2,
    borderWidth: RING,
    borderColor: colors.none,
  },
  picked: { borderColor: colors.ink },
  disc: {
    flex: 1,
    borderRadius: TILE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  plus: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.faint },
  initials: {
    ...type.footnote,
    color: colors.onPicture,
    fontFamily: fonts.semiBold,
  },
  own: {
    gap: spacing.sm,
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.rule,
  },
  title: { ...type.headline, color: colors.ink },
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  field: {
    ...type.title3,
    color: colors.ink,
    flex: 1,
    minHeight: sizes.minTap,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.rule,
    backgroundColor: colors.paper,
  },
  help: { ...type.footnote, color: colors.faded },
  wrong: { ...type.footnote, color: colors.danger },
}));
