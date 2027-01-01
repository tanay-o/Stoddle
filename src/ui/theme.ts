// SPDX-License-Identifier: AGPL-3.0-or-later
import { createContext, useContext } from 'react';
import { Platform, StyleSheet, useColorScheme } from 'react-native';
import type { ImageStyle, TextStyle, ViewStyle } from 'react-native';

import type { BindingName } from '../domain/bindings';
import type { Highlighter } from '../domain/bookPages';
import type { PenColour } from '../domain/drawing';
import type { ThemeName } from '../domain/look';

/**
 * The old-book look from docs/DESIGN.md: paper, ink, library-cloth blue and a little gilt, with a
 * dark sepia variant for night reading. Both platforms use the same values so the apps look the
 * same. Every colour, radius, padding and text style in the app comes from this file.
 *
 * Screens read the palette with `useColors()` and build their styles with `makeStyles`, so they
 * redraw when the phone (or the setting on Me) switches between light and dark, and when the
 * reader picks another theme in Settings. The tokens below are Old book's; the other themes
 * lay their own over them (see `themes`). Every word is set in Montserrat, apart from the few ceremonial
 * titles in `type.ceremony`.
 */
const light = {
  /** Screen background and the launch screen. */
  paper: '#EFE6D2',
  /** Cards, grouped rows, sheets, the tab bar. */
  leaf: '#FAF5EA',
  ink: '#2B2420',
  /** Secondary text, captions and values. */
  faded: '#6B5F52',
  /** Placeholders, disabled text and chevrons only. */
  faint: '#8F8272',
  /**
   * The one accent: buttons, links, the dial. Named for Old book's binding; each theme has its
   * own, and a circle's chat swaps in its cloth's (see `accents`).
   */
  buckram: '#23395B',
  buckramPressed: '#1A2B45',
  /** Text and icons on buckram: buttons, badges, your own chat bubbles. */
  onAccent: '#FAF5EA',
  buckramSoft: '#DCE2EA',
  buckramSoftPressed: '#CBD4E0',
  /** Decoration only: rules, the quote bar, the timer's dot. */
  gilt: '#A27C2E',
  /** Bloom: its flower and its number, on paper or leaf. AA on both in each theme. */
  bloom: '#9B3D63',
  /** A see-through bubble on the Bloom sky. */
  bubble: 'rgba(250, 245, 234, 0.82)',
  danger: '#9E2B25',
  warning: '#7A4F00',
  warningSoft: '#F3E3C4',
  success: '#3B6430',
  /** Separators, borders, skeletons, tracks. */
  rule: '#D9CDB6',
  /** The card that shows off a theme: the leaf in Old book, the soft Welcome colour in the others. */
  highlight: '#FAF5EA',
  /** A leaf row or card while it is pressed. */
  pressed: '#F0E8D8',
  /** The selected segment, raised above its rule track. */
  thumb: '#FAF5EA',
  /** Behind sheets: ink at 35%. */
  scrim: 'rgba(43, 36, 32, 0.35)',
  /** The warm dim behind the open dial and a sheet grown from a gem: ink at about half. */
  dim: 'rgba(43, 36, 32, 0.5)',
  /** The quiet round behind a header button (Back, Edit, Info): ink at a whisper. */
  headerControl: 'rgba(43, 36, 32, 0.07)',
  headerControlPressed: 'rgba(43, 36, 32, 0.14)',
  /** The dial's name on the dim: large text, AA for large text in both themes. */
  onDim: '#FAF5EA',
  /** The three readers: black on paper, white on the dark paper. */
  logo: '#000000',
  /** For the status bar's text and icons. */
  statusBar: 'dark-content' as 'dark-content' | 'light-content',

  // The same in both themes:
  /** Text on a cloth binding or an avatar: a fresh page, whatever the theme. */
  onBinding: '#FAF5EA',
  /** Initials and the tick on a picture's colour (`pictureColours`), which are light. */
  onPicture: '#2B2420',
  /** A soft pill on a cloth binding, such as Log on a circle's card. */
  onBindingSoft: 'rgba(250, 245, 234, 0.18)',
  /** Titles of 20 pt and up set on a binding. */
  giltBright: '#EAD7A4',
  /** The QR code stays dark on light in both themes, so every camera can read it. */
  qrInk: '#2B2420',
  qrPaper: '#FAF5EA',
  /** A quiet line on the code's own light card, in both themes. */
  qrFaded: '#6B5F52',
  /** Behind the camera, where nothing is drawn. */
  cameraBackdrop: '#2B2420',
  /** Over the camera: the frame, the spinner and the panel. */
  onCamera: '#FAF5EA',
  none: 'transparent',
  /** The hairline down a cover's spine. */
  spineShade: 'rgba(0, 0, 0, 0.18)',

  // Shadows: brown on paper, black in the dark, the same in every theme.
  /** Behind every book, as a `boxShadow`: a tight edge and a soft fall (see `bookShadow`). */
  bookShade:
    '0px 1px 3px rgba(43, 36, 32, 0.18), 0px 6px 16px rgba(43, 36, 32, 0.3)',
  /** Under Reading now's bend; `shelfBend.strength` is how much of it. */
  bendShade: '#2B2420',
};

