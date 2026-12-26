// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';
import type { ReactNode } from 'react';

export interface IconProps {
  color: string;
  size: number;
  /** Thinner for the large icon of an empty state. */
  strokeWidth?: number;
}

const STROKE_WIDTH = 1.8;

/** The 24-box stroke frame every icon draws in. `TabIcons` stacks several to move parts. */
export function Icon({
  color,
  size,
  strokeWidth = STROKE_WIDTH,
  children,
}: IconProps & { children: ReactNode }) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </Svg>
  );
}

/**
 * The tab icons' strokes, split into the parts `TabIcons` moves. The static icons below draw the
 * same parts, so the two never drift apart.
 */
export const tabIconParts = {
  circle: {
    /** The reader in front: a head and shoulders. */
    front: 'M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6',
    frontHead: { cx: 9, cy: 8, r: 3.5 },
    /** The reader behind, half hidden. */
    back: ['M16 4.8a3.5 3.5 0 0 1 0 6.4', 'M18 14.4c2.1.8 3.5 2.8 3.5 5.6'],
  },
  log: {
    book: 'M12 6.5C10 5 7 4.5 3.5 5v13.5c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5Z',
    spine: 'M12 6.5V20',
  },
  events: {
    page: { x: 4, y: 5.5, width: 16, height: 15, rx: 2 },
    header: 'M4 10.5h16',
    rings: ['M8.5 3.5v4', 'M15.5 3.5v4'],
  },
  me: {
    head: { cx: 12, cy: 8, r: 4 },
    shoulders: 'M4.5 20.5c0-4 3.3-6.5 7.5-6.5s7.5 2.5 7.5 6.5',
  },
  chat: {
    /** A speech bubble with its tail at the lower left (Messages). */
    bubble:
      'M12 4c4.7 0 8.5 3.1 8.5 7s-3.8 7-8.5 7c-1 0-2-.1-2.9-.4L5 19.5l1.2-3.6C4.5 14.6 3.5 12.9 3.5 11c0-3.9 3.8-7 8.5-7z',
    /** Three dots inside, as when someone is typing. */
    dots: [
      { cx: 8.5, cy: 11, r: 0.8 },
      { cx: 12, cy: 11, r: 0.8 },
      { cx: 15.5, cy: 11, r: 0.8 },
    ],
  },
} as const;

const { circle, log, events } = tabIconParts;

export function CircleIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Circle {...circle.frontHead} />
      <Path d={circle.front} />
      {circle.back.map(d => (
        <Path key={d} d={d} />
      ))}
    </Icon>
  );
}

export function LogIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d={log.book} />
      <Path d={log.spine} />
    </Icon>
  );
}

export function EventsIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Rect {...events.page} />
      <Path d={events.header} />
      {events.rings.map(d => (
        <Path key={d} d={d} />
      ))}
    </Icon>
  );
}

export function ChevronRightIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="m9 5.5 6.5 6.5L9 18.5" />
    </Icon>
  );
}

export function ChevronDownIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="m5.5 9 6.5 6.5L18.5 9" />
    </Icon>
  );
}

export function PlusIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="M12 5v14" />
      <Path d="M5 12h14" />
    </Icon>
  );
}

/** A note with its corner turned up: things to stick on a page. */
export function NoteIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="M5 4h14v10l-5 6H5z" />
      <Path d="M19 14h-5v6" />
    </Icon>
  );
}

export function UndoIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="M8.5 5 4.5 9l4 4" />
      <Path d="M4.5 9h9.5a5 5 0 0 1 0 10h-4" />
    </Icon>
  );
}

export function RedoIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="m15.5 5 4 4-4 4" />
      <Path d="M19.5 9H10a5 5 0 0 0 0 10h4" />
    </Icon>
  );
}

export function ChatIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="M20.5 11.5c0 4.1-3.8 7.5-8.5 7.5-1.1 0-2.2-.2-3.2-.5L4 20l1.3-3.7C4.2 15 3.5 13.3 3.5 11.5 3.5 7.4 7.3 4 12 4s8.5 3.4 8.5 7.5Z" />
    </Icon>
  );
}

