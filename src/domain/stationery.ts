// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What a reader can stick on a page of their own (1.2, F24): sticky notes, page tabs and paper
 * strips, each in 18 colours, and the package each comes in. Everything is free and never runs out.
 */
export const FINISHES = ['normal', 'neon', 'glitter'] as const;
export type Finish = (typeof FINISHES)[number];

/** In the same order in every finish, so another finish keeps the colour: pink, neon pink, rose. */
const COLOURS = {
  normal: {
    Yellow: '#EFD25C',
    Pink: '#EE9DB0',
    Blue: '#8FBCE6',
    Green: '#A5CF8E',
    Peach: '#F2B58A',
    Lilac: '#C3B1E1',
  },
  neon: {
    Yellow: '#EEFF1F',
    Pink: '#FF3FA4',
    Blue: '#1FDCFF',
    Green: '#3DFF5E',
    Orange: '#FF7F1F',
    Purple: '#C255FF',
  },
  glitter: {
    Gold: '#D9A93A',
    Rose: '#E0708F',
    Blue: '#3F74C9',
    Emerald: '#2E9A6B',
    Silver: '#B9BEC6',
    Violet: '#8A57C0',
  },
} as const;

export type ColourId = {
  [F in Finish]: `${F}-${Extract<keyof (typeof COLOURS)[F], string>}`;
}[Finish];

export interface StationeryColour {
  id: ColourId;
  finish: Finish;
  hex: string;
  /** The same as red, green and blue from 0 to 1, for a shader. */
  tint: readonly number[];
  /** As it is shown and spoken: "Neon pink". */
  name: string;
}

export const FINISH_NAMES: Record<Finish, string> = {
  normal: 'Normal',
  neon: 'Neon',
  glitter: 'Glitter',
};

/** Six of each finish, in this order: saved ids name them, so none may be renamed. */
export const STATIONERY_COLOURS: readonly StationeryColour[] = FINISHES.flatMap(
  finish =>
    Object.entries(COLOURS[finish]).map(([name, hex]) => ({
      id: `${finish}-${name}` as ColourId,
      finish,
      hex,
      tint: [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255),
      name:
        finish === 'normal'
          ? name
          : `${FINISH_NAMES[finish]} ${name.toLowerCase()}`,
    })),
);
export const PER_FINISH = 6;

/** The colour with this id, or the first for one this version doesn't know. */
export function stationeryColour(id: string): StationeryColour {
  return STATIONERY_COLOURS.find(c => c.id === id) ?? STATIONERY_COLOURS[0];
}

/** The same colour in another finish. Silver stands in for peach and orange. */
export function inFinish(index: number, finish: Finish): number {
  return FINISHES.indexOf(finish) * PER_FINISH + (index % PER_FINISH);
}

const point = (n: number) => n.toFixed(3);
function star(): string {
  let d = '';
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 0.27 : 0.53;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    d += `${i ? 'L' : 'M'}${point(0.5 + Math.cos(a) * r)} ${point(
      0.52 + Math.sin(a) * r,
    )}`;
  }
  return `${d}Z`;
}
function flower(): string {
  let d = '';
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    d += `M${point(0.71 + Math.cos(a) * 0.27)} ${point(
      0.5 + Math.sin(a) * 0.27,
    )}a.21 .21 0 1 1-.42 0a.21 .21 0 1 1 .42 0Z`;
  }
  return `${d}M.78 .5a.28 .28 0 1 1-.56 0a.28 .28 0 1 1 .56 0Z`;
}

/** What a sticky note can be cut into: outlines in a box one wide and one tall. */
export const NOTE_SHAPES = {
  square: { name: 'Square', path: 'M0 0H1V1H0Z' },
  circle: {
    name: 'Circle',
    path: 'M1 .5A.5 .5 0 1 1 0 .5A.5 .5 0 1 1 1 .5Z',
  },
  heart: {
    name: 'Heart',
    path: 'M.5 .97C.2 .74 0 .55 0 .3C0 .12 .13 .03 .27 .03C.38 .03 .46 .09 .5 .19C.54 .09 .62 .03 .73 .03C.87 .03 1 .12 1 .3C1 .55 .8 .74 .5 .97Z',
  },
  star: { name: 'Star', path: star() },
  arrow: { name: 'Arrow', path: 'M0 .24H.6V.02L1 .5L.6 .98V.76H0Z' },
  bubble: {
    name: 'Speech bubble',
    path: 'M.12 .02H.88Q1 .02 1 .14V.62Q1 .74 .88 .74H.44L.2 .99V.74H.12Q0 .74 0 .62V.14Q0 .02 .12 .02Z',
  },
  cloud: {
    name: 'Cloud',
    path: 'M.24 .88A.2 .2 0 0 1 .1 .5A.2 .2 0 0 1 .3 .26A.25 .25 0 0 1 .72 .24A.2 .2 0 0 1 .9 .52A.19 .19 0 0 1 .78 .88Z',
  },
  flower: { name: 'Flower', path: flower() },
} as const;
export type NoteShape = keyof typeof NOTE_SHAPES;
/** Where words go on each: a box inside its outline, as left, top, right and bottom. */
export const NOTE_WORDS: Record<
  NoteShape,
  readonly [number, number, number, number]
> = {
  square: [0.09, 0.09, 0.91, 0.91],
  circle: [0.18, 0.18, 0.82, 0.82],
  heart: [0.17, 0.2, 0.83, 0.6],
  star: [0.29, 0.36, 0.71, 0.72],
  arrow: [0.05, 0.28, 0.78, 0.72],
  bubble: [0.08, 0.09, 0.92, 0.67],
  cloud: [0.15, 0.32, 0.85, 0.82],
  flower: [0.25, 0.25, 0.75, 0.75],
};
export const NOTE_SHAPE_IDS = Object.keys(NOTE_SHAPES) as NoteShape[];

export type StationeryKind = 'note' | 'tab' | 'strip';
/** One thing picked, ready to be stuck on a page. */
export type Stationery =
  | { kind: 'note'; colour: ColourId; shape: NoteShape }
  | { kind: 'tab' | 'strip'; colour: ColourId };

export const STATIONERY_NAMES: Record<StationeryKind, string> = {
  note: 'Sticky notes',
  tab: 'Page tabs',
  strip: 'Paper strips',
};

/** One of them, as it is spoken after its colour. */
export const STATIONERY_ONE: Record<StationeryKind, string> = {
  note: 'sticky note',
  tab: 'page tab',
  strip: 'paper strip',
};

export interface StationeryPackage {
  id: 'pouch' | 'bag';
  name: string;
  holds: string;
  kinds: readonly StationeryKind[];
}
export const STATIONERY_PACKAGES: readonly StationeryPackage[] = [
  {
    id: 'pouch',
    name: 'Snap pouch',
    holds: 'Sticky notes and page tabs',
    kinds: ['note', 'tab'],
  },
  {
    id: 'bag',
    name: 'See-through bag',
    holds: 'Paper strips',
    kinds: ['strip'],
  },
];