export type Palette = typeof light;

/** Dark sepia: an old book read by lamplight. Every text pair meets AA, as in light. */
const dark: Palette = {
  ...light,
  paper: '#1C1915',
  leaf: '#26221D',
  ink: '#ECE3D0',
  faded: '#B3A794',
  faint: '#857A69',
  buckram: '#9DB4DC',
  buckramPressed: '#8299C2',
  onAccent: '#1C1915',
  buckramSoft: '#2C3648',
  buckramSoftPressed: '#354157',
  gilt: '#C9A24E',
  bloom: '#E8A0BC',
  bubble: 'rgba(38, 34, 29, 0.82)',
  danger: '#EE8C80',
  warning: '#E2B25A',
  warningSoft: '#3A2F1A',
  success: '#95C47F',
  rule: '#3A342C',
  highlight: '#26221D',
  pressed: '#2F2A24',
  thumb: '#574F44',
  scrim: 'rgba(0, 0, 0, 0.5)',
  dim: 'rgba(0, 0, 0, 0.5)',
  headerControl: 'rgba(255, 255, 255, 0.1)',
  headerControlPressed: 'rgba(255, 255, 255, 0.18)',
  onDim: '#ECE3D0',
  logo: '#FFFFFF',
  statusBar: 'light-content',
  bookShade: '0px 1px 3px rgba(0, 0, 0, 0.5), 0px 6px 16px rgba(0, 0, 0, 0.62)',
  bendShade: '#000000',
};

export const palettes = { light, dark };

export type Scheme = keyof typeof palettes;

/** The palette tokens the accent sets. Everything else stays the same whatever the accent. */
type AccentTokens = Pick<
  Palette,
  | 'buckram'
  | 'buckramPressed'
  | 'onAccent'
  | 'buckramSoft'
  | 'buckramSoftPressed'
>;

function accent(
  scheme: Scheme,
  [buckram, buckramPressed, buckramSoft, buckramSoftPressed]: string[],
): AccentTokens {
  return {
    buckram,
    buckramPressed,
    onAccent: palettes[scheme].onAccent,
    buckramSoft,
    buckramSoftPressed,
  };
}

/**
 * The eight bindings as accents: accent, pressed, soft and soft pressed. Each one is darkened (in
 * light) or lightened (in dark) from its binding until every pair meets AA, which
 * `__tests__/ui/theme.test.ts` checks. Buckram is the palette's own.
 */
export const accents: Record<
  BindingName,
  { light: AccentTokens; dark: AccentTokens }
> = {
  buckram: {
    light: accent('light', ['#23395B', '#1A2B45', '#DCE2EA', '#CBD4E0']),
    dark: accent('dark', ['#9DB4DC', '#8299C2', '#2C3648', '#354157']),
  },
  oxblood: {
    light: accent('light', ['#8A3A30', '#682C24', '#EADBD0', '#E4D0C5']),
    dark: accent('dark', ['#D69B94', '#C18B85', '#41332E', '#4A3935']),
  },
  bottleGreen: {
    light: accent('light', ['#356250', '#284A3C', '#DEE0D4', '#D3D8CB']),
    dark: accent('dark', ['#7BB79F', '#6FA58F', '#2F3931', '#344038']),
  },
  ochre: {
    light: accent('light', ['#7D5219', '#5E3E13', '#E8DECD', '#E1D4C0']),
    dark: accent('dark', ['#C9A271', '#B59266', '#3F3427', '#473B2C']),
  },
  plum: {
    light: accent('light', ['#6D4569', '#52344F', '#E6DCD8', '#DED2D0']),
    dark: accent('dark', ['#C29EBE', '#AF8EAB', '#3D3437', '#463A3F']),
  },
  marbledTeal: {
    light: accent('light', ['#316367', '#254A4D', '#DEE1D8', '#D2D8D0']),
    dark: accent('dark', ['#75B8BD', '#69A6AA', '#2E3937', '#32413F']),
  },
  madder: {
    light: accent('light', ['#8E444A', '#6A3338', '#EBDCD4', '#E4D2CA']),
    dark: accent('dark', ['#D09DA1', '#BB8D91', '#403331', '#493A38']),
  },
  moss: {
    light: accent('light', ['#50623B', '#3C4A2C', '#E2E0D2', '#D8D8C7']),
    dark: accent('dark', ['#9AB280', '#8BA073', '#35382A', '#3C3F30']),
  },
};

/** A circle's cloth as a colour for text, pills and bubbles: its accent, AA in either scheme. */
export function clothTone(binding: BindingName, scheme: Scheme): string {
  return accents[binding][scheme].buckram;
}

/**
 * A theme's own colours, in one scheme. `welcome` is its soft third colour: the fill behind
 * accent text and the highlight card.
 */
interface ThemeColours {
  paper: string;
  leaf: string;
  ink: string;
  faded: string;
  faint: string;
  accent: string;
  accentPressed: string;
  welcome: string;
  welcomePressed: string;
  rule: string;
  pressed: string;
  thumb: string;
  bubble: string;
  /** Only where a theme's decoration differs from the base gilt. */
  gilt?: string;
}