export function PersonAddIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Circle cx={10} cy={8} r={3.75} />
      <Path d="M3 20c0-3.8 3.1-6.3 7-6.3 1.5 0 2.9.4 4 1" />
      <Path d="M18.5 13.5v6" />
      <Path d="M15.5 16.5h6" />
    </Icon>
  );
}

export function ArrowUpIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="M12 19V5.5" />
      <Path d="m6 11 6-6 6 6" />
    </Icon>
  );
}

export function ArrowDownIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="M12 5v13.5" />
      <Path d="m6 13 6 6 6-6" />
    </Icon>
  );
}

export function CopyIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Rect x={8.5} y={8.5} width={11.5} height={11.5} rx={2.5} />
      <Path d="M15.5 5.5V5a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7.5a2 2 0 0 0 2 2h.5" />
    </Icon>
  );
}

/** A ribbon bookmark: the books you want to read. */
export function BookmarkIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="M6.5 4h11v16.5L12 16l-5.5 4.5z" />
    </Icon>
  );
}

export function CrossIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="M6 6l12 12M18 6 6 18" />
    </Icon>
  );
}

export function CheckIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="m5 12.5 4.5 4.5L19 7.5" />
    </Icon>
  );
}

export function BluetoothIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="m7 7.5 10 9-5 4.5v-18l5 4.5-10 9" />
    </Icon>
  );
}

export function CameraIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="M3.5 8.5a2 2 0 0 1 2-2h2.3l1.5-2.5h5.4l1.5 2.5h2.3a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2Z" />
      <Circle cx={12} cy={13} r={3.75} />
    </Icon>
  );
}

/** The phone's light, in the scanners (1.1): a torch with its beam. */
export function TorchIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="M7 3h10v3.5c0 1.8-2 2.6-2 4.5v9a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1v-9c0-1.9-2-2.7-2-4.5V3z" />
      <Path d="M7 6.5h10M12 12.5v2.5" />
    </Icon>
  );
}

export function QrCodeIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Rect x={3.5} y={3.5} width={6.5} height={6.5} rx={1.5} />
      <Rect x={14} y={3.5} width={6.5} height={6.5} rx={1.5} />
      <Rect x={3.5} y={14} width={6.5} height={6.5} rx={1.5} />
      <Path d="M14 14h2.5v2.5H14Z" />
      <Path d="M20.5 14v.01" />
      <Path d="M18.5 18.5h2v2" />
      <Path d="M14 20.5h2" />
    </Icon>
  );
}

export function WrenchIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="M14.5 6.5a4 4 0 0 0 5.2 5.2L12 19.5a2.1 2.1 0 0 1-3-3l7.8-7.7a4 4 0 0 1-2.3-2.3Z" />
      <Path d="M14.5 6.5 17 4l3 3-2.5 2.5" />
    </Icon>
  );
}

/** Settings: a cog with eight teeth (0.10.0, Me's top right). */
export function GearIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Circle cx={12} cy={12} r={3} />
      <Path d="M12 2.5v2.6M12 18.9v2.6M21.5 12h-2.6M5.1 12H2.5M18.7 5.3l-1.8 1.8M7.1 16.9l-1.8 1.8M18.7 18.7l-1.8-1.8M7.1 7.1 5.3 5.3" />
      <Circle cx={12} cy={12} r={6.6} />
    </Icon>
  );
}

export function MoreIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Circle cx={5.5} cy={12} r={1} />
      <Circle cx={12} cy={12} r={1} />
      <Circle cx={18.5} cy={12} r={1} />
    </Icon>
  );
}

export function PencilIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="M15.5 5.5 18.5 8.5" />
      <Path d="M4.5 19.5 5.5 15.5 16 5a2.1 2.1 0 0 1 3 3L8.5 18.5Z" />
    </Icon>
  );
}

/** A marker with its wide end down, over the line it drew. */
export function HighlighterIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="M14.5 3.5 20 9l-8 7.5H8.5v-4Z" />
      <Path d="m8.5 13.5-2.5 3h5" />
      <Path d="M4 20.5h16" />
    </Icon>
  );
}

export function EraserIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="M14 4.5 20 10.5 11.5 19H8l-4-4Z" />
      <Path d="m9 9.5 6 6" />
      <Path d="M11.5 19H20" />
    </Icon>
  );
}

