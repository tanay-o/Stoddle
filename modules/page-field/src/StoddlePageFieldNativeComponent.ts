// SPDX-License-Identifier: AGPL-3.0-or-later
/** What both phones' page fields take and tell. The app uses it through `src/ui/PageField.tsx`. */
import type React from 'react';
import { codegenNativeCommands, codegenNativeComponent } from 'react-native';
import type { CodegenTypes, HostComponent, ViewProps } from 'react-native';

type Change = Readonly<{
  text: string;
  /** `[{ start, end, colour }]` as JSON, in order, in UTF-16 places like JavaScript's own. */
  marks: string;
}>;

type State = Readonly<{
  start: CodegenTypes.Int32;
  end: CodegenTypes.Int32;
  focused: boolean;
  canUndo: boolean;
  canRedo: boolean;
}>;

type Action = Readonly<{
  id: string;
  text: string;
  start: CodegenTypes.Int32;
  end: CodegenTypes.Int32;
}>;

export interface NativeProps extends ViewProps {
  /** Read once, when the field is made: after that the phone owns the words. */
  initialText: string;
  initialMarks: string;
  label: string;
  /** Font files' names, and the font that stands in for Hindi. */
  fontFamily: string;
  hindiFamily: string;
  fontSize: CodegenTypes.Float;
  lineHeight: CodegenTypes.Float;
  /** `#rrggbb`. */
  ink: string;
  caret: string;
  /** The highlighters: a name to keep, a title to show and a `#rrggbb` for each. */
  colourNames: ReadonlyArray<string>;
  colourTitles: ReadonlyArray<string>;
  colourValues: ReadonlyArray<string>;
  highlightTitle: string;
  removeTitle: string;
  /** The app's own items in the menu: an id and a title for each. */
  actionIds: ReadonlyArray<string>;
  actionTitles: ReadonlyArray<string>;
  onFieldChange?: CodegenTypes.DirectEventHandler<Change>;
  onFieldState?: CodegenTypes.DirectEventHandler<State>;
  onFieldAction?: CodegenTypes.DirectEventHandler<Action>;
}

type FieldView = HostComponent<NativeProps>;

interface NativeCommands {
  focusField: (view: React.ComponentRef<FieldView>) => void;
  blurField: (view: React.ComponentRef<FieldView>) => void;
  undo: (view: React.ComponentRef<FieldView>) => void;
  redo: (view: React.ComponentRef<FieldView>) => void;
  /** Highlights what is selected, or with an empty name takes its highlight off. */
  highlight: (view: React.ComponentRef<FieldView>, colour: string) => void;
}

export const Commands = codegenNativeCommands<NativeCommands>({
  supportedCommands: ['focusField', 'blurField', 'undo', 'redo', 'highlight'],
});

export default codegenNativeComponent<NativeProps>(
  'StoddlePageField',
) as FieldView;