function themed(scheme: Scheme, c: ThemeColours): Partial<Palette> {
  return {
    paper: c.paper,
    leaf: c.leaf,
    ink: c.ink,
    faded: c.faded,
    faint: c.faint,
    buckram: c.accent,
    buckramPressed: c.accentPressed,
    onAccent: scheme === 'light' ? c.leaf : c.paper,
    buckramSoft: c.welcome,
    buckramSoftPressed: c.welcomePressed,
    highlight: c.welcome,
    rule: c.rule,
    pressed: c.pressed,
    thumb: c.thumb,
    bubble: c.bubble,
    ...(c.gilt ? { gilt: c.gilt } : {}),
  };
}

function theme(
  label: string,
  inLight: ThemeColours,
  inDark: ThemeColours,
): { label: string; light: Partial<Palette>; dark: Partial<Palette> } {
  return {
    label,
    light: themed('light', inLight),
    dark: themed('dark', inDark),
  };
}

/** Sky's blue as it was given: too faint for text, so it only decorates. */
const SKY_BLUE = '#0076FF';

/** The base gilt, deepened until it shows on Mauve's page. */
const MAUVE_GILT = '#97732A';

/**
 * The themes in Settings → Appearance. Old book is the base palette in buckram. Each of
 * the others lays its colours over the base, accent included; status colours, Bloom, bindings and
 * the camera and QR colours stay. `__tests__/ui/theme.test.ts` checks every text pair.
 */
export const themes: Record<
  ThemeName,
  { label: string; light: Partial<Palette>; dark: Partial<Palette> }
> = {
  oldBook: { label: 'Old book', light: {}, dark: {} },
  sky: theme(
    'Sky',
    {
      paper: '#C4E8FF',
      leaf: '#F2F9FF',
      ink: '#10253A',
      faded: '#3D5670',
      faint: '#6A829B',
      accent: '#005CC8',
      accentPressed: '#00489E',
      welcome: '#F3E8FF',
      welcomePressed: '#E6D5FA',
      rule: '#A9D3EF',
      pressed: '#E3F2FD',
      thumb: '#F2F9FF',
      bubble: 'rgba(242, 249, 255, 0.82)',
      gilt: SKY_BLUE,
    },
    {
      paper: '#0E1A26',
      leaf: '#172635',
      ink: '#E3F1FC',
      faded: '#9FB8CD',
      faint: '#6F8799',
      accent: '#7DB8FF',
      accentPressed: '#66A3EE',
      welcome: '#2C2640',
      welcomePressed: '#37304E',
      rule: '#27394B',
      pressed: '#1F3143',
      thumb: '#3E556B',
      bubble: 'rgba(23, 38, 53, 0.82)',
    },
  ),
  mauve: theme(
    'Mauve',
    {
      paper: '#EADCE4',
      leaf: '#F9F3F6',
      ink: '#2A1A24',
      faded: '#5F4756',
      faint: '#8C7282',
      accent: '#6E3B5C',
      accentPressed: '#552D47',
      welcome: '#DFC9D6',
      welcomePressed: '#D6BCCB',
      rule: '#D5BFCC',
      pressed: '#F0E5EB',
      thumb: '#F9F3F6',
      bubble: 'rgba(249, 243, 246, 0.82)',
      gilt: MAUVE_GILT,
    },
    {
      paper: '#1D1319',
      leaf: '#2A1D25',
      ink: '#F2E4EC',
      faded: '#BEA5B3',
      faint: '#8E7684',
      accent: '#D9A3C4',
      accentPressed: '#C48FAF',
      welcome: '#3F2A37',
      welcomePressed: '#4A3241',
      rule: '#402F39',
      pressed: '#35252F',
      thumb: '#5C4552',
      bubble: 'rgba(42, 29, 37, 0.82)',
    },
  ),
  sage: theme(
    'Sage',
    {
      paper: '#E6EADF',
      leaf: '#F7F9F3',
      ink: '#1D2619',
      faded: '#4C5945',
      faint: '#788370',
      accent: '#3D5A3A',
      accentPressed: '#2F462D',
      welcome: '#D6DECB',
      welcomePressed: '#CAD4BD',
      rule: '#CCD4C0',
      pressed: '#ECF0E5',
      thumb: '#F7F9F3',
      bubble: 'rgba(247, 249, 243, 0.82)',
    },
    {
      paper: '#141912',
      leaf: '#1F261C',
      ink: '#E6EEDF',
      faded: '#A9B6A0',
      faint: '#79866F',
      accent: '#9FC599',
      accentPressed: '#8BB085',
      welcome: '#2C3A29',
      welcomePressed: '#354531',
      rule: '#323C2D',
      pressed: '#283124',
      thumb: '#48553F',
      bubble: 'rgba(31, 38, 28, 0.82)',
    },
  ),
  lavender: theme(
    'Lavender',
    {
      paper: '#ECE8F2',
      leaf: '#F9F7FC',
      ink: '#211A2E',
      faded: '#514862',
      faint: '#7E7590',
      accent: '#5B2A86',
      accentPressed: '#47206A',
      welcome: '#DED5EC',
      welcomePressed: '#D2C6E5',
      rule: '#D4CCE0',
      pressed: '#F0ECF6',
      thumb: '#F9F7FC',
      bubble: 'rgba(249, 247, 252, 0.82)',
    },
    {
      paper: '#17131F',
      leaf: '#221C2D',
      ink: '#EBE5F6',
      faded: '#ADA3C0',
      faint: '#7E7491',
      accent: '#C3A0EC',
      accentPressed: '#AE8AD8',
      welcome: '#332747',
      welcomePressed: '#3D2F55',
      rule: '#372F46',
      pressed: '#2C253A',
      thumb: '#4D4262',
      bubble: 'rgba(34, 28, 45, 0.82)',
    },
  ),
};

