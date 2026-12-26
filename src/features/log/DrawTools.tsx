// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What a page is drawn with (1.2, F24): the pen, the highlighter and the eraser, then the colours. A
 * sticky note has typing beside them, and its colours in a row of their own.
 */
import React from 'react';
import { Pressable, View } from 'react-native';

import { MARKER_COLOURS, PEN_COLOURS } from '../../domain/drawing';
import type { Ink, MarkerColour, PenColour } from '../../domain/drawing';
import {
  EraserIcon,
  HighlighterIcon,
  PencilIcon,
  TypeIcon,
} from '../../ui/icons';
import type { IconProps } from '../../ui/icons';
import { inkColour } from '../../ui/pageDrawing';
import {
  coverShadow,
  makeStyles,
  radius,
  sizes,
  spacing,
  useColors,
} from '../../ui/theme';

/** Each tool keeps its own colour while another is used. */
export interface Held {
  tool: 'pen' | 'highlighter' | 'eraser';
  pen: PenColour;
  highlighter: MarkerColour;
}
export const FIRST_HELD: Held = {
  tool: 'pen',
  pen: 'blue',
  highlighter: 'yellow',
};

export function inkOf({ tool, pen, highlighter }: Held): Ink | null {
  if (tool === 'eraser') return null;
  return tool === 'pen' ? { tool, colour: pen } : { tool, colour: highlighter };
}

const TOOLS: {
  tool: Held['tool'];
  label: string;
  Icon: (props: IconProps) => React.JSX.Element;
}[] = [
  { tool: 'pen', label: 'Pen', Icon: PencilIcon },
  { tool: 'highlighter', label: 'Highlighter', Icon: HighlighterIcon },
  { tool: 'eraser', label: 'Eraser', Icon: EraserIcon },
];
const named = (colour: string) => colour[0].toUpperCase() + colour.slice(1);

export function DrawTools({
  held,
  onHold,
  typing,
  onType,
}: {
  held: Held;
  onHold: (held: Held) => void;
  /** On a sticky note: whether it is typed on now rather than drawn on. */
  typing?: boolean;
  onType?: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const isHeld = (tool: Held['tool']) => !typing && held.tool === tool;
  const inks: Ink[] = typing
    ? []
    : held.tool === 'pen'
    ? PEN_COLOURS.map(colour => ({ tool: 'pen', colour }))
    : held.tool === 'highlighter'
    ? MARKER_COLOURS.map(colour => ({ tool: 'highlighter', colour }))
    : [];
  return (
    <View style={[styles.bar, onType && styles.rows]}>
      <View style={styles.part} accessibilityRole="radiogroup">
        {onType && (
          <Pressable
            accessibilityRole="radio"
            accessibilityLabel="Type"
            accessibilityState={{ checked: typing }}
            onPress={onType}
            style={[styles.tool, typing && styles.held]}
          >
            <TypeIcon
              color={typing ? colors.onAccent : colors.buckram}
              size={sizes.rowIcon}
            />
          </Pressable>
        )}
        {TOOLS.map(({ tool, label, Icon }) => (
          <Pressable
            key={tool}
            accessibilityRole="radio"
            accessibilityLabel={label}
            accessibilityState={{ checked: isHeld(tool) }}
            onPress={() => onHold({ ...held, tool })}
            style={[styles.tool, isHeld(tool) && styles.held]}
          >
            <Icon
              color={isHeld(tool) ? colors.onAccent : colors.buckram}
              size={sizes.rowIcon}
            />
          </Pressable>
        ))}
      </View>
      {!typing && (
        <View
          style={[styles.part, styles.colours]}
          accessibilityRole="radiogroup"
        >
          {inks.map(ink => {
            const checked = inkOf(held)?.colour === ink.colour;
            return (
              <Pressable
                key={ink.colour}
                accessibilityRole="radio"
                accessibilityLabel={named(ink.colour)}
                accessibilityState={{ checked }}
                onPress={() => onHold({ ...held, [ink.tool]: ink.colour })}
                style={styles.colour}
              >
                <View style={[styles.ring, checked && styles.chosen]}>
                  <View
                    style={[styles.dot, { backgroundColor: inkColour(ink) }]}
                  />
                </View>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

const useStyles = makeStyles(colors => ({
  bar: {
    ...coverShadow,
    flexDirection: 'row',
    alignSelf: 'center',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.xs,
    borderRadius: radius.capsule,
    backgroundColor: colors.leaf,
  },
  rows: { flexDirection: 'column', gap: 0, borderRadius: radius.lg },
  part: { flexDirection: 'row' },
  // The eraser has none: their room is kept, so nothing moves.
  colours: { minHeight: sizes.minTap },
  tool: {
    width: sizes.minTap,
    height: sizes.minTap,
    borderRadius: radius.capsule,
    alignItems: 'center',
    justifyContent: 'center',
  },
  held: { backgroundColor: colors.buckram },
  colour: {
    width: 38,
    height: sizes.minTap,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    padding: 3,
    borderRadius: radius.capsule,
    borderWidth: 2,
    borderColor: colors.none,
  },
  chosen: { borderColor: colors.buckram },
  dot: { width: 22, height: 22, borderRadius: radius.capsule },
}));