/** A keyboard with an arrow down under it. */
export function HideKeyboardIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="M5 4h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z" />
      <Path d="M7 8h.01M12 8h.01M17 8h.01M8 11.5h8" />
      <Path d="m9.5 19 2.5 2 2.5-2" />
    </Icon>
  );
}

export function MoveIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="M4 8h13" />
      <Path d="m14 4.5 3.5 3.5-3.5 3.5" />
      <Path d="M20 16H7" />
      <Path d="m10 12.5-3.5 3.5 3.5 3.5" />
    </Icon>
  );
}

/** An e-reader: a tall rounded slab with a home dot. */
export function TabletIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Rect x={5.5} y={3} width={13} height={18} rx={2} />
      <Path d="M8.5 6.5h7M8.5 9.5h7M8.5 12.5h5" />
      <Circle cx={12} cy={18} r={0.8} />
    </Icon>
  );
}

/** Headphones, for audiobooks. */
export function HeadphonesIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="M4.5 16v-3a7.5 7.5 0 0 1 15 0v3" />
      <Rect x={3.5} y={14.5} width={4} height={6} rx={1.5} />
      <Rect x={16.5} y={14.5} width={4} height={6} rx={1.5} />
    </Icon>
  );
}

/** Bloom: a small five-petal flower. */
export function BloomIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Circle cx={12} cy={12} r={2} />
      {[0, 72, 144, 216, 288].map(angle => (
        <Ellipse
          key={angle}
          cx={12}
          cy={6.2}
          rx={2.6}
          ry={3.6}
          transform={`rotate(${angle} 12 12)`}
        />
      ))}
    </Icon>
  );
}

export function LockIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="M6.5 10.5h11v9h-11Z" />
      <Path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
    </Icon>
  );
}

/** A printed book in a few plain strokes, for the Print choice on onboarding. */
export function PrintBookIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="M6.5 3.5h12v14h-12a2 2 0 0 0-2 2v-14a2 2 0 0 1 2-2Z" />
      <Path d="M4.5 19.5a2 2 0 0 0 2 1h12v-3" />
      <Path d="M9 8h6" />
    </Icon>
  );
}

/** Lend (2026-12-02): a book handed on, with an arrow out. */
export function LendIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="M5.5 4.5h8v15h-8a1.5 1.5 0 0 1-1.5-1.5v-12a1.5 1.5 0 0 1 1.5-1.5Z" />
      <Path d="M8 8.5h3" />
      <Path d="M16 12h5" />
      <Path d="M18.5 9.5 21 12l-2.5 2.5" />
    </Icon>
  );
}

/** The bell on Log (0.12.0): what's waiting for you. */
export function BellIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15Z" />
      <Path d="M10 20.5a2.2 2.2 0 0 0 4 0" />
    </Icon>
  );
}

/** A book's barcode, for Scan a book (0.12.0). */
export function BarcodeIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="M4 6v12" />
      <Path d="M7.5 6v12" />
      <Path d="M10 6v12" />
      <Path d="M13.5 6v12" />
      <Path d="M16 6v12" />
      <Path d="M20 6v12" />
    </Icon>
  );
}

export function SearchIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Circle cx="10.5" cy="10.5" r="6" />
      <Path d="m15 15 5 5" />
    </Icon>
  );
}

/** A quill: new authors, among the reading goals (1.2). */
export function QuillIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="M20 4C12 4 7 9 6.5 16.5M20 4c0 7-4 11-13.5 12.5M4.5 20.5 14 10" />
    </Icon>
  );
}

/** A calendar page with a tick: days a week, among the reading goals (1.2). */
export function DaysIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Rect x="4" y="5.5" width="16" height="14.5" rx="2.5" />
      <Path d="M4 10h16M8.5 3.5v4M15.5 3.5v4M8.5 14.5l2.5 2.5 4.5-4.5" />
    </Icon>
  );
}

export function ClockIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Circle cx="12" cy="12" r="8.5" />
      <Path d="M12 7.5V12l3 2" />
    </Icon>
  );
}

/** The Log reading disc's hub: start or resume the timer (1.0.0). */
export function PlayIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="M8 5.5v13l10.5-6.5Z" />
    </Icon>
  );
}