const paletteCache = new Map<string, Palette>();

/**
 * The palette for a scheme in a theme. Old book wears `accentName` (the app passes buckram); the
 * other themes bring their own accent. A circle's `cloth` is worn in any theme. The same object each time, so sheets cache
 * on it.
 */
export function paletteFor(
  scheme: Scheme,
  accentName: BindingName,
  themeName: ThemeName = 'oldBook',
  cloth = false,
): Palette {
  const wearsAccent = cloth || themeName === 'oldBook';
  const key = `${scheme}:${themeName}:${wearsAccent ? accentName : ''}`;
  let palette = paletteCache.get(key);
  if (!palette) {
    const base = { ...palettes[scheme], ...themes[themeName][scheme] };
    palette = wearsAccent
      ? {
          ...base,
          ...accents[accentName][scheme],
          // A cloth's text on its own fill stays the theme's page colour.
          ...(themeName === 'oldBook' ? {} : { onAccent: base.onAccent }),
        }
      : base;
    paletteCache.set(key, palette);
  }
  return palette;
}

/** The theme picked in Settings, from App; a circle's chat adds its cloth. */
export interface ThemeChoice {
  theme: ThemeName;
  accent: BindingName;
  /** Wear `accent` in any theme: a circle's chat wears its cloth. */
  cloth?: boolean;
}

const ThemeChoiceContext = createContext<ThemeChoice>({
  theme: 'oldBook',
  accent: 'buckram',
});

export const ThemeChoiceProvider = ThemeChoiceContext.Provider;

export function useThemeChoice(): ThemeChoice {
  return useContext(ThemeChoiceContext);
}

/** The palette the app is drawn in: the phone's scheme unless Me overrides it, in the chosen theme. */
export function useColors(): Palette {
  const { theme: themeName, accent: accentName, cloth } = useThemeChoice();
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  return paletteFor(scheme, accentName, themeName, cloth);
}

/** The text styles. A hook so screens read it like the palette. */
export function useType(): TypeScale {
  return type;
}

/**
 * Styles that follow the theme. Call at module level with a builder, then call the returned hook
 * in each component. The builder gets the palette, the text styles and the font faces; each
 * palette's sheet is built once.
 */
type NamedStyles<T> = { [P in keyof T]: ViewStyle | TextStyle | ImageStyle };

export function makeStyles<T extends NamedStyles<T>>(
  build: (colors: Palette, type: TypeScale, fonts: FontFaces) => T,
): () => T {
  const sheets = new Map<Palette, T>();
  return function useStyles() {
    const colors = useColors();
    let sheet = sheets.get(colors);
    if (!sheet) {
      sheet = StyleSheet.create(build(colors, type, fonts));
      sheets.set(colors, sheet);
    }
    return sheet;
  };
}

export interface Binding {
  label: string;
  /** Top left of the gradient; also the flat progress fill. */
  light: string;
  /** Bottom right of the gradient. Never used flat. */
  dark: string;
}

/** The eight cloth bindings a circle can wear. The order is fixed: the title hash indexes it. */
export const bindings: Record<BindingName, Binding> = {
  oxblood: { label: 'Oxblood', light: '#8A3A30', dark: '#4E1C18' },
  bottleGreen: { label: 'Bottle green', light: '#356250', dark: '#1B3D31' },
  buckram: { label: 'Buckram', light: '#35557F', dark: '#1A2B45' },
  ochre: { label: 'Ochre', light: '#8A5A1C', dark: '#5E3C14' },
  plum: { label: 'Plum', light: '#6D4569', dark: '#3A2140' },
  marbledTeal: { label: 'Marbled teal', light: '#33666A', dark: '#173E44' },
  madder: { label: 'Madder', light: '#97484F', dark: '#632934' },
  moss: { label: 'Moss', light: '#566A40', dark: '#2E3D25' },
};

/**
 * The eight colours of a profile's picture (1.2), from the brand's yellow and the stationery. Each
 * keeps the name it is saved and sent under, so nobody has to choose again. A phone on 1.1 shows the
 * binding of that name instead.
 */
export const pictureColours: Record<
  BindingName,
  { label: string; fill: string }
> = {
  oxblood: { label: 'Peach', fill: '#F2B58A' },
  bottleGreen: { label: 'Leaf', fill: '#A5CF8E' },
  buckram: { label: 'Sky', fill: '#8FBCE6' },
  ochre: { label: 'Sunflower', fill: '#F3BE21' },
  plum: { label: 'Lilac', fill: '#C3B1E1' },
  marbledTeal: { label: 'Aqua', fill: '#7CCFC4' },
  madder: { label: 'Pink', fill: '#EE9DB0' },
  moss: { label: 'Lime', fill: '#C9D66B' },
};

