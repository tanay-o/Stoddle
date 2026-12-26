// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Setup's picture, second question (1.2): up to three letters, typed straight onto the picture, or
 * an emoji, from the row or from the keyboard. Letters that are the name's own initials are kept as
 * initials, so they follow the name when it changes.
 */
import React, { useEffect, useRef, useState } from 'react';
import type { ComponentRef } from 'react';
import {
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useKeyboardState } from 'react-native-keyboard-controller';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';

import { singleEmoji } from '../../domain/emoji';
import { cleanLetters } from '../../domain/letters';
import { lookLine } from '../../domain/lookLine';
import {
  SYMBOLS,
  asLetters,
  emojiLabel,
  emojiOf,
  isSymbolName,
  lettersOf,
  toSymbol,
} from '../../domain/profile';
import type { ProfileSymbol } from '../../domain/profile';
import { useOnboardingDraft } from '../../stores/onboardingDraft';
import { useOwnEmoji } from '../../stores/ownEmoji';
import { Avatar, letterScale } from '../../ui/Avatar';
import { initials } from '../../ui/format';
import { haptics } from '../../ui/haptics';
import {
  makeStyles,
  pictureColours,
  sizes,
  spacing,
  useColors,
} from '../../ui/theme';
import { EMOJI_HELP, EMOJI_WRONG } from '../EmojiPicker';
import type { OnboardingParams } from './OnboardingNavigator';
import { SetupPage } from './SetupPage';

type Props = NativeStackScreenProps<OnboardingParams, 'LookPick'>;

export const PICTURE = 172;
/** From one picture's middle to the next. */
export const LOOK_STEP = 180;
const SIDE_SCALE = 0.54;
const EMOJI_SCALE = 0.5;

const warn = (error: unknown) => console.warn('[look]', error);

export function LookPickScreen({ navigation, route }: Props) {
  const page = {
    onBack: () => navigation.goBack(),
    onNext: () => navigation.navigate('LookColour'),
  };
  return route.params.kind === 'text' ? (
    <Letters {...page} />
  ) : (
    <Emoji {...page} />
  );
}

interface Way {
  onBack: () => void;
  onNext: () => void;
}

function Letters({ onBack, onNext }: Way) {
  const { draft, patch } = useOnboardingDraft();
  const own = initials(draft.name);
  const [text, setText] = useState(() => lettersOf(draft.symbol) ?? own);
  const typing = useKeyboardState(keyboard => keyboard.isVisible);

  function change(typed: string) {
    const letters = cleanLetters(typed);
    setText(letters);
    const symbol = letters === own ? null : asLetters(letters);
    patch({ symbol, picture: symbol === null ? 'initials' : 'symbol' });
  }

  return (
    <SetupPage
      page="look"
      typing={typing}
      fill
      title="Your letters."
      line="Up to three."
      onBack={onBack}
      onNext={onNext}
    >
      <Disc
        label="Your letters"
        value={text}
        // Left empty, the picture is the name's initials.
        placeholder={own}
        scale={letterScale(text)}
        autoFocus
        onChangeText={change}
        onDone={onNext}
      />
    </SetupPage>
  );
}

function Emoji({ onBack, onNext }: Way) {
  const styles = useStyles();
  const { draft, patch } = useOnboardingDraft();
  const typing = useKeyboardState(keyboard => keyboard.isVisible);
  const [other, setOther] = useState(false);
  const [wrong, setWrong] = useState(false);
  useEffect(() => {
    useOwnEmoji.getState().load().catch(warn);
  }, []);

  const worn = draft.symbol ?? SYMBOLS[0];
  function wear(symbol: ProfileSymbol) {
    if (symbol === worn) return;
    haptics.choose();
    patch({ symbol, picture: 'symbol' });
  }
  /** The keyboard adds to what is there, so the new one is what is left without it. */
  function type(typed: string) {
    const before = emojiOf(worn);
    const fresh = typed.replace(before, '');
    if (typed === '' || fresh === '') {
      setWrong(false);
      return;
    }
    const emoji = singleEmoji(fresh);
    setWrong(emoji === null);
    if (emoji) wear(toSymbol(emoji)!);
  }
  /** One typed is kept beside the ten. */
  function keep() {
    if (!isSymbolName(worn)) useOwnEmoji.getState().add(worn).catch(warn);
    setOther(false);
    setWrong(false);
  }

  if (other)
    return (
      <SetupPage
        page="look"
        typing={typing}
        fill
        title="Pick an emoji."
        line={EMOJI_HELP}
        note={wrong ? EMOJI_WRONG : null}
        onBack={keep}
        onNext={() => {
          keep();
          onNext();
        }}
      >
        <Disc
          label="Your emoji"
          value={emojiOf(worn)}
          scale={EMOJI_SCALE}
          autoFocus
          onChangeText={type}
          onDone={keep}
        />
      </SetupPage>
    );

  return (
    <SetupPage
      page="look"
      title="Pick an emoji."
      onBack={onBack}
      onNext={onNext}
    >
      <EmojiRow worn={worn} onWear={wear} />
      <Pressable
        accessibilityRole="button"
        onPress={() => setOther(true)}
        style={styles.more}
      >
        <Text style={styles.moreText}>Use another emoji</Text>
      </Pressable>
      <Text style={styles.line} maxFontSizeMultiplier={1.3}>
        {lookLine(worn)}
      </Text>
    </SetupPage>
  );
}