/** Email, on Send feedback (1.1). */
export function MailIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="M5.5 5.5h13a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2Z" />
      <Path d="m4 7 8 6 8-6" />
    </Icon>
  );
}

/** The project's page for developers, on Send feedback (1.1). */
export function CodeIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="m8.5 7.5-5 4.5 5 4.5" />
      <Path d="m15.5 7.5 5 4.5-5 4.5" />
      <Path d="m13.5 5-3 14" />
    </Icon>
  );
}

/** The disc's hub while the timer runs, and the nav dial while a session waits (1.0.0). */
export function PauseIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="M9 6v12" />
      <Path d="M15 6v12" />
    </Icon>
  );
}

export function QuoteIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="M5 17c0-4 1.5-7 4.5-8.5" />
      <Path d="M5 17h4v-4H5" />
      <Path d="M13 17c0-4 1.5-7 4.5-8.5" />
      <Path d="M13 17h4v-4h-4" />
    </Icon>
  );
}

export function PaletteIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.2 0 1.8-.8 1.8-1.7 0-1.4-1.1-1.5-1.1-2.7 0-.9.8-1.6 1.8-1.6H17a3.5 3.5 0 0 0 3.5-3.5c0-4.2-3.8-7.5-8.5-7.5Z" />
      <Circle cx={7.8} cy={11.5} r={0.9} />
      <Circle cx={10.3} cy={7.6} r={0.9} />
      <Circle cx={15} cy={7.8} r={0.9} />
    </Icon>
  );
}

/** A phone shaking: haptics. */
export function VibrateIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Rect x={8} y={4} width={8} height={16} rx={2} />
      <Path d="M4.5 9v6M19.5 9v6M1.8 10.5v3M22.2 10.5v3" />
    </Icon>
  );
}

/** Help: a question mark in a circle. */
/** An i in a ring: what this is and how it works. */
export function InfoIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Circle cx={12} cy={12} r={9} />
      <Path d="M12 11v5.5" />
      <Path d="M12 7.6v.1" />
    </Icon>
  );
}

export function HelpIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Circle cx={12} cy={12} r={8.5} />
      <Path d="M9.6 9.6a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.2-2.4 3.7" />
      <Path d="M12 17h.01" />
    </Icon>
  );
}

export function ShieldIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="M12 3.5 19 6v5.5c0 4.4-2.9 7.6-7 9-4.1-1.4-7-4.6-7-9V6Z" />
      <Path d="m9 12 2.2 2.2L15.2 10" />
    </Icon>
  );
}

/** The Edit menu's own (1.2): a page, finished, read again, a rating, add to a list, look up, remove. */
export function PageIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="M6 3.5h8l4 4v13H6Z" />
      <Path d="M14 3.5v4h4" />
      <Path d="M9 13h6" />
      <Path d="M9 16.5h4" />
    </Icon>
  );
}

export function FinishedIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Circle cx={12} cy={12} r={8.5} />
      <Path d="m8.5 12 2.5 2.5 4.5-5" />
    </Icon>
  );
}

export function AgainIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="M4.5 12a7.5 7.5 0 1 0 2.700-5.800L4.5 8.5" />
      <Path d="M4.5 4.5v4h4" />
    </Icon>
  );
}

export function StarIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="m12 3.5 2.600 5.300 5.900.9-4.300 4.100 1 5.800-5.200-2.700-5.200 2.700 1-5.800-4.300-4.100 5.900-.9Z" />
    </Icon>
  );
}

export function ListAddIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="M4 6.5h12" />
      <Path d="M4 12h12" />
      <Path d="M4 17.5h6" />
      <Path d="M17.5 14.5v6" />
      <Path d="M14.5 17.5h6" />
    </Icon>
  );
}

export function LookUpIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="M12 4v10" />
      <Path d="m8 10.5 4 4 4-4" />
      <Path d="M4 16v4h16v-4" />
    </Icon>
  );
}

export function TrashIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="M5 7h14" />
      <Path d="M10 4h4" />
      <Path d="m7 7 1 13h8l1-13" />
      <Path d="M10.5 11v5" />
      <Path d="M13.5 11v5" />
    </Icon>
  );
}