/**
 * The friends bar's ring (F28): a colour for each kind of thing waiting, and the dot for nearby.
 * Deep where the pictures' colours are light, so one is never taken for the other (user's
 * request, 2026-12-26), and the same in light and dark. Each is 3:1 on every page and card.
 */
export const waitingColours = {
  book: '#CC5410',
  message: '#0F7F78',
  request: '#8A55CE',
  /** Notifications' alone (2026-12-28). */
  meetup: '#1B79C0',
  bloom: '#E21277',
  nearby: '#3F8A35',
};

export const spacing = {
  xs: 4,
  sm: 8,
  /** Between an icon or avatar and the row text. */
  row: 12,
  /** The side gutter, row padding and group padding. */
  md: 16,
  /** Padding inside a leaf card. */
  card: 20,
  /** Between groups on a screen. */
  lg: 24,
  xl: 32,
};

export const radius = {
  /** The tiny book badges beside a name in Chat. */
  xs: 2,
  /** Chips, small tiles, compact buttons. */
  sm: 6,
  /** Cards and groups. Softer since buttons became capsules. */
  md: 16,
  /** Sheets. */
  lg: 26,
  /** A book cover's spine side. */
  spine: 3,
  /** A book cover's fore-edge side. */
  fore: 6,
  /** Chat bubbles and the message field. */
  bubble: 18,
  /** Round-ended choice chips, 44 pt tall (0.10.0 onboarding). */
  chip: 22,
  /** Buttons and anything else a reader taps: a capsule at any height, as Apple's controls are shaped. */
  capsule: 999,
};

/** The text font's three faces. Bold text uses `semiBold`: never `fontWeight`, which Android ignores for bundled fonts. */
export interface FontFaces {
  regular: string;
  italic: string;
  semiBold: string;
}

/**
 * The app's font, Montserrat, bundled as three static files named for their PostScript names, so the
 * same name works on both platforms. It sets all text but the app's own headlines. The files come
 * from `scripts/make-fonts.py`.
 */
export const fonts: FontFaces = {
  regular: 'Montserrat-Regular',
  italic: 'Montserrat-Italic',
  semiBold: 'Montserrat-SemiBold',
};

/**
 * Philosopher Bold, for the app's own headlines: `ceremony`, `headline1`, `headline2` and `display`.
 * Never for names, book titles or anything a reader typed (but see `inCeremony`), as it lacks letters such as ą, ł and ő,
 * nor for numbers that change, as its figures differ in width. One face, so no regular or italic.
 */
export const CEREMONY = 'Philosopher-Bold';

/**
 * Whether the headlines' face has every letter of a name (basic Latin with its accents), so one can
 * be set in it on a code's card (1.2, user-approved pictures). Any other name takes the text face
 * whole, never half and half.
 */
export const inCeremony = (words: string): boolean => /^[ -~À-ÿ]*$/.test(words);

/** Shrikhand, a bold retro face for the goals' numbers and the year on the dial (F22), only for figures. */
export const FIGURES = 'Shrikhand-Regular';

/** Lining tabular figures, for numbers that change while you look. */
export const tabular: TextStyle = {
  fontVariant: ['tabular-nums', 'lining-nums'],
};

/**
 * Apple's line heights, set in Montserrat, and the headlines in Philosopher. Montserrat's letters are
 * tall and wide, so most sizes are 1 to 3 pt under Apple's.
 */
function buildType(f: FontFaces) {
  const book = (
    fontFamily: string,
    fontSize: number,
    lineHeight: number,
  ): TextStyle => ({
    fontFamily,
    fontSize,
    lineHeight,
  });
  /** Shrikhand leans past its own width (a 7 by 7.5%), so it gets room to be drawn in. */
  const figures = (fontSize: number, lineHeight: number): TextStyle => ({
    ...book(FIGURES, fontSize, lineHeight),
    paddingHorizontal: Math.ceil(fontSize * 0.1),
  });
  return {
    /** A page's one big headline, in the app's own words. */
    display: book(CEREMONY, 36, 41),
    /** A headline in the app's own words, inside a page. */
    headline1: book(CEREMONY, 30, 36),
    /** The smaller one, as over an empty page. */
    headline2: book(CEREMONY, 24, 30),
    title1: book(f.semiBold, 26, 34),
    title2: book(f.semiBold, 21, 29),
    title3: book(f.regular, 19, 26),
    /** Reading now's heading on Log, beside its small coloured icon: the main one. */
    heading: book(f.semiBold, 14, 20),
    /** The other shelves' headings, a few sizes under Reading now's. */
    headingSmall: book(f.semiBold, 12, 16),
    /** The title of the book in the middle of Reading now. */
    bookTitle: book(f.semiBold, 18, 25),
    /** The title of the book in the middle of Log's other shelves. */
    bookTitleSmall: book(f.regular, 15, 21),
    /** The header title of a screen. */
    navTitle: book(f.semiBold, 16, 22),
    /** The running timer. */
    clock: { ...book(f.semiBold, 46, 56), ...tabular },
    headline: book(f.semiBold, 16, 22),
    body: book(f.regular, 16, 22),
    /** Longer reading text, with more leading. */
    bodySerif: book(f.regular, 16, 25),
    /** A quoted message in chat. */
    quote: book(f.italic, 14, 22),
    /** A chapter tag over a chat bubble. */
    chapter: book(f.italic, 13, 18),
    subhead: book(f.regular, 14, 20),
    footnote: book(f.regular, 13, 18),
    caption: book(f.regular, 12, 16),
    /** The title set on a book cover. */
    coverTitle: book(f.semiBold, 12, 15),
    /** The day number on a date tile. */
    tileDay: { ...book(f.semiBold, 21, 24), ...tabular },
    /** What a sheet from the bottom asks or explains, over its actions. */
    sheetMessage: book(f.regular, 14, 23),
    /** A sheet action, as in an iOS action sheet. */
    action: book(f.regular, 19, 25),
    /** An onboarding title. */
    ceremony: book(CEREMONY, 34, 48),
    /** The name that shows under Log's logo after three taps. */
    ceremonySmall: book(CEREMONY, 21, 30),
    /** The goals' figures (F22): the one being chosen, the ones at the end, Me's year, the dial's. */
    goalNumber: figures(112, 164),
    goalResult: figures(50, 74),
    yearCard: figures(36, 53),
    yearDial: figures(31, 46),
  } satisfies Record<string, TextStyle>;
}