/** The emoji side by side, opening on the one worn. It is made anew after one was typed. */
function EmojiRow({
  worn,
  onWear,
}: {
  worn: ProfileSymbol;
  onWear: (symbol: ProfileSymbol) => void;
}) {
  const styles = useStyles();
  const { width } = useWindowDimensions();
  const { name, handle, colour } = useOnboardingDraft(state => state.draft);
  const own = useOwnEmoji(state => state.own);
  const row = useRef<ComponentRef<typeof ScrollView>>(null);
  /** The one it opened on stays in its place, also when the reader's own load after it. */
  const [first] = useState(worn);
  const all: ProfileSymbol[] = [
    ...new Set([
      ...SYMBOLS,
      first,
      ...own.filter(each => lettersOf(each) === null),
    ]),
  ];
  const [start] = useState(() => ({ x: all.indexOf(worn) * LOOK_STEP, y: 0 }));
  const x = useSharedValue(start.x);
  const onScroll = useAnimatedScrollHandler(event => {
    x.value = event.contentOffset.x;
  });
  function rest(event: NativeSyntheticEvent<NativeScrollEvent>) {
    const i = Math.round(event.nativeEvent.contentOffset.x / LOOK_STEP);
    onWear(all[Math.max(0, Math.min(all.length - 1, i))]);
  }
  function goTo(i: number) {
    row.current?.scrollTo({ x: i * LOOK_STEP, animated: true });
    onWear(all[i]);
  }
  return (
    <Animated.ScrollView
      ref={row as never}
      testID="looks"
      horizontal
      showsHorizontalScrollIndicator={false}
      snapToInterval={LOOK_STEP}
      decelerationRate="fast"
      contentOffset={start}
      onScroll={onScroll}
      scrollEventThrottle={16}
      onMomentumScrollEnd={rest}
      style={styles.row}
      contentContainerStyle={{ paddingHorizontal: (width - LOOK_STEP) / 2 }}
    >
      {all.map((each, i) => (
        <Place key={each} index={i} x={x}>
          <Pressable
            accessibilityRole="radio"
            accessibilityState={{ checked: each === worn }}
            accessibilityLabel={emojiLabel(each)}
            onPress={() => goTo(i)}
          >
            <Avatar
              name={name}
              seed={handle}
              size={PICTURE}
              look={{ symbol: each, colour }}
            />
          </Pressable>
        </Place>
      ))}
    </Animated.ScrollView>
  );
}

/** The picture itself, typed on. */
function Disc({
  label,
  value,
  placeholder,
  scale,
  autoFocus,
  onChangeText,
  onDone,
}: {
  label: string;
  value: string;
  placeholder?: string;
  scale: number;
  autoFocus: boolean;
  onChangeText: (text: string) => void;
  onDone: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const colour = useOnboardingDraft(state => state.draft.colour);
  /** Smaller where a tall keyboard leaves less room. */
  const [size, setSize] = useState(PICTURE);
  const round = { width: size, height: size, borderRadius: size / 2 };
  return (
    <View
      style={styles.room}
      onLayout={({ nativeEvent: { layout } }) =>
        setSize(Math.max(PICTURE / 2, Math.min(PICTURE, layout.height)))
      }
    >
      <View
        style={[
          styles.disc,
          round,
          { backgroundColor: pictureColours[colour].fill },
        ]}
      >
        <TextInput
          accessibilityLabel={label}
          value={value}
          placeholder={placeholder}
          placeholderTextColor={colors.onPicture + '55'}
          onChangeText={onChangeText}
          onSubmitEditing={onDone}
          autoFocus={autoFocus}
          autoCapitalize="characters"
          autoCorrect={false}
          spellCheck={false}
          returnKeyType="done"
          // Sized to the picture, as on every other phone.
          allowFontScaling={false}
          cursorColor={colors.buckram}
          selectionColor={colors.buckram}
          style={[styles.typed, { fontSize: size * scale }]}
        />
      </View>
    </View>
  );
}

/** One picture: whole in the middle, small and faint a step away. */
function Place({
  index,
  x,
  children,
}: {
  index: number;
  x: SharedValue<number>;
  children: React.ReactNode;
}) {
  const styles = useStyles();
  const pose = useAnimatedStyle(() => {
    const away = Math.abs(x.value / LOOK_STEP - index);
    return {
      opacity: interpolate(away, [0, 1], [1, 0.55], Extrapolation.CLAMP),
      transform: [
        {
          scale: interpolate(
            away,
            [0, 1],
            [1, SIDE_SCALE],
            Extrapolation.CLAMP,
          ),
        },
      ],
    };
  });
  return <Animated.View style={[styles.place, pose]}>{children}</Animated.View>;
}

const useStyles = makeStyles((colors, type, fonts) => ({
  // Edge to edge, over the page's own margins.
  row: { flexGrow: 0, marginHorizontal: -spacing.lg, marginTop: spacing.lg },
  place: { width: LOOK_STEP, alignItems: 'center' },
  // Down by the steps, as on the approved picture.
  line: {
    ...type.caption,
    color: colors.faded,
    maxWidth: 110,
    marginTop: 'auto',
  },
  more: {
    alignSelf: 'center',
    minHeight: sizes.minTap,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  moreText: { ...type.headline, color: colors.buckram },
  room: { flex: 1, alignItems: 'center' },
  disc: {
    justifyContent: 'center',
    overflow: 'hidden',
  },
  typed: {
    width: '100%',
    height: '100%',
    padding: 0,
    textAlign: 'center',
    textAlignVertical: 'center',
    color: colors.onPicture,
    fontFamily: fonts.semiBold,
  },
}));