/** The other menus' own (1.2): a photo, online, text, a person, taken out, hidden, shown, blocked, reported, no date, joined. */
export function PhotoIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Rect x={3.5} y={4.5} width={17} height={15} rx={2} />
      <Circle cx={8.5} cy={9.5} r={1.5} />
      <Path d="m4 17 5-4.5 3.5 3 3.5-4 4.5 4.5" />
    </Icon>
  );
}

/** A smile: the look of a profile, in setup. */
export function SmileIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Circle cx={12} cy={12} r={8.5} />
      <Path d="M8.500 14.200c.9 1.200 2.100 1.800 3.500 1.800s2.600-.6 3.500-1.800" />
      <Path d="M9.200 9.700h.01M14.800 9.700h.01" />
    </Icon>
  );
}

/** Rings round a middle: the reading goals, in setup. */
export function TargetIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Circle cx={12} cy={12} r={8.5} />
      <Circle cx={12} cy={12} r={4.8} />
      <Circle cx={12} cy={12} r={1} />
    </Icon>
  );
}

/** Waves both ways from a middle: what phones nearby see, in setup. */
export function NearbyIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Circle cx={12} cy={12} r={1.5} />
      <Path d="M8.500 15.500a5 5 0 0 1 0-7M15.500 8.500a5 5 0 0 1 0 7" />
      <Path d="M5.600 18.400a9 9 0 0 1 0-12.800M18.400 5.600a9 9 0 0 1 0 12.800" />
    </Icon>
  );
}

export function GlobeIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Circle cx={12} cy={12} r={8.5} />
      <Path d="M3.5 12h17" />
      <Path d="M12 3.5c2.4 2.4 3.5 5.2 3.5 8.5s-1.1 6.1-3.5 8.5c-2.4-2.4-3.5-5.2-3.5-8.5s1.1-6.1 3.5-8.5Z" />
    </Icon>
  );
}

export function TextIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="M5 6.5h14" />
      <Path d="M5 11h14" />
      <Path d="M5 15.5h9" />
    </Icon>
  );
}

/** Typing, beside the pens on a sticky note. */
export function TypeIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="M5.5 8V5.5h13V8" />
      <Path d="M12 5.5v13" />
      <Path d="M9.5 18.5h5" />
    </Icon>
  );
}

export function PersonIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Circle cx={12} cy={8} r={4} />
      <Path d="M4.5 20.5c0-4 3.3-6.5 7.5-6.5s7.5 2.5 7.5 6.5" />
    </Icon>
  );
}

export function PersonOffIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Circle cx={10} cy={8} r={3.75} />
      <Path d="M3 20c0-3.8 3.1-6.3 7-6.3 1.5 0 2.9.4 4 1" />
      <Path d="M15.5 17h6" />
    </Icon>
  );
}

export function EyeIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="M3 12c2-3.8 5.2-6 9-6s7 2.2 9 6c-2 3.8-5.2 6-9 6s-7-2.2-9-6Z" />
      <Circle cx={12} cy={12} r={2.5} />
    </Icon>
  );
}

export function EyeOffIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="M3 12c2-3.8 5.2-6 9-6s7 2.2 9 6c-2 3.8-5.2 6-9 6s-7-2.2-9-6Z" />
      <Path d="M5 19.5 19 4.5" />
      <Circle cx={12} cy={12} r={2.5} />
    </Icon>
  );
}

export function BlockIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Circle cx={12} cy={12} r={8.5} />
      <Path d="m6 6 12 12" />
    </Icon>
  );
}

export function FlagIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="M6 21V4" />
      <Path d="M6 4.5h11.5l-2.5 4 2.5 4H6" />
    </Icon>
  );
}

export function NoDateIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Rect x={4} y={5.5} width={16} height={15} rx={2} />
      <Path d="M4 10.5h16" />
      <Path d="M8.5 3.5v4" />
      <Path d="M15.5 3.5v4" />
      <Path d="m10 13.5 4 4" />
      <Path d="m14 13.5-4 4" />
    </Icon>
  );
}

export function JoinIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="M4 5h4c3 0 4 7 8 7h4" />
      <Path d="M4 19h4c3 0 4-7 8-7" />
      <Path d="m17 9 3 3-3 3" />
    </Icon>
  );
}