export type TypeScale = ReturnType<typeof buildType>;

/** The text styles. */
export const type: TypeScale = buildType(fonts);

/**
 * The Log reading disc's two rings: the accent laid over the leaf, stronger for pages than for
 * minutes, each with a soft shade under it, drawn as arcs so both platforms match.
 */
export const discRings = {
  pagesTint: 0.28,
  minutesTint: 0.13,
  shade: '#000000',
  /** The shade's strokes, from the ring outwards. */
  shadeOpacities: [0.12, 0.07, 0.03],
  shadeWidth: 1.5,
  /** The timer's round button in the middle of the disc. */
  hub: 50,
};

/** The shadow of date tiles and small cards, which sit on the page. Books have `bookShadow`. */
export const coverShadow: ViewStyle = {
  shadowColor: light.ink,
  shadowOpacity: 0.18,
  shadowRadius: 6,
  shadowOffset: { width: 0, height: 2 },
  elevation: 2,
};

/**
 * The shadow behind every book (1.2): deeper than `coverShadow`, and the same on both platforms.
 * Android draws a `boxShadow` from Android 9 (API 28); before that a book keeps `coverShadow`.
 */
export function bookShadow(
  colors: Palette,
  os: string = Platform.OS,
  version: string | number = Platform.Version,
): ViewStyle {
  if (os === 'android' && Number(version) < 28) return coverShadow;
  return { boxShadow: colors.bookShade };
}

/** The room round a book that `bookShade` reaches into, with some to spare. */
export const bookShadeRoom = 36;

/** Being found nearby, drawn round your picture (`features/NearbyPicture`). */
export const nearbyPicture = {
  height: 210,
  you: 88,
  rings: [56, 72, 88, 103],
  dashed: 62,
  /** You and a friend, in a sheet. */
  pairHeight: 150,
  pairFace: 76,
  pairBox: 130,
  pairRings: [50, 64],
  pairDashed: 53,
  between: 72,
};

/** Sizes shared by more than one screen. */
/** The Reading-now shelf's gentle bend (see `domain/shelf`): a slight arc, not an ellipse. */
export const shelfCurve = { lift: 7, tilt: 5, shrink: 0.06 };

/**
 * The room under a shelf's covers for the ones beside the middle, which drop as the shelf bends.
 * Reading now's are wider, so the second one along is at or past the screen's edge and needs none.
 */
export const shelfFoot = { reading: spacing.sm, pile: spacing.md };

/**
 * How far under its book the bar of the middle one is. The smaller shelves' is lower, clear of the
 * tabs, strips and notes that stick out of a book's foot (user's request, 2026-12-27).
 */
export const shelfMark = { reading: 6, pile: spacing.row };

/**
 * Reading now's middle cover is a fifth bigger than its neighbours, which stand back to make room
 * (user's request, 2026-12-16). It grows and shrinks with the scroll; the other shelves stay even.
 */
export const shelfFocus = { grow: 0.2, air: 4 };

/**
 * The hairline that closes Reading now on Log: how far its middle dips, its box's height, and its
 * shadow (1.2): how far down it reaches, and its opacity at the line in each theme, in `bendShade`.
 */
export const shelfBend = {
  dip: 10,
  height: 24,
  shadow: 16,
  strength: { light: 0.18, dark: 0.55 },
};

/**
 * An ordinary book's cover in each place it appears. A book's own is worked out from it, by its
 * shape and size (`ui/coverBox.ts`, 2026-12-31).
 */
