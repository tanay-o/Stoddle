// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The words of a copy's page (1.2, F27), in the phone's own text field (`modules/page-field`). It
 * keeps the words while they are typed: `text` and `marks` are only what it starts with, so give it
 * another `key` for another page.
 */
import React, { useImperativeHandle, useRef } from 'react';
import type { ComponentRef, Ref } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';

import NativePageField, {
  Commands,
} from '../../modules/page-field/src/StoddlePageFieldNativeComponent';
import { HIGHLIGHTERS } from '../domain/bookPages';
import type { TextMark } from '../domain/bookPages';
import { bookPaper, highlighters, pageFonts } from './theme';

export interface FieldState {
  start: number;
  end: number;
  focused: boolean;
  canUndo: boolean;
  canRedo: boolean;
}

export interface PageFieldHandle {
  focus: () => void;
  blur: () => void;
  undo: () => void;
  redo: () => void;
}

const TITLES = HIGHLIGHTERS.map(name => name[0].toUpperCase() + name.slice(1));
const VALUES = HIGHLIGHTERS.map(name => highlighters[name]);
const NONE: string[] = [];

export function PageField({
  ref,
  text,
  marks,
  label,
  hand,
  size,
  lineHeight,
  actions,
  style,
  onChange,
  onState,
  onAction,
}: {
  ref?: Ref<PageFieldHandle>;
  text: string;
  /** Left out where words can't be highlighted, as on a sticky note. */
  marks?: readonly TextMark[];
  /** What VoiceOver and TalkBack call it. */
  label: string;
  /** Written by hand, or printed. */
  hand: keyof typeof pageFonts;
  size: number;
  lineHeight: number;
  /** The app's own items in the menu at the selected words. */
  actions: readonly { id: string; title: string }[];
  style?: StyleProp<ViewStyle>;
  onChange: (text: string, marks: TextMark[]) => void;
  onState?: (state: FieldState) => void;
  onAction?: (id: string, words: string) => void;
}) {
  const field = useRef<ComponentRef<typeof NativePageField>>(null);
  useImperativeHandle(
    ref,
    () => {
      const ask =
        (command: 'focusField' | 'blurField' | 'undo' | 'redo') => () => {
          if (field.current) Commands[command](field.current);
        };
      return {
        focus: ask('focusField'),
        blur: ask('blurField'),
        undo: ask('undo'),
        redo: ask('redo'),
      };
    },
    [],
  );
  return (
    <NativePageField
      ref={field}
      style={style}
      initialText={text}
      initialMarks={JSON.stringify(marks ?? [])}
      label={label}
      fontFamily={pageFonts[hand].family}
      hindiFamily={pageFonts[hand].hindi}
      fontSize={size}
      lineHeight={lineHeight}
      ink={hand === 'written' ? bookPaper.pen : bookPaper.darkInk}
      caret={bookPaper.pen}
      colourNames={marks ? HIGHLIGHTERS : NONE}
      colourTitles={marks ? TITLES : NONE}
      colourValues={marks ? VALUES : NONE}
      highlightTitle="Highlight"
      removeTitle="Remove highlight"
      actionIds={actions.map(({ id }) => id)}
      actionTitles={actions.map(({ title }) => title)}
      onFieldChange={({ nativeEvent }) =>
        onChange(nativeEvent.text, JSON.parse(nativeEvent.marks) as TextMark[])
      }
      onFieldState={({ nativeEvent }) => onState?.(nativeEvent)}
      onFieldAction={({ nativeEvent }) =>
        onAction?.(nativeEvent.id, nativeEvent.text)
      }
    />
  );
}
