// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The text of a scanned page (1.1): its lines, to tap for a quote, or its words, to tap one. An
 * Edit button comes up beside what is chosen. Edit turns each chosen line, or the word, into a
 * field in its own place, with the same type and padding, so nothing on the page moves.
 */
import React, { useState } from 'react';
import { Platform, Pressable, Text, TextInput, View } from 'react-native';
import type { LayoutChangeEvent } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import type { PrintedWord } from '../../domain/pageText';
import { PencilIcon } from '../../ui/icons';
import { duration } from '../../ui/motion';
import {
  coverShadow,
  makeStyles,
  radius,
  sizes,
  spacing,
  useColors,
} from '../../ui/theme';

interface Place {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Where each line or word was laid out, for the Edit button to find it. */
function usePlaces() {
  const [places, setPlaces] = useState<Record<number, Place>>({});
  const placed = (i: number) => (event: LayoutChangeEvent) => {
    const { x, y, width, height } = event.nativeEvent.layout;
    setPlaces(now =>
      now[i]?.y === y &&
      now[i]?.x === x &&
      now[i]?.width === width &&
      now[i]?.height === height
        ? now
        : { ...now, [i]: { x, y, width, height } },
    );
  };
  return { places, placed };
}

const POP = sizes.buttonCompact + 4;
const POP_WIDTH = 92;

/** Over what is chosen, or under it when there is no room over it. */
function EditButton({
  first,
  last,
  left,
  onPress,
}: {
  first: Place | undefined;
  last: Place | undefined;
  left: number;
  onPress: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const top = first?.y ?? 0;
  const under = top < POP + spacing.xs;
  return (
    <Animated.View
      entering={FadeIn.duration(duration.quick)}
      style={[
        styles.pop,
        {
          left,
          top: under
            ? (last?.y ?? 0) + (last?.height ?? 0) + spacing.sm
            : top - POP - spacing.sm,
        },
      ]}
    >
      <View style={[styles.point, under ? styles.pointUp : styles.pointDown]} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Edit"
        hitSlop={spacing.xs}
        onPress={onPress}
        style={({ pressed }) => [styles.popFace, pressed && styles.popPressed]}
      >
        <PencilIcon color={colors.onAccent} size={18} />
        <Text style={styles.popText} maxFontSizeMultiplier={1.2}>
          Edit
        </Text>
      </Pressable>
    </Animated.View>
  );
}

/** Multi-line fields lay out their text just as `Text` does, once these are set. */
const PLAIN_FIELD = {
  multiline: true,
  scrollEnabled: false,
  autoCorrect: false,
  submitBehavior: 'submit' as const,
  returnKeyType: 'done' as const,
};

export function PageLines({
  lines,
  chosen,
  run,
  editing,
  onTap,
  onEdit,
  onChangeLine,
  onSubmit,
}: {
  lines: string[];
  chosen: ReadonlySet<number>;
  /** The chosen lines Edit is for: first and last. */
  run: [number, number] | null;
  /** The run's lines as typed so far, while it is edited, and the one to start in. */
  editing: { draft: string[]; focus: number } | null;
  onTap: (line: number) => void;
  onEdit: () => void;
  onChangeLine: (line: number, text: string) => void;
  onSubmit: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const { places, placed } = usePlaces();
  return (
    <View style={styles.sheet}>
      {lines.map((line, i) => {
        const on = chosen.has(i);
        const inRun = run !== null && i >= run[0] && i <= run[1];
        const ends = [
          !chosen.has(i - 1) && styles.first,
          !chosen.has(i + 1) && styles.last,
        ];
        if (editing && inRun)
          return (
            <View key={i} onLayout={placed(i)} style={styles.line}>
              <TextInput
                {...PLAIN_FIELD}
                accessibilityLabel={`Line ${i + 1}`}
                value={editing.draft[i - run[0]] ?? ''}
                onChangeText={text =>
                  onChangeLine(i - run[0], text.replace(/\n/g, ' '))
                }
                autoFocus={i === editing.focus}
                onSubmitEditing={onSubmit}
                selectionColor={colors.buckram}
                style={styles.lineField}
              />
              <View
                pointerEvents="none"
                style={[
                  styles.frame,
                  i === run[0] && styles.frameTop,
                  i === run[1] && styles.frameBottom,
                ]}
              />
            </View>
          );
        return (
          <Pressable
            key={i}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on }}
            accessibilityLabel={line}
            disabled={editing !== null}
            onLayout={placed(i)}
            onPress={() => onTap(i)}
            style={[styles.line, on && styles.on, ...(on ? ends : [])]}
          >
            <Text style={[styles.lineText, on && styles.onText]}>{line}</Text>
          </Pressable>
        );
      })}
      {run && !editing ? (
        <EditButton
          key={run.join()}
          first={places[run[0]]}
          last={places[run[1]]}
          left={spacing.sm}
          onPress={onEdit}
        />
      ) : null}
    </View>
  );
}

export function PageWords({
  words,
  chosen,
  editing,
  onTap,
  onEdit,
  onChangeText,
  onSubmit,
}: {
  words: PrintedWord[];
  chosen: number | null;
  /** The word as typed so far, while it is edited. */
  editing: string | null;
  onTap: (word: number) => void;
  onEdit: () => void;
  onChangeText: (text: string) => void;
  onSubmit: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const { places, placed } = usePlaces();
  const [width, setWidth] = useState(0);
  const at = chosen === null ? undefined : places[chosen];
  const middle = at ? at.x + at.width / 2 : 0;
  /** The field grows with the word, over the words after it: they stay where they are. */
  const fieldWidth = (word: string, text: string) => {
    const each = (at?.width ?? 0) / Math.max(1, word.length);
    const wanted = Math.max(at?.width ?? 0, each * text.length) + spacing.md;
    return width > 0 && at ? Math.min(wanted, width - at.x) : wanted;
  };
  return (
    <View
      style={[styles.sheet, styles.words]}
      onLayout={event => setWidth(event.nativeEvent.layout.width)}
    >
      {words.map((word, i) => {
        const on = i === chosen;
        const edited = on && editing !== null;
        return (
          <Pressable
            key={i}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            accessibilityLabel={word.text}
            disabled={editing !== null}
            onLayout={placed(i)}
            onPress={() => onTap(i)}
            style={[
              styles.word,
              on && !edited && styles.wordOn,
              edited && styles.over,
            ]}
          >
            <Text style={[styles.wordText, on && !edited && styles.wordOnText]}>
              {word.text}
            </Text>
            {edited ? (
              <TextInput
                accessibilityLabel="Word"
                value={editing}
                onChangeText={onChangeText}
                onSubmitEditing={onSubmit}
                autoFocus
                autoCorrect={false}
                autoCapitalize="none"
                returnKeyType="done"
                selectionColor={colors.buckram}
                style={[
                  styles.wordText,
                  styles.wordField,
                  { width: fieldWidth(word.text, editing) },
                ]}
              />
            ) : null}
          </Pressable>
        );
      })}
      {chosen !== null && editing === null ? (
        <EditButton
          key={chosen}
          first={at}
          last={at}
          left={Math.max(
            0,
            Math.min(middle - POP_WIDTH / 2, Math.max(0, width - POP_WIDTH)),
          )}
          onPress={onEdit}
        />
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((colors, type, fonts) => {
  const lineText = {
    ...type.subhead,
    color: colors.ink,
    // Android pads a line's box otherwise, and a field and a text not alike.
    includeFontPadding: false,
  };
  return {
    sheet: {
      backgroundColor: colors.leaf,
      borderRadius: radius.md,
      paddingVertical: spacing.sm,
      paddingHorizontal: spacing.sm,
    },
    line: {
      minHeight: sizes.buttonCompact,
      justifyContent: 'center',
      paddingVertical: spacing.sm,
      paddingHorizontal: spacing.sm,
    },
    lineText,
    lineField: {
      ...lineText,
      padding: 0,
      paddingTop: 0,
      paddingBottom: 0,
      margin: 0,
      textAlignVertical: 'top' as const,
    },
    on: { backgroundColor: colors.buckramSoft },
    onText: { color: colors.buckram },
    first: {
      borderTopLeftRadius: radius.sm,
      borderTopRightRadius: radius.sm,
    },
    last: {
      borderBottomLeftRadius: radius.sm,
      borderBottomRightRadius: radius.sm,
    },
    /** Drawn over the line, so it takes no room. */
    frame: {
      position: 'absolute' as const,
      left: 0,
      right: 0,
      top: 0,
      bottom: 0,
      borderColor: colors.buckram,
      borderLeftWidth: 2,
      borderRightWidth: 2,
    },
    frameTop: {
      borderTopWidth: 2,
      borderTopLeftRadius: radius.sm,
      borderTopRightRadius: radius.sm,
    },
    frameBottom: {
      borderBottomWidth: 2,
      borderBottomLeftRadius: radius.sm,
      borderBottomRightRadius: radius.sm,
    },
    words: { flexDirection: 'row' as const, flexWrap: 'wrap' as const },
    word: {
      minHeight: sizes.minTap - 4,
      justifyContent: 'center' as const,
      paddingHorizontal: 3,
      borderRadius: radius.sm,
    },
    wordText: {
      ...type.body,
      color: colors.ink,
      includeFontPadding: false,
      borderBottomWidth: 1,
      borderBottomColor: colors.rule,
    },
    wordOn: { backgroundColor: colors.buckram },
    wordOnText: { color: colors.onAccent, borderBottomColor: colors.buckram },
    over: { zIndex: 1 },
    wordField: {
      position: 'absolute' as const,
      left: 0,
      top: 0,
      bottom: 0,
      paddingVertical: 0,
      paddingHorizontal: 1,
      margin: 0,
      backgroundColor: colors.leaf,
      borderWidth: 2,
      borderBottomWidth: 2,
      borderColor: colors.buckram,
      borderBottomColor: colors.buckram,
      borderRadius: radius.sm,
      ...Platform.select({
        android: { textAlignVertical: 'center' as const },
        default: {},
      }),
    },
    pop: { position: 'absolute' as const, zIndex: 2 },
    popFace: {
      height: POP,
      minWidth: POP_WIDTH,
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
      gap: spacing.xs,
      paddingHorizontal: spacing.row,
      borderRadius: radius.capsule,
      backgroundColor: colors.buckram,
      ...coverShadow,
    },
    popPressed: { backgroundColor: colors.buckramPressed },
    popText: {
      ...type.subhead,
      fontFamily: fonts.semiBold,
      color: colors.onAccent,
    },
    point: {
      position: 'absolute' as const,
      left: spacing.lg,
      width: 10,
      height: 10,
      backgroundColor: colors.buckram,
      transform: [{ rotate: '45deg' }],
    },
    pointDown: { bottom: -4 },
    pointUp: { top: -4 },
  };
});