export const coverSizes = {
  /** In the binding picker. */
  pick: { width: 30, height: 42 },
  /** In a list row. */
  row: { width: 34, height: 48 },
  /** On a circle's title page, with the title on it, and on Circles' strips. */
  title: { width: 72, height: 104 },
  /** On the Reading now shelf, a little wider than the other piles' covers (0.9.2). */
  shelf: { width: 88, height: 128 },
  /** In a pasted list, beside its shelf (1.1). */
  list: { width: 56, height: 84 },
  /** Rising out of the book's Edit menu (1.2). */
  menu: { width: 92, height: 135 },
  /** On its own in the book view. */
  large: { width: 180, height: 264 },
};
/** The broadest large cover: it leaves room beside it for the book's other covers and the plus. */
export const largeWidest = 224;

/**
 * Each circle's books on Circles: a straight shelf like Reading now, edge to edge, its covers
 * resting over the foot of the circle's band so the band covers their top quarter (`overlap`
 * points, with the shelf's top padding).
 */
export const circleStrip = {
  overlap: Math.round(coverSizes.title.height / 4) + spacing.xs,
};

/** What is slid along a `StageBar`: white in every theme, as a switch's thumb is. */
export const stageThumb = {
  backgroundColor: '#FFFFFF',
  boxShadow: '0 1px 3px #00000044, 0 3px 8px #00000033',
};

export const sizes = {
  /** The smallest comfortable tap target, in points. */
  minTap: 44,
  /** A header button's round, as Apple's bar buttons: 36 pt, tapped across 44. */
  headerButton: 36,
  /** The least height of a tile in Log's 2 × 2 bento, so the four line up. */
  bentoTile: 64,
  /** A thin progress bar: under a book's title and author, and a loan's progress. */
  thinBar: 3,
  /** How wide the bar under a book's title and author grows at most. */
  pageBar: 160,
  /** A row in a group. */
  row: 48,
  button: 50,
  /** A round icon-only button, such as Use this cover and Keep current (0.11.0). */
  iconButton: 60,
  buttonCompact: 36,
  avatar: 36,
  avatarSmall: 28,
  /** Beside a name over a chat bubble. */
  avatarTiny: 22,
  avatarLarge: 72,
  /** A conversation in the Messages inbox (0.10.0). */
  avatarInbox: 48,
  /** What a row on a friend's page is about, in a ring of its kind's colour (F28). */
  waitingIcon: 40,
  /** Your own picture, centred, on onboarding and Me (0.10.0). */
  avatarHero: 120,
  /** The line icon of an empty state. */
  emptyIcon: 64,
  /** An icon at the start of a row. */
  rowIcon: 24,
  /** Beside a choice in a book's Edit menu, and the least room for its title over them (1.2). */
  menuIcon: 21,
  menuTop: 56,
  /** Someone's picture, or a circle's, rising out of a menu as a cover does. */
  menuPerson: 96,
  /** You and a friend, side by side while they decide. */
  friendFace: 84,
  /** A notification: its picture, the ring round it, and its tick and cross (2026-12-28). */
  noticeFace: 32,
  noticeRow: 56,
  noticeAnswer: 36,
  /** A circle's picture beside its name in a menu. */
  menuCircle: 28,
  /** The coloured icon beside Reading now's heading on Log, and beside the other shelves'. */
  headingIcon: 14,
  headingIconSmall: 12,
  /** The magnifier in Settings' search field. */
  searchIcon: 20,
  logo: 120,
  /** The logo at the top of Log, in place of a title bar. */
  headerLogo: 40,
  /** Log's logo since it went compact (0.11.0). */
  headerLogoCompact: 30,
  qr: 180,
  /** The code on My code and on a circle's card. */
  codeLarge: 232,
  circleCode: 220,
  /** Your picture, standing over the top edge of My code's card. */
  codeFace: 104,
  /** A reader on a circle's code. */
  codeReader: 42,
  /** The camera's scan frame. */
  scanFrame: 240,
  /** The most the book scanner's camera card grows to, so the hint stays on screen. */
  scanCard: 300,
  /** The nav dial at the bottom of every tab. */
  dial: 64,
  /** The tab icon on the dial's face. */
  dialIcon: 28,
  /** A tab on the dial's fan. */
  dialOption: 52,
  /** How far the fan's tabs sit from the dial's centre, on a phone wide enough. */
  dialRadius: 112,
  /**
   * The dial's own footprint at the bottom of a screen, not counting the safe area: the dial, 4 pt
   * under it and 8 pt over it. Screens run under the floating dial and pad their content by this
   * (see `ui/dialInset`), so the last line scrolls clear of it.
   */
  dialClearance: 64 + spacing.xs + spacing.sm,
};

export const MIN_TAP = sizes.minTap;

/**
 * The round button at a cover's corner that puts your copy's cover on (1.2, F27): how far it sits
 * out over the corner, its gilt rim (and the gap inside it), and how much of the cover's top is
 * left out, so the title shows.
 */
export const copyButton = { size: 50, over: 21, rim: 2, imageTop: -5 };
/** The small camera on it while a photo of the copy is missing. */
export const copyCamera = { size: 22, icon: 12, out: -5 };
/**
 * The same said beside the 3D book: up and out from its corner, so it is on neither the book nor
 * a tab at its edge.
 */
export const missingMark = { size: 44, up: 22, out: 46 };

/** The paper and rubbed card of a copy drawn in 3D (1.2): a real thing, so the same in both themes. */
export const bookPaper = {
  page: '#F0E4C8',
  /** Between two pages, at the edge of the block. */
  gap: '#B49F74',
  age: '#A8834A',
  /** Card showing through where the cover is worn. */
  rubbed: '#D9C8A4',
  paleInk: '#F3ECDC',
  darkInk: '#2B2420',
  /** On its pages: what is printed small, what the reader wrote by hand, and a marker. */
  smallInk: '#6B5F52',
  pen: '#23395B',
  marker: 'rgba(233, 201, 90, 0.53)',
  /** The barcode's own label, which a scanner reads. */
  label: '#FFFFFF',
  bars: '#000000',
};
/** The back of a cover as it is peeled off (1.2): plain card, the same in every theme. */
export const coverBack = '#F0E8D6';
/** The demo's drawn book (1.2): its cloth and gilt, and the light over the photo of its page. */
export const demoCloth = {
  cloth: '#5B2333',
  light: '#8A4A5A',
  dark: '#2E0F18',
  gold: '#D9B871',
  lamp: 'rgba(255, 244, 214, 0.16)',
  shade: 'rgba(40, 26, 12, 0.2)',
};
/** The highlighters on a copy's own pages (1.2), the same in both themes as the paper is. */
export const highlighters = {
  yellow: '#E9C95A',
  pink: '#EE9DB0',
  blue: '#8FBCE6',
  green: '#A5CF8E',
} as const satisfies Record<Highlighter, string>;
/** The pens a reader draws with on a page (1.2): the same in every theme, as the paper is. */
export const pens = {
  blue: '#23395B',
  black: '#2B2420',
  red: '#A8392E',
  green: '#3B6430',
} as const satisfies Record<PenColour, string>;
/** The fonts on a copy's own pages (1.2), by their files' names. The second stands in for Hindi. */
export const pageFonts = {
  printed: { family: 'EBGaramond-Italic', hindi: 'TiroDevaHindi-Italic' },
  written: { family: 'Caveat-Regular', hindi: 'Kalam-Regular' },
} as const;
/** Over a photo while its corners are placed (1.2): the same in both themes, as the photo is. */
export const cornerPaints = {
  /** What isn't the book. */
  dim: 'rgba(15, 11, 8, 0.5)',
  /** Under a line, so it shows on a pale cover too. */
  under: 'rgba(0, 0, 0, 0.5)',
  /** The handle moved last. */
  held: '#9DB4DC',
};
/** The room round the 3D book for its corners as it turns. */
export const book3dRoom = { x: 70, y: 44 };
/**
 * The opened book (1.2): its size on a screen 360 points wide, and how far it sits off the middle.
 * Its right edge leaves room for a tab past the paper.
 */
export const openBook = { scale: 1.5, x: 3, y: -14, tilt: 3 };

/** The packages things to stick on come in (1.2): card, foil and paper, the same in every theme. */
export const stationeryCard = {
  back: '#5FC7AF',
  pocket: '#E8502F',
  foil: '#FFD9A0',
  sheet: '#FBF8F0',
  squares: 'rgba(224, 138, 154, 0.53)',
  ink: '#241D1A',
  label: '#EBB5CC',
  seal: '#EE5A2A',
  cream: '#F7EDD8',
  shadow: 'rgba(30, 20, 10, 0.45)',
};

/** One side of your copy on its page: the tile, and the cover and spine drawn in it (1.2). */
export const copySide = {
  tile: 104,
  cover: { width: 58, height: 86 },
  spine: { width: 18, height: 86 },
  edge: 1.5,
};

/** One separator inset: where a row's text starts after whatever leads the row. */
export const insets = {
  plain: spacing.md,
  icon: spacing.md + sizes.rowIcon + spacing.row,
  avatar: spacing.md + sizes.avatar + spacing.row,
  avatarSmall: spacing.md + sizes.avatarSmall + spacing.row,
  cover: spacing.md + 34 + spacing.row,
  dateTile: spacing.md + 48 + spacing.row,
};

export const opacity = {
  /** The warm dim over the covers drifting across the Importing page (1.1). */
  coverDim: 0.52,
  disabled: 0.4,
  struck: 0.6,
};

/**
 * A circle's painting behind Reading now (0.11.1, at the user's request): sharp, not blurred,
 * under a wash of paper so the heading and lines over it read. It runs crisp to both sides of the
 * screen, and its foot is cut along the bend (1.2). `wash` is the paper's opacity over the painting
 * in each theme.
 */
export const painting = {
  wash: { light: 0.5, dark: 0.58 },
  /** How tall the drag-to-place previews are in the background picker. */
  preview: { reading: 220, card: 96, chat: 120 },
};

/**
 * Gradient stops (0.10.0), kept here so they can be tuned in one place: the Bloom pages' moving
 * background.
 */
export const gradients = {
  /** The Bloom pages' sky: a gradient over the whole screen, and the patches that drift on it. */
  bloomSky: {
    light: {
      base: ['#F6D9E4', '#EAD7A4', '#DCE2EA'],
      blobs: ['#F3C9D9', '#C9D8C0', '#EAD7A4'],
    },
    dark: {
      base: ['#4A2236', '#3A2F1A', '#2C3648'],
      blobs: ['#562A40', '#24352B', '#3A2F1A'],
    },
  },
} as const;
