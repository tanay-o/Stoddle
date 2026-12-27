// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The nav dial: one round button at the bottom of every tab, in place of a tab bar.
 *
 * - It glows faintly at rest. Hold it and the screen dims warmly while your gems (the tabs you have
 *   earned and kept on, see `domain/gems`) travel out of its centre onto a semicircle. Turn your thumb around it to light a gem. Lift to
 *   go there; lift near the centre to cancel. The button flows into the tab you are on,
 *   then into the gem under the thumb (`DialFluid`).
 * - What waits is a ring in its kind's colour, and a number inside the gem (`DialRings`). At rest
 *   the button wears the other tabs' colours; opened, they go out with the gems.
 * - Its icon is the tab under the thumb, else the open one, and the edge swipe's colours play as it
 *   changes (`DialTabFace`). Why the mist has a colour stands above whatever is out (`DialMistLabel`).
 * - Tap it and the fan stays open: tap a tab, turn the dial, or tap outside to close.
 * - A screen's own gems, the secondary nav (0.15.0), rest round the dial a little nearer its centre
 *   and stay; scrolling the screen down hides them and back up shows them again
 *   (`useDialScroll`). Held or open, the fan shows no outer ring at first: rest the thumb on a
 *   tab's gem for `SUB_GEM_HOLD_MS` (or long-press it in the tapped-open fan) and, with a buzz, its
 *   gems come out on an outer ring above the tabs. After that, any tab the thumb moves onto shows
 *   its own there at once. Lift on one to go to the tab and run it.
 * - From late December to the end of January its face takes turns with the year (F22): a tap on the
 *   year opens the goals questions, and holding it still opens the fan.
 * - Bloom earned: its face turns into the flower and the amount for a moment as one soft pulse goes
 *   out from under it (`useBloomSignal`).
 * - Screen readers get an adjustable control: swipe up or down to change tab.
 *
 * The thumb is tracked on the UI thread by Gesture Handler, and the geometry is in `domain/dial`.
 */
import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ComponentType } from 'react';
import {
  AccessibilityInfo,
  BackHandler,
  Platform,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import type { AccessibilityActionEvent, ViewStyle } from 'react-native';
import { CommonActions } from '@react-navigation/native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import {
  GestureDetector,
  useCompetingGestures,
  usePanGesture,
  useTapGesture,
} from 'react-native-gesture-handler';
import { useKeyboardState } from 'react-native-keyboard-controller';
import Animated, {
  Extrapolation,
  ReduceMotion,
  interpolate,
  useAnimatedProps,
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import Svg, {
  Circle,
  Defs,
  LinearGradient,
  Path,
  RadialGradient,
  Stop,
} from 'react-native-svg';

import {
  flickStep,
  flickTilt,
  litDashOffset,
  spreadFor,
  optionAngles,
  optionOffset,
  optionTravel,
  INTRO,
  OUTER,
  REST_RADIUS,
  SUB_GEM_HOLD_MS,
  pickRings,
  ringAngles,
  ringEdge,
  spreadAt,
  trackArc,
} from '../domain/dial';
import { inRingOrder } from '../domain/friendsBar';
import type { WaitingKind } from '../domain/friendsBar';
import { DialMist } from '../ui/DialMist';
import { DiscWipe } from '../ui/DiscWipe';
import { READOUT_IN_MS, READOUT_MOVE_MS } from '../domain/motionValues';
import { dialBottom, dialSpace, liftedMist } from '../ui/dialInset';
import { PauseIcon } from '../ui/icons';
import { edgesChangeTabs, tabAfter } from '../domain/edgeSwipe';
import { useLog } from '../stores/log';
import { duration, ease, motionTiming, spring } from '../ui/motion';
import { haptics } from '../ui/haptics';
import {
  CircleTabIcon,
  EventsTabIcon,
  LogTabIcon,
  MessagesTabIcon,
} from '../ui/TabIcons';
import type { TabIconProps } from '../ui/TabIcons';
import { makeStyles, sizes, spacing, useColors } from '../ui/theme';
import { spokenBadge, tabLabel, withoutGemCounts } from './tabBadges';
import type { TabBadge, TabName } from './tabBadges';
import { useLogPage } from '../stores/logPage';
import { useGoalsPage } from '../stores/goalsPage';
import { useScanMist } from '../stores/scanMist';
import {
  useCurrentPageGems,
  useCurrentPageOwner,
  usePageGemsByRoute,
  usePageGemsByTab,
  useDialScrollSignal,
} from './dialPageGems';
import { MeProfileIcon } from './MeProfileIcon';
import { DialFluid } from './DialFluid';
import {
  COUNTED_ICON,
  COUNTED_LIFT,
  DIAL_BED,
  DialRing,
  GEM_BED,
  GemCount,
  GemRing,
} from './DialRings';
import { DialMistLabel } from './DialMistLabel';
import { DialSwipeFace } from './DialSwipeFace';
import { DialTabFace } from './DialTabFace';
import { goToTab, openScreen } from './goToTab';
import { GOES_BACK, OLD_CLOSES, dropSweep, useTabSwipe } from './tabSwipe';
import { TAB_GEMS, TAB_ROOTS } from './tabGems';
import { openLogFor } from './log/openLog';
import { BloomBurst } from './BloomBurst';
import { DialBloomFace } from './DialBloomFace';
import { DialYearFace, YearDisc } from './goals/DialYearFace';
import type { DialYear } from './goals/useDialYear';
import { DialReadout, readoutSize } from './DialReadout';
import { useBloomSignal } from './useBloomSignal';
import { useSubGemDwell } from './useSubGemDwell';
import { MistCapsule } from './MistCapsule';
import { useMistTone } from './useMistTone';
import { isNearbyScreen } from './nearbyScreens';
import { useWalkthroughs } from '../stores/walkthroughs';
import {
  useRegisterWalkthroughFan,
  useRegisterWalkthroughRect,
} from './walkthrough/targets';
import type { PageGem, PageGems } from './dialPageGems';

const ICONS: Record<TabName, ComponentType<TabIconProps>> = {
  Circles: CircleTabIcon,
  Log: LogTabIcon,
  Events: EventsTabIcon,
  Messages: MessagesTabIcon,
  // The profile you're on: its emoji on its colour (0.11.1).
  Me: MeProfileIcon,
};

const DIAL = sizes.dial;
const OPTION = sizes.dialOption;
const ICON = sizes.rowIcon;
/** Lifting within this distance of the centre cancels. */
const DEAD_ZONE = 28;
/** Holding this long opens the fan; a quicker press is a tap. */
const HOLD_MS = 220;
/** How far apart, in progress, each gem leaves the dial, from left to right. */
const STAGGER = 0.06;
const DOT = 8;
/** Little enough that the lit tab never touches the next one. */
const LIT_SCALE = 1.07;
/** The button while the dial is held or open: most of it has flowed into the tab's own. */
const SMALL = 0.66;
/** It grows back out of the tab chosen as that folds into it, a little past its size. */
const GROWS = {
  mass: 1,
  stiffness: 190,
  damping: 15,
  reduceMotion: ReduceMotion.Never,
};
/** How far the button leans while a flick is under way, in degrees. */
const FLICK_TILT = 6;
/** A flick starts once the thumb has gone this far sideways, before the hold could begin. */
const FLICK_START = 12;
/** Moving this far up or down first is not a flick. */
const FLICK_FAIL_Y = 14;

/** Gems arrive with the kit's small pop; the press and the lean settle with its glide. */
const OPEN_SPRING = spring.pop;
const SNAP_SPRING = spring.glide;
const CLOSE = motionTiming('standard', 'in', false);
/** With Reduce Motion the fan only cross-fades, so these ignore the system setting on purpose. */
const FADE = motionTiming('quick', 'out', true);
/** The name on the open dial: its fade in, and its move over a tab's own gems (1.1). */
const READOUT_IN = {
  duration: READOUT_IN_MS,
  easing: ease.inOut,
  reduceMotion: ReduceMotion.Never,
};
const READOUT_MOVE = { ...READOUT_IN, duration: READOUT_MOVE_MS };
const LIT = { duration: duration.quick, reduceMotion: ReduceMotion.Never };
/** The glow round the dial: faint at rest, brighter while the gems are out. */
const GLOW = DIAL * 1.9;
const GLOW_REST = 0.45;
/** The glow behind a lit gem: how far across it is, and how strong at its brightest. */
const GEM_GLOW = OPTION * 1.8;
const GEM_GLOW_PEAK = 0.8;
/** The track runs flat to its end gems' outer edges, then fades away over this much. */
const TRACK_TAIL = 14;
const TRACK_OPACITY = 0.7;
/** The lit stretch of the track: how far past each side of the lit gem's disc it reaches. */
const LIT_PAST = 8;
const LIT_STRETCH = OPTION * LIT_SCALE + LIT_PAST * 2;
const LIT_WIDTH = 2;

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** `intro`: the fan opened by itself at launch, and folds back on its own. */
type Mode = 'closed' | 'held' | 'sticky' | 'intro';

/** The intro plays once per launch, not each time the tabs mount (after onboarding, say). */
let introPlayed = false;

/** Lets the intro play again. For tests only. */
export function resetDialIntro(): void {
  introPlayed = false;
}

/** The space the dial takes at the bottom of a screen (see `ui/dialInset`). */
export { dialSpace };

/**
 * The extra room a screen with its own gems keeps clear above the dial's space, so the arc of gems
 * round the dial never covers what it shows.
 */
export const PAGE_GEMS_SPACE = REST_RADIUS + OPTION / 2 - DIAL / 2 + spacing.sm;

/** The room for the label that says why the mist has a colour, over a screen's own gems. */
export const MIST_LABEL_SPACE = sizes.minTap - spacing.md + spacing.sm;

/**
 * Each tab's scene style: plain paper, the full height. The dial floats over it with only its mist
 * behind it (`DialMist`), and each screen pads its own content to end above it (`useDialInset`).
 */
export function dialSceneStyle(paper: string): ViewStyle {
  return { backgroundColor: paper };
}

const NONE: TabName[] = [];
const NO_KINDS: WaitingKind[] = [];

/** The bit of a navigator's state the dial walks to find a tab's open screen. */
interface RouteLike {
  key?: string;
  state?: { index?: number; routes?: RouteLike[] };
}

/** The key of the screen open inside a tab: the focused route all the way down its stacks. */
function openScreenKey(route: RouteLike | undefined): string | undefined {
  let at = route;
  while (at?.state?.routes?.length) {
    const { routes, index } = at.state;
    at = routes[index ?? routes.length - 1];
  }
  return at?.key;
}

/**
 * The gems of the screen a tab has open, null when that screen has none, and undefined when the
 * tab has no screen we know of. A tab nothing has navigated inside yet has no stack in the state,
 * even once its screens are drawn, so then it is the gems listed under the tab.
 */
function tabPageGems(
  route: RouteLike | undefined,
  byRoute: Readonly<Record<string, PageGems>>,
  byTab: Readonly<Record<string, PageGems>>,
): PageGems | null | undefined {
  if (!route) return null;
  if (!route.state) return route.key ? byTab[route.key] : undefined;
  const key = openScreenKey(route);
  return (key && byRoute[key]) || null;
}

export interface NavDialProps extends BottomTabBarProps {
  badges: Partial<Record<TabName, TabBadge>>;
  /** The tabs on the dial, in order: your gems. Left out, every tab. */
  gems?: TabName[];
  /** Gems earned since the last launch: they come out last in the intro, ringed in gilt. */
  fresh?: TabName[];
  /** The intro has shown every gem. */
  onIntroShown?: () => void;
  /** The year taking turns with the open tab's icon, late December to January (F22). */
  year?: DialYear | null;
  /** How many times each tab's icon has played; a change plays the face icon. */
  plays: Partial<Record<string, number>>;
  /**
   * Play the launch intro: the half-page rises from the bottom, the dial appears, the tabs fan out
   * for a second, and all fold back into the dial. It plays once per launch, the first time this
   * is true.
   */
  intro?: boolean;
  /** False while something covers the dial, so Bloom earned waits for it (the launch reveal). */
  signalReady?: boolean;
}

export function NavDial({
  state,
  navigation,
  descriptors,
  badges,
  plays,
  intro = false,
  gems,
  year = null,
  fresh = NONE,
  onIntroShown,
  signalReady = true,
}: NavDialProps) {
  const colors = useColors();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { width, height, fontScale } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const keyboardUp = useKeyboardState(keyboard => keyboard.isVisible);

  const routeNames = state.routes.map(route => route.name as TabName);
  // Hidden or unearned tabs stay with the navigator, so jumps to them still work.
  const names = (gems ?? routeNames).filter(name => routeNames.includes(name));
  const currentName = routeNames[state.index];
  /** The open tab's place on the dial, or -1 when it isn't on the dial. */
  const current = names.indexOf(currentName);
  const options = descriptors[state.routes[state.index].key].options;
  // A conversation gets the whole screen: the dial would cover its message field. Read from the
  // navigation state, so it is back on a page opened from the conversation, such as the person's.
  // A friend's page has its own button at the foot, in the dial's place (F28).
  const messagesPage =
    currentName === 'Messages'
      ? openScreen(state.routes[state.index])
      : undefined;
  const inConversation =
    messagesPage === 'Direct' || messagesPage === 'Waiting';
  // On a screen that works over the nearby mesh, the mist shows how nearby sync is.
  const mistTone = useMistTone(
    isNearbyScreen(currentName, openScreen(state.routes[state.index])),
  );
  // The book scanner's colour comes first: its box says why (1.1).
  const scanMist = useScanMist(s => s.mist);
  // Log reading's disc stands in for the dial while it shows (1.0.0).
  const discShown = useLogPage(s => s.discShown);
  // A reading session waiting: a page put away holding something, or a saved timer.
  const logOpen = useLogPage(s => s.open);
  const logMinimized = useLogPage(s => s.minimized);
  const logHolds = useLogPage(s => s.holds);
  const timerBook = useLog(s => s.timer?.bookId ?? null);
  const waitingBook = logOpen
    ? logMinimized && logHolds?.()
      ? logOpen.bookId
      : null
    : timerBook;
  const waitingRef = useRef(waitingBook);
  waitingRef.current = waitingBook;
  const hidden =
    discShown ||
    keyboardUp ||
    inConversation ||
    StyleSheet.flatten(options.tabBarStyle as ViewStyle)?.display === 'none';

  // The fan shrinks on narrow phones so its outer tabs keep a side gutter.
  const radius = Math.min(
    sizes.dialRadius,
    width / 2 - OPTION / 2 - spacing.md - spacing.row,
  );
  const plateRadius = radius + OPTION / 2 + spacing.md;
  // The secondary ring sits a ringed gem's width further out, kept inside the screen's sides.
  const outerRadius = radius + GEM_BED + spacing.sm;
  const outerPlate = outerRadius + OPTION / 2 + spacing.md;
  const outerEdge = ringEdge(outerRadius, width / 2 - OPTION / 2 - spacing.md);
  /** A held thumb further out than this picks from the secondary ring. */
  const split = (radius + outerRadius) / 2;
  const spread = spreadFor(names.length);
  const angles = useMemo(
    () => optionAngles(names.length, spreadFor(names.length)),
    [names.length],
  );
  // At launch the gems you had come out first, then any new ones.
  const launchOrder = useMemo(() => {
    const old = names.filter(name => !fresh.includes(name));
    const added = names.filter(name => fresh.includes(name));
    return [...old, ...added];
  }, [names, fresh]);
  const newGem = names.find(name => fresh.includes(name)) ?? null;
  const bottom = dialBottom(insets.bottom);
  const centreFromBottom = bottom + DIAL / 2;
  // The name sits over the tabs, and over the outer ring while that is out, so it is never under
  // the hand. The mist rises to stand behind it.
  const overGems = centreFromBottom + (GEM_BED * LIT_SCALE) / 2 + spacing.sm;
  const readoutBottom = overGems + radius;
  const readoutLift = outerRadius - radius;
  const readoutHeight = readoutSize(fontScale).height;
  const mistOver = liftedMist(readoutBottom + readoutHeight);
  const mistOverRing = liftedMist(readoutBottom + readoutLift + readoutHeight);

  // A screen's own gems (the book view's + / Edit / Move) rest round the dial; holding it or
  // opening it swaps them for the tabs. They travel out of the centre when a screen sets them and
  // back in when it lets them go.
  const page = useCurrentPageGems();
  const pageOwner = useCurrentPageOwner();
  const byRoute = usePageGemsByRoute();
  const byTab = usePageGemsByTab();
  const [shownPage, setShownPage] = useState<PageGems | null>(page);
  const pageIn = useSharedValue(0);
  // The latest gems, so a late "closed" callback can't clear gems a screen has set since.
  const pageRef = useRef(page);
  pageRef.current = page;
  const clearPage = useCallback(() => {
    if (!pageRef.current) setShownPage(null);
  }, []);
  useEffect(() => {
    if (page) setShownPage(page);
  }, [page]);

  // They stay for as long as the screen does (user, 2026-12-26): only its own scrolling hides them,
  // and the open fan covers for them. With a screen reader on they always stay.
  const [screenReader, setScreenReader] = useState(false);
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isScreenReaderEnabled?.()
      .then(on => {
        if (live) setScreenReader(on);
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.(
      'screenReaderChanged',
      setScreenReader,
    );
    return () => {
      live = false;
      sub?.remove();
    };
  }, []);
  const [resting, setResting] = useState(true);
  // A new screen shows its own, and so does a walkthrough, whose steps point at them.
  const walkthroughOn = useWalkthroughs(s => s.active !== null);
  useEffect(() => {
    if (pageOwner) setResting(true);
  }, [pageOwner, screenReader, walkthroughOn]);
  // Scrolling the screen hides them on the way down and brings them back on the way up
  // (`useDialScroll`).
  useDialScrollSignal(signal => {
    if (screenReader || walkthroughOn) return;
    setResting(signal === 'show');
  });
  const restingShown = page !== null && resting;
  useEffect(() => {
    if (restingShown) {
      pageIn.value = reduceMotion
        ? withTiming(1, FADE)
        : withSpring(1, OPEN_SPRING);
    } else {
      pageIn.value = withTiming(0, reduceMotion ? FADE : CLOSE, done => {
        if (done) scheduleOnRN(clearPage);
      });
    }
  }, [restingShown, pageIn, reduceMotion, clearPage]);
  const pageCount = shownPage?.gems.length ?? 0;
  const pageAngles = useMemo(
    () => optionAngles(pageCount, spreadAt(pageCount, REST_RADIUS)),
    [pageCount],
  );

  /** How far over the dial's middle this screen's own gems reach. */
  const pageTop = Math.max(
    DIAL_BED / 2,
    ...(shownPage?.gems ?? []).map(
      (gem, i) =>
        REST_RADIUS * Math.sin((pageAngles[i] * Math.PI) / 180) +
        (gem.kinds?.length ? GEM_BED : OPTION) / 2,
    ),
  );
  const mistAmount = useSharedValue(0);

  const [mode, setMode] = useState<Mode>('closed');
  const modeRef = useRef<Mode>('closed');
  // Each gem's turn to leave the dial, for the neck that follows the open tab's.
  const turnKey = names
    .map((name, i) => (mode === 'intro' ? launchOrder.indexOf(name) : i))
    .join();
  const turns = useMemo(() => turnKey.split(',').map(Number), [turnKey]);
  const [lit, setLit] = useState(-1);
  /** The tab just chosen, until it is the open one: the button keeps its icon meanwhile. */
  const [chosen, setChosen] = useState<number | null>(null);
  const [chipPlays, setChipPlays] = useState<Partial<Record<string, number>>>(
    {},
  );

  // The outer ring shows the gems of the tab whose gem was held, or of the one the thumb moved onto
  // after that; null while no gem has been held since the fan opened.
  const [outerTab, setOuterTab] = useState<number | null>(null);
  /** A tab's gems for the ring, and whether they are its base set (its screen not drawn yet). */
  const outerOf = (index: number): { page: PageGems | null; base: boolean } => {
    if (index === current) return { page, base: false };
    const route = state.routes.find(r => r.name === names[index]) as
      | RouteLike
      | undefined;
    const open = tabPageGems(route, byRoute, byTab);
    if (open !== undefined) return { page: open, base: false };
    // A tab not opened yet this launch offers its base gems; picking one opens it, then runs it.
    const base = TAB_GEMS[names[index]] ?? [];
    return {
      page: base.length
        ? {
            gems: base.map(gem => ({
              ...gem,
              onPress: () => {},
              badge: badges[names[index]]?.gems?.[gem.key],
              kinds: badges[names[index]]?.gemKinds?.[gem.key],
            })),
          }
        : null,
      base: true,
    };
  };
  const outerPage = outerTab === null ? null : outerOf(outerTab).page;
  const outerCount = outerPage?.gems.length ?? 0;
  const outerCentre = angles[outerTab ?? current] ?? 90;
  const outerAngles = useMemo(
    () =>
      ringAngles(
        outerCount,
        spreadAt(outerCount, outerRadius),
        outerCentre,
        outerEdge,
      ),
    [outerCount, outerRadius, outerCentre, outerEdge],
  );
  // The thumb's pick runs on the UI thread, so it knows every tab's ring there: how many gems each
  // tab offers, and which tab's ring is out (-1 for none).
  const ringCounts = names.map((_, i) => outerOf(i).page?.gems.length ?? 0);
  const ringKey = ringCounts.join(',');
  const ringCountsUI = useSharedValue(ringCounts);
  const ringTabUI = useSharedValue(-1);
  useEffect(() => {
    ringCountsUI.value = ringKey ? ringKey.split(',').map(Number) : [];
  }, [ringKey, ringCountsUI]);
  const outerRef = useRef({ tab: outerTab, outerOf });
  outerRef.current = { tab: outerTab, outerOf };

  // A base gem picked for a tab not opened yet: it runs once that tab's screen has set its gems.
  const [pending, setPending] = useState<{ tab: TabName; key: string } | null>(
    null,
  );
  useEffect(() => {
    if (!pending) return;
    const route = state.routes.find(r => r.name === pending.tab) as
      | RouteLike
      | undefined;
    const gem = tabPageGems(route, byRoute, byTab)?.gems.find(
      g => g.key === pending.key,
    );
    if (gem) {
      setPending(null);
      gem.onPress();
    }
  }, [pending, byRoute, byTab, state.routes]);
  // It gives up if the screen never offers that gem (an Events screen for a non-admin, say).
  useEffect(() => {
    if (!pending) return;
    const timer = setTimeout(() => setPending(null), 3000);
    return () => clearTimeout(timer);
  }, [pending]);

  const progress = useSharedValue(0);
  const litIndex = useSharedValue(-1);
  /** The gem the button flows into with no thumb on one (`DialFluid`). */
  const fluidHome = useSharedValue(current);
  const held = useSharedValue(1);
  const tilt = useSharedValue(0);
  // The launch intro only: the half-page's own fade, which keeps it full size, and how bright a
  // new gem's gilt ring is. The dial stays as it is throughout.
  const introPlate = useSharedValue(0);
  const glint = useSharedValue(0);
  const introLaunch = useSharedValue(0);
  const [introNote, setIntroNote] = useState(false);

  const changeMode = useCallback(
    (next: Mode) => {
      modeRef.current = next;
      setMode(next);
      if (next === 'sticky' && !reduceMotion)
        held.value = withSpring(SMALL, SNAP_SPRING);
    },
    [held, reduceMotion],
  );

  // A gem held long enough brings out its tab's ring; after that, each tab the thumb moves onto.
  const dwell = useSubGemDwell(SUB_GEM_HOLD_MS, (tab, first) => {
    const at = modeRef.current;
    if (at !== 'held' && at !== 'sticky') return;
    ringTabUI.value = tab;
    setOuterTab(tab);
    if (first) haptics.reveal();
  });
  /** No outer ring, and the next one waits for a hold again. */
  const putRingAway = useCallback(() => {
    dwell.reset();
    ringTabUI.value = -1;
    setOuterTab(null);
  }, [dwell, ringTabUI]);

  const currentRef = useRef(current);
  currentRef.current = current;
  const showFan = useCallback(() => {
    setChosen(null);
    progress.value = reduceMotion
      ? withTiming(1, FADE)
      : withSpring(1, OPEN_SPRING);
  }, [progress, reduceMotion]);

  /** `to` is the tab chosen, which the button keeps hold of as the gems fold. */
  const hideFan = useCallback(
    (to?: number) => {
      if (to !== undefined) fluidHome.value = to;
      setChosen(to === undefined || to === currentRef.current ? null : to);
      progress.value = withTiming(0, reduceMotion ? FADE : CLOSE);
      held.value = reduceMotion ? 1 : withSpring(1, GROWS);
      litIndex.value = -1;
      setLit(-1);
    },
    [progress, held, litIndex, fluidHome, reduceMotion],
  );

  // The open tab's gem, each time the fan opens and after a jump from another screen. A choice
  // moves it at once (`choose`), so it folds back in with the gem chosen.
  const opened = mode !== 'closed';
  useEffect(() => {
    fluidHome.value = current;
    setChosen(null);
  }, [current, fluidHome]);
  // Not on closing: the tab chosen may not be the open one yet, and the drop would jump back.
  useEffect(() => {
    if (opened) fluidHome.value = currentRef.current;
  }, [opened, fluidHome]);

  // The name fades in by itself and moves up slowly for a tab's own gems. When the ring is out from
  // the start it is simply there, and closing leaves it where it is while it fades.
  const ringOut = outerCount > 0;
  const readoutIn = useSharedValue(0);
  const readoutUp = useSharedValue(0);
  const readoutMode = useRef<Mode>('closed');
  useEffect(() => {
    const opening = readoutMode.current === 'closed' && mode !== 'closed';
    readoutMode.current = mode;
    if (mode === 'closed') {
      readoutIn.value = withTiming(0, reduceMotion ? FADE : CLOSE);
      return;
    }
    if (opening)
      // At launch it keeps up with the quick intro.
      readoutIn.value =
        mode === 'intro' ? 1 : withTiming(1, reduceMotion ? FADE : READOUT_IN);
    const to = ringOut ? 1 : 0;
    readoutUp.value =
      opening || reduceMotion ? to : withTiming(to, READOUT_MOVE);
  }, [mode, ringOut, reduceMotion, readoutIn, readoutUp]);

  /** Goes to a gem's tab the way the stock tab bar does, so listeners and pop-to-top still work. */
  const go = useCallback(
    (index: number, after?: () => void, params?: object) =>
      goToTab({ navigation, state }, names[index], after, params),
    [navigation, state, names],
  );

  const introTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const introRunning = useRef(false);
  /** Ends the intro wherever it is: the dial shows, and the half-page goes with the fan. */
  const stopIntro = useCallback(() => {
    introTimers.current.forEach(clearTimeout);
    introTimers.current = [];
    if (!introRunning.current) return;
    introRunning.current = false;
    introPlate.value = withTiming(0, FADE);
    introLaunch.value = 0;
    glint.value = 0;
    setIntroNote(false);
    onIntroShown?.();
  }, [introPlate, introLaunch, glint, onIntroShown]);
  // Unmounting only clears the timers. It mustn't hang on `stopIntro`, whose identity can change.
  useEffect(() => {
    const timers = introTimers;
    return () => timers.current.forEach(clearTimeout);
  }, []);

  const close = useCallback(
    (feel: boolean) => {
      stopIntro();
      if (feel) haptics.cancel();
      hideFan();
      changeMode('closed');
      putRingAway();
    },
    [stopIntro, hideFan, changeMode, putRingAway],
  );

  const choose = useCallback(
    (index: number) => {
      stopIntro();
      haptics.choose();
      hideFan(index);
      changeMode('closed');
      putRingAway();
      go(index);
    },
    [stopIntro, hideFan, changeMode, putRingAway, go],
  );

  /** Runs gem `index` of the outer ring, going to its tab first when it is another tab's. */
  const chooseOuter = useCallback(
    (index: number, heldTab?: number) => {
      const tab = heldTab ?? outerRef.current.tab ?? -1;
      const gem =
        tab < 0 ? undefined : outerRef.current.outerOf(tab).page?.gems[index];
      const base = tab >= 0 && outerRef.current.outerOf(tab).base;
      stopIntro();
      haptics.choose();
      hideFan(gem ? tab : undefined);
      changeMode('closed');
      putRingAway();
      if (!gem) return;
      if (tab === current) {
        gem.onPress();
      } else {
        const tabName = names[tab];
        if (base) {
          // Its first screen offers these gems, so ask for that screen: the tab may have been
          // opened straight onto another one.
          go(tab, () => setPending({ tab: tabName, key: gem.key }), {
            screen: TAB_ROOTS[tabName],
          });
        } else go(tab, gem.onPress);
      }
    },
    [stopIntro, hideFan, changeMode, putRingAway, current, go, names],
  );

  // Called from the UI thread as the thumb moves.
  const onHoldStart = useCallback(() => {
    // A thumb on the dial takes over from the intro: the fan is already open under it.
    stopIntro();
    haptics.open();
    setLit(-1);
    putRingAway();
    changeMode('held');
  }, [stopIntro, changeMode, putRingAway]);

  // The launch intro, quick and in place: the half-page fades in at full size as the gems fan
  // straight out of the dial, they rest for a moment, then fold straight back as it fades. The dial
  // never moves. No haptics, since nobody touched anything, and no touches are
  // blocked: the scrim lets them through. With Reduce Motion the gems fade instead of travelling.
  useEffect(() => {
    if (!intro || hidden || introPlayed) return;
    introPlayed = true;
    introRunning.current = true;
    changeMode('intro');
    const later = (at: number, run: () => void) =>
      introTimers.current.push(setTimeout(run, at));
    const fade = { duration: INTRO.fadeFor, reduceMotion: ReduceMotion.Never };

    if (newGem) setIntroNote(true);
    introLaunch.value = 1;
    introPlate.value = withTiming(1, fade);
    later(INTRO.fanAt, showFan);
    if (newGem) {
      // The new gem comes out last; its ring turns gilt once it has landed.
      later(INTRO.foldAt - 450, () => {
        glint.value = withTiming(1, {
          duration: 200,
          reduceMotion: ReduceMotion.Never,
        });
      });
    }
    later(INTRO.foldAt, () => {
      const fold = { ...CLOSE, duration: INTRO.foldFor };
      progress.value = withTiming(0, fold);
      introPlate.value = withTiming(0, fold);
      glint.value = withTiming(0, fold);
    });
    later(INTRO.doneAt, () => {
      introTimers.current = [];
      introRunning.current = false;
      introLaunch.value = 0;
      setIntroNote(false);
      changeMode('closed');
      onIntroShown?.();
    });
    // Starts once; anything that ends it early goes through `close`, `choose` or a hold.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intro, hidden]);

  // Moving to another tab some other way ends the intro.
  const introTab = useRef(current);
  useEffect(() => {
    if (introTab.current === current) return;
    introTab.current = current;
    if (modeRef.current === 'intro') close(false);
  }, [current, close]);

  const namesRef = useRef(names);
  namesRef.current = names;
  const onLitChange = useCallback(
    (index: number) => {
      setLit(index);
      // Resting on a tab long enough shows its own gems on the outer ring.
      dwell.lit(index);
      if (index < 0) return;
      haptics.tick();
      if (index >= OUTER) return;
      const name = namesRef.current[index];
      if (name)
        setChipPlays(playsNow => ({
          ...playsNow,
          [name]: (playsNow[name] ?? 0) + 1,
        }));
    },
    [dwell],
  );

  const onHoldEnd = useCallback(
    (index: number, tab: number) => {
      if (index >= OUTER) chooseOuter(index - OUTER, tab);
      else if (index >= 0) choose(index);
      else close(true);
    },
    [choose, chooseOuter, close],
  );

  /** The year showing on the face, or null; it waits while the fan is open. */
  const yearRef = useRef<number | null>(null);
  /** The year that was showing as a swipe began, and which swipe. */
  const sweptYear = useRef<{ id: number; year: number | null }>({
    id: 0,
    year: null,
  });
  const openPages = useCallback(() => {
    if (modeRef.current !== 'closed') {
      close(false);
      return;
    }
    haptics.open();
    putRingAway();
    showFan();
    changeMode('sticky');
  }, [showFan, changeMode, close, putRingAway]);
  const onTap = useCallback(() => {
    // With a session waiting, a tap goes back to it; holding still opens the tabs.
    if (modeRef.current === 'closed' && waitingRef.current) {
      haptics.choose();
      openLogFor(waitingRef.current);
      return;
    }
    if (modeRef.current === 'closed' && yearRef.current !== null) {
      haptics.choose();
      useGoalsPage.getState().show();
      return;
    }
    openPages();
  }, [openPages]);

  // The walkthroughs (spec F10): the basics' tabs step opens the fan as a tap would, but
  // keeps the screen's gems resting for the step after it.
  useRegisterWalkthroughFan(
    useCallback(
      (on: boolean) => {
        if (on && modeRef.current === 'closed') {
          putRingAway();
          showFan();
          changeMode('sticky');
        } else if (!on && modeRef.current !== 'closed') close(false);
      },
      [putRingAway, showFan, changeMode, close],
    ),
  );
  // Where the dial, its fan and the resting gems are, so a walkthrough's hole can go round them.
  const registerRect = useRegisterWalkthroughRect();
  const pageKeys = page?.gems.map(gem => gem.key).join(',') ?? '';
  useEffect(() => {
    if (hidden) return undefined;
    const centreX = width / 2;
    const centreY = height - centreFromBottom;
    registerRect('dial', {
      x: centreX - DIAL / 2,
      y: centreY - DIAL / 2,
      width: DIAL,
      height: DIAL,
    });
    registerRect('fan', {
      x: centreX - plateRadius,
      y: centreY - plateRadius,
      width: 2 * plateRadius,
      height: plateRadius + centreFromBottom,
    });
    const keys = pageKeys ? pageKeys.split(',') : [];
    const restAngles = optionAngles(
      keys.length,
      spreadAt(keys.length, REST_RADIUS),
    );
    const rests = keys.map((key, i) => {
      const { x, y } = optionOffset(restAngles[i] ?? 90, REST_RADIUS);
      const rect = {
        x: centreX - OPTION / 2 + x,
        y: centreY - OPTION / 2 + y,
        width: OPTION,
        height: OPTION,
      };
      registerRect(`gems.${key}`, rect);
      return rect;
    });
    if (rests.length > 0) {
      const left = Math.min(...rests.map(r => r.x));
      const top = Math.min(...rests.map(r => r.y));
      registerRect('gems.page', {
        x: left,
        y: top,
        width: Math.max(...rests.map(r => r.x + r.width)) - left,
        height: Math.max(...rests.map(r => r.y + r.height)) - top,
      });
    }
    return () => {
      registerRect('dial', null);
      registerRect('fan', null);
      registerRect('gems.page', null);
      keys.forEach(key => registerRect(`gems.${key}`, null));
    };
  }, [
    hidden,
    width,
    height,
    centreFromBottom,
    plateRadius,
    pageKeys,
    registerRect,
  ]);

  const hold = usePanGesture({
    testID: 'nav-dial-hold',
    activateAfterLongPress: HOLD_MS,
    onActivate: () => {
      'worklet';
      litIndex.value = -1;
      ringTabUI.value = -1;
      if (reduceMotion) {
        progress.value = withTiming(1, FADE);
      } else {
        progress.value = withSpring(1, OPEN_SPRING);
        held.value = withSpring(SMALL, SNAP_SPRING);
      }
      scheduleOnRN(onHoldStart);
    },
    onUpdate: event => {
      'worklet';
      const dx = event.x - DIAL / 2;
      const dy = event.y - DIAL / 2;
      const tab = ringTabUI.value;
      const count = tab < 0 ? 0 : ringCountsUI.value[tab] ?? 0;
      const outer = ringAngles(
        count,
        spreadAt(count, outerRadius),
        angles[tab] ?? 90,
        outerEdge,
      );
      const index = pickRings(dx, dy, DEAD_ZONE, split, angles, outer);
      if (index !== litIndex.value) {
        litIndex.value = index;
        scheduleOnRN(onLitChange, index);
      }
    },
    onDeactivate: () => {
      'worklet';
      held.value = reduceMotion ? 1 : withSpring(1, GROWS);
      scheduleOnRN(onHoldEnd, litIndex.value, ringTabUI.value);
    },
  });
  /** Set below, once `step` exists: a flick on the closed dial moves one gem along. */
  const stepRef = useRef<(by: number) => void>(() => {});
  const onFlick = useCallback((by: number) => {
    if (modeRef.current === 'closed') stepRef.current(by);
  }, []);
  const flick = usePanGesture({
    testID: 'nav-dial-flick',
    activeOffsetX: [-FLICK_START, FLICK_START],
    failOffsetY: [-FLICK_FAIL_Y, FLICK_FAIL_Y],
    onUpdate: event => {
      'worklet';
      if (!reduceMotion) tilt.value = flickTilt(event.translationX, FLICK_TILT);
    },
    onDeactivate: event => {
      'worklet';
      tilt.value = reduceMotion ? 0 : withSpring(0, SNAP_SPRING);
      const by = flickStep(
        event.translationX,
        event.translationY,
        event.velocityX,
      );
      if (by !== 0) scheduleOnRN(onFlick, by);
    },
  });
  const tap = useTapGesture({
    testID: 'nav-dial-tap',
    maxDuration: HOLD_MS * 2,
    onActivate: () => {
      'worklet';
      scheduleOnRN(onTap);
    },
  });
  const gesture = useCompetingGestures(hold, flick, tap);

  // Android's back button folds an open fan before it leaves the screen.
  useEffect(() => {
    if (mode === 'closed') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      close(false);
      return true;
    });
    return () => sub.remove();
  }, [mode, close]);

  // The keyboard or Chat hides the dial; an open fan closes with it.
  useEffect(() => {
    if (hidden && modeRef.current !== 'closed') close(false);
  }, [hidden, close]);

  const step = useCallback(
    (by: number) => {
      const from = current < 0 ? (by > 0 ? -1 : names.length) : current;
      const next = Math.min(names.length - 1, Math.max(0, from + by));
      if (next !== current) {
        haptics.tick();
        go(next);
      }
    },
    [names.length, current, go],
  );
  stepRef.current = step;

  const onAccessibilityAction = useCallback(
    (event: AccessibilityActionEvent) => {
      const action = event.nativeEvent.actionName;
      if (action === 'increment') step(1);
      else if (action === 'decrement') step(-1);
      else if (action === 'activate') {
        // The same whatever the face shows, as it changes by itself.
        if (waitingRef.current) onTap();
        else openPages();
      } else if (action === 'goals') useGoalsPage.getState().show();
      else if (action.startsWith('gem ')) {
        page?.gems.find(gem => `gem ${gem.key}` === action)?.onPress();
      } else {
        const index = names.findIndex(name => `go ${name}` === action);
        if (index >= 0) go(index);
      }
    },
    [step, onTap, openPages, names, go, page],
  );

  // A swipe in from the screen's edge changes tabs too, in the dial's order (1.2, F19). The dial
  // knows the order and when it is at rest, so it says what is either side.
  const touring = useWalkthroughs(s => s.active !== null);
  const swipes = edgesChangeTabs({
    platform: Platform.OS,
    onDial: current >= 0,
    firstPage: openScreen(state.routes[state.index]) === TAB_ROOTS[currentName],
    dialHidden: hidden,
    dialOpen: mode !== 'closed',
    logUp: logOpen !== null && !logMinimized,
    walkthrough: touring,
  });
  const before = tabAfter(names, currentName, 'left');
  const next = tabAfter(names, currentName, 'right');
  const goRef = useRef(go);
  goRef.current = go;
  const goTo = useCallback(
    (tab: TabName) => goRef.current(namesRef.current.indexOf(tab)),
    [],
  );
  const drawn = useRef(new Set<string>());
  drawn.current.add(currentName);
  const routesRef = useRef(state.routes);
  routesRef.current = state.routes;
  const prepare = useCallback(
    (tab: TabName) => {
      if (drawn.current.has(tab)) return;
      drawn.current.add(tab);
      const route = routesRef.current.find(r => r.name === tab);
      navigation.dispatch(CommonActions.preload(tab, route?.params));
    },
    [navigation],
  );
  useEffect(() => {
    useTabSwipe
      .getState()
      .setAround(
        swipes
          ? { current: currentName, before, next, go: goTo, prepare }
          : null,
      );
  }, [swipes, currentName, before, next, goTo, prepare]);
  useEffect(() => () => useTabSwipe.getState().setAround(null), []);
  const sweep = useTabSwipe(s => s.sweep);
  // A tab reached any other way: a swipe's face still on the button would show the wrong one.
  useLayoutEffect(() => {
    const { sweep: on } = useTabSwipe.getState();
    if (on && on.to !== currentName) dropSweep(on.id);
  }, [currentName]);

  const scrimStyle = useAnimatedStyle(() => ({
    opacity: Math.max(
      interpolate(progress.value, [0, 1], [0, 1], Extrapolation.CLAMP),
      introPlate.value,
    ),
  }));
  // The track fades as its line draws: nothing grows or zooms behind the gems. It follows the gems
  // alone, not the intro's dim, so at launch the line comes out with them.
  const trackStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      progress.value,
      [0.05, 0.45],
      [0, 1],
      Extrapolation.CLAMP,
    ),
  }));
  // The line reaches each end gem as that gem lands. With Reduce Motion it is drawn in full.
  const trackReveal = useDerivedValue(() =>
    reduceMotion
      ? 1
      : interpolate(progress.value, [0.1, 0.85], [0, 1], Extrapolation.CLAMP),
  );
  const glowStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      Math.max(progress.value, introPlate.value),
      [0, 1],
      [GLOW_REST, 1],
      Extrapolation.CLAMP,
    ),
    transform: [{ scale: held.value }],
  }));
  const dialStyle = useAnimatedStyle(() => ({
    transform: [{ scale: held.value }, { rotate: `${tilt.value}deg` }],
  }));
  const readoutStyle = useAnimatedStyle(() => ({
    opacity: Math.min(progress.value, readoutIn.value),
    transform: [{ translateY: -readoutLift * readoutUp.value }],
  }));

  // Bloom earned shows here once the dial can be seen at rest, and after the launch intro.
  const bloom = useBloomSignal(
    signalReady && !hidden && mode === 'closed' && !(intro && !introPlayed),
  );

  // The year gives way to a waiting session and to Bloom, and stays as it is under an open fan.
  const yearNow = year?.showing && !waitingBook && !bloom ? year.year : null;
  if (mode === 'closed') yearRef.current = yearNow;
  /** The tab the button shows: the one under the thumb or just chosen, else the open one. */
  const faceTab =
    names[lit >= OUTER ? outerTab ?? -1 : lit >= 0 ? lit : chosen ?? -1] ??
    currentName;
  const yearShown = faceTab === currentName ? yearRef.current : null;
  if (sweep && sweptYear.current.id !== sweep.id)
    sweptYear.current = { id: sweep.id, year: yearShown };

  if (hidden) return null;

  /** What the button shows on a tab. */
  const faceOf = (tab: TabName) => {
    if (waitingBook && mode === 'closed')
      return <PauseIcon color={colors.buckram} size={sizes.dialIcon} />;
    const Icon = ICONS[tab] ?? LogTabIcon;
    return (
      <Icon
        color={colors.buckram}
        size={sizes.dialIcon}
        focused={tab === currentName}
        play={tab === currentName ? plays[tab] ?? 0 : 0}
      />
    );
  };
  const swipeFace = (tab: TabName) =>
    // The year goes with the swipe: only the face it leaves can be the year.
    tab === sweep?.from && sweptYear.current.year !== null ? (
      <YearDisc year={sweptYear.current.year} />
    ) : (
      faceOf(tab)
    );
  // The closed dial wears what waits on the other tabs, and on this screen's gems once they have
  // tucked away. The dot is for what goes on now: a running timer, a meetup.
  const elsewhere = names.filter((_, i) => i !== current);
  const closedDot = elsewhere.some(name => badges[name]?.dot);
  const closedKinds = inRingOrder([
    ...elsewhere.flatMap(name => badges[name]?.kinds ?? []),
    ...(restingShown ? [] : gemKinds(page)),
  ]);
  const allKinds = inRingOrder([
    ...names.flatMap(name => badges[name]?.kinds ?? []),
    ...gemKinds(page),
  ]);
  /** The gem under the thumb on the outer ring, and the tab it belongs to: the ring's own. */
  const litGem =
    lit >= OUTER ? outerPage?.gems[lit - OUTER]?.label ?? null : null;
  const litTab = lit >= 0 && lit < OUTER ? lit : outerTab ?? -1;
  const readoutTab =
    litTab < 0 && introNote && newGem
      ? `New on your dial: ${tabLabel(newGem)}`
      : tabLabel(names[litTab] ?? currentName);
  const open = mode !== 'closed';

  // A number shows once: on the tab, or on the gem under it that holds it while that gem shows.
  const badgeOf = (name: TabName, index: number) => {
    if (open)
      return index === outerTab
        ? withoutGemCounts(badges[name], gemCounts(outerPage))
        : badges[name];
    return index === current && restingShown
      ? withoutGemCounts(badges[name], gemCounts(page))
      : badges[name];
  };
  const spoken = (name: TabName) => {
    const text = spokenBadge(badgeOf(name, names.indexOf(name)));
    return text ? `${tabLabel(name)}, ${text}` : tabLabel(name);
  };
  const others = names
    .filter((name, i) => i !== current && badges[name])
    .map(spoken);
  const value = [spoken(currentName), ...others].join('. ');

  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="box-none"
      testID="nav-dial-layer"
    >
      <DialMist
        tone={scanMist?.tone ?? mistTone}
        top={scanMist?.top ?? null}
        // Not for the launch intro, which is over before the mist could rise.
        lift={
          mode === 'held' || mode === 'sticky'
            ? ringOut
              ? mistOverRing
              : mistOver
            : null
        }
        reach={mistOverRing}
        amount={mistAmount}
      />
      <Animated.View
        style={[StyleSheet.absoluteFill, styles.scrim, scrimStyle]}
        pointerEvents={mode === 'sticky' ? 'auto' : 'none'}
        testID="nav-dial-dim"
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => close(false)}
          accessibilityLabel="Close pages"
          accessible={open}
        />
      </Animated.View>

      <Animated.View
        pointerEvents="none"
        testID="nav-dial-track"
        style={[
          styles.track,
          {
            width: plateRadius * 2,
            height: plateRadius * 2,
            left: width / 2 - plateRadius,
            bottom: centreFromBottom - plateRadius,
          },
          trackStyle,
        ]}
      >
        <Track
          id="main"
          testID="nav-dial-track"
          radius={radius}
          plateRadius={plateRadius}
          spread={spread}
          reveal={trackReveal}
          litIndex={litIndex}
          firstLit={0}
          gemAngles={angles}
          reduceMotion={reduceMotion}
        />
      </Animated.View>

      {outerCount > 0 && open ? (
        <Animated.View
          pointerEvents="none"
          testID="nav-dial-outer-track"
          style={[
            styles.track,
            {
              width: outerPlate * 2,
              height: outerPlate * 2,
              left: width / 2 - outerPlate,
              bottom: centreFromBottom - outerPlate,
            },
            trackStyle,
          ]}
        >
          <OuterTrack
            // Another tab's ring is a new line, which draws itself in.
            key={outerTab ?? 'none'}
            radius={outerRadius}
            plateRadius={outerPlate}
            spread={spreadAt(outerCount, outerRadius)}
            centre={(outerAngles[0] + outerAngles[outerCount - 1]) / 2}
            progress={progress}
            litIndex={litIndex}
            gemAngles={outerAngles}
            reduceMotion={reduceMotion}
          />
        </Animated.View>
      ) : null}

      <View style={[styles.dock, { bottom }]} pointerEvents="none">
        <Animated.View testID="nav-dial-glow" style={[styles.glow, glowStyle]}>
          <Glow id="dial-glow" color={colors.buckram} size={GLOW} inner={0.5} />
        </Animated.View>
      </View>
      <DialFluid
        home={fluidHome}
        ringTab={ringTabUI}
        angles={angles}
        turns={turns}
        radius={radius}
        stagger={STAGGER}
        litScale={LIT_SCALE}
        progress={progress}
        held={held}
        litIndex={litIndex}
        left={width / 2}
        bottom={centreFromBottom}
        reduceMotion={reduceMotion}
      />

      <Animated.View
        pointerEvents="none"
        style={[styles.readoutPlace, { bottom: readoutBottom }, readoutStyle]}
        testID="nav-dial-readout"
      >
        <DialReadout tab={readoutTab} gem={litGem} />
      </Animated.View>

      {scanMist ? null : (
        <DialMistLabel
          amount={mistAmount}
          closed={centreFromBottom + DIAL_BED / 2}
          overGems={centreFromBottom + pageTop}
          open={readoutBottom + readoutHeight}
          lift={readoutLift}
          pageIn={pageIn}
          progress={progress}
          up={readoutUp}
        >
          <MistCapsule tone={mistTone} />
        </DialMistLabel>
      )}

      {names.map((name, index) => (
        <Option
          key={name}
          name={name}
          index={index}
          launchIndex={launchOrder.indexOf(name)}
          launching={introLaunch}
          glint={fresh.includes(name) ? glint : null}
          angle={angles[index]}
          radius={radius}
          left={width / 2 - OPTION / 2}
          bottom={centreFromBottom - OPTION / 2}
          progress={progress}
          litIndex={litIndex}
          reduceMotion={reduceMotion}
          play={chipPlays[name] ?? 0}
          badge={badgeOf(name, index)}
          interactive={mode === 'sticky'}
          onPress={() => choose(index)}
          onShowGems={
            (ringCounts[index] ?? 0) > 0 ? () => dwell.reveal(index) : undefined
          }
        />
      ))}

      {shownPage?.gems.map((gem, index) => (
        <PageOption
          key={gem.key}
          gem={gem}
          index={index}
          rim={
            shownPage.rims && shownPage.rims.length > 0
              ? shownPage.rims[index % shownPage.rims.length]
              : null
          }
          angle={pageAngles[index]}
          radius={REST_RADIUS}
          left={width / 2 - OPTION / 2}
          bottom={centreFromBottom - OPTION / 2}
          pageIn={pageIn}
          progress={progress}
          reduceMotion={reduceMotion}
          interactive={mode === 'closed' && restingShown}
        />
      ))}

      {open && outerPage
        ? outerPage.gems.map((gem, index) => (
            <OuterOption
              // A new tab's gems mount afresh, so they pop in.
              key={`${outerTab ?? 'none'}:${gem.key}`}
              gem={gem}
              index={index}
              angle={outerAngles[index]}
              radius={outerRadius}
              left={width / 2 - OPTION / 2}
              bottom={centreFromBottom - OPTION / 2}
              progress={progress}
              litIndex={litIndex}
              reduceMotion={reduceMotion}
              interactive={mode === 'sticky'}
              onPress={() => chooseOuter(index)}
            />
          ))
        : null}

      <View
        style={[styles.dock, { bottom }]}
        pointerEvents="box-none"
        testID="nav-dial-dock"
      >
        <DialRing
          kinds={closedKinds}
          all={allKinds}
          progress={progress}
          still={reduceMotion || open}
          size={held}
        />
        {bloom ? <BloomBurst key={bloom.id} /> : null}
        <GestureDetector gesture={gesture}>
          {/* It keeps its size, so the thumb is measured the same however small the button is. */}
          <Animated.View
            style={styles.touch}
            accessible
            accessibilityRole="adjustable"
            accessibilityLabel={
              waitingBook ? 'Pages. Your session is paused' : 'Pages'
            }
            accessibilityValue={{ text: value }}
            accessibilityHint={
              waitingBook
                ? 'Double-tap to go back to your session. Swipe up or down to change page.'
                : 'Swipe up or down to change page.'
            }
            accessibilityActions={[
              { name: 'increment' },
              { name: 'decrement' },
              {
                name: 'activate',
                label: waitingBook ? 'Back to your session' : 'Show all pages',
              },
              ...(year
                ? [{ name: 'goals', label: `Your goals for ${year.year}` }]
                : []),
              ...names.map(name => ({
                name: `go ${name}`,
                label: `Go to ${tabLabel(name)}`,
              })),
              ...(page?.gems ?? []).map(gem => ({
                name: `gem ${gem.key}`,
                label: gem.label,
              })),
            ]}
            onAccessibilityAction={onAccessibilityAction}
            testID="nav-dial"
          >
            <Animated.View style={[styles.dial, dialStyle]}>
              <DialBloomFace signal={bloom}>
                <DialTabFace
                  tab={faceTab}
                  still={reduceMotion || sweep !== null}
                  face={faceOf}
                />
              </DialBloomFace>
              <DialYearFace year={yearShown}>{faceOf(faceTab)}</DialYearFace>
              {sweep && !bloom ? (
                <DialSwipeFace key={sweep.id} sweep={sweep} face={swipeFace} />
              ) : null}
              {closedDot && !open ? (
                <View
                  style={[styles.dot, styles.dialDot]}
                  testID="nav-dial-dot"
                />
              ) : null}
            </Animated.View>
          </Animated.View>
        </GestureDetector>
      </View>
    </View>
  );
}

/** What a screen's gems count between them. */
const gemCounts = (page: PageGems | null): number =>
  page?.gems.reduce((sum, gem) => sum + (gem.badge ?? 0), 0) ?? 0;

/** The colours a screen's gems wear between them. */
const gemKinds = (page: PageGems | null): WaitingKind[] =>
  page?.gems.flatMap(gem => gem.kinds ?? []) ?? [];

/** One tab on the fan: it leaves the dial for its place on the arc, and fills buckram when lit. */
function Option({
  name,
  index,
  launchIndex,
  launching,
  glint,
  angle,
  radius,
  left,
  bottom,
  progress,
  litIndex,
  reduceMotion,
  play,
  badge,
  interactive,
  onPress,
  onShowGems,
}: {
  name: TabName;
  index: number;
  /** Its turn to leave the dial at launch: a new gem comes out last. */
  launchIndex: number;
  /** 1 during the launch intro. */
  launching: SharedValue<number>;
  /** A new gem's gilt ring, or null. */
  glint: SharedValue<number> | null;
  angle: number;
  radius: number;
  left: number;
  bottom: number;
  progress: SharedValue<number>;
  litIndex: SharedValue<number>;
  reduceMotion: boolean;
  play: number;
  badge?: TabBadge;
  interactive: boolean;
  onPress: () => void;
  /** Brings out this tab's gems on the outer ring: a long-press, or a screen reader's action. */
  onShowGems?: () => void;
}) {
  const styles = useStyles();
  const Icon = ICONS[name];
  const count = badge?.count ?? 0;
  const kinds = badge?.kinds ?? NO_KINDS;
  const size = count > 0 ? COUNTED_ICON : ICON;
  const { x, y } = optionOffset(angle, radius);
  const on = useDerivedValue<number>(() =>
    withTiming(litIndex.value === index ? 1 : 0, LIT),
  );

  const placed = useAnimatedStyle(() => {
    const turn = launching.value > 0 ? launchIndex : index;
    const stagger = STAGGER;
    const start = Math.min(turn * stagger, 0.9);
    const opacity = interpolate(
      progress.value,
      [start, start + 0.3],
      [0, 1],
      Extrapolation.CLAMP,
    );
    if (reduceMotion) {
      return { opacity, transform: [{ translateX: x }, { translateY: y }] };
    }
    const along = optionTravel(progress.value, turn, stagger);
    return {
      opacity,
      transform: [
        { translateX: x * along },
        { translateY: y * along },
        {
          scale:
            (0.4 + 0.6 * Math.min(1, along)) * (1 + (LIT_SCALE - 1) * on.value),
        },
      ],
    };
  });
  const glinting = useAnimatedStyle(() => ({
    opacity: glint ? glint.value : 0,
  }));

  return (
    <Animated.View
      style={[styles.option, { left, bottom }, placed]}
      pointerEvents={interactive ? 'auto' : 'none'}
    >
      <GemRing kinds={kinds} />
      <Pressable
        onPress={onPress}
        onLongPress={onShowGems}
        delayLongPress={SUB_GEM_HOLD_MS}
        accessible={interactive}
        accessibilityRole="button"
        accessibilityLabel={
          badge ? `${tabLabel(name)}, ${spokenBadge(badge)}` : tabLabel(name)
        }
        accessibilityActions={
          onShowGems
            ? [{ name: 'longpress', label: `Show ${tabLabel(name)} gems` }]
            : undefined
        }
        onAccessibilityAction={event => {
          if (event.nativeEvent.actionName === 'longpress') onShowGems?.();
        }}
        importantForAccessibility={interactive ? 'yes' : 'no-hide-descendants'}
        accessibilityElementsHidden={!interactive}
        style={StyleSheet.absoluteFill}
      >
        <GemFace
          at={index}
          litIndex={litIndex}
          count={count}
          still={reduceMotion}
          icon={(color, on) => (
            <Icon color={color} size={size} focused={on} play={on ? play : 0} />
          )}
        />
        {glint && (
          <Animated.View
            pointerEvents="none"
            style={[styles.chipRing, glinting]}
          />
        )}
        {count === 0 && badge?.dot ? (
          <View style={[styles.dot, styles.optionDot]} />
        ) : null}
      </Pressable>
    </Animated.View>
  );
}

/**
 * One of a screen's own gems, resting round the dial on the tabs' arc and looking just like a tab's
 * gem. It fades away while the tabs are out, and is tap only.
 */
function PageOption({
  gem,
  index,
  rim,
  angle,
  radius,
  left,
  bottom,
  pageIn,
  progress,
  reduceMotion,
  interactive,
}: {
  gem: PageGem;
  index: number;
  /** The rim's colour, or null for the usual hairline. */
  rim: string | null;
  angle: number;
  radius: number;
  left: number;
  bottom: number;
  /** 1 while the screen's gems are set, 0 once let go. */
  pageIn: SharedValue<number>;
  /** The tabs' fan: as it opens, these give way. */
  progress: SharedValue<number>;
  reduceMotion: boolean;
  interactive: boolean;
}) {
  const colors = useColors();
  const styles = useStyles();
  const { x, y } = optionOffset(angle, radius);
  const placed = useAnimatedStyle(() => {
    const away = 1 - Math.min(1, Math.max(0, progress.value) * 2);
    const start = Math.min(index * STAGGER, 0.9);
    const opacity =
      interpolate(
        pageIn.value,
        [start, start + 0.3],
        [0, 1],
        Extrapolation.CLAMP,
      ) * away;
    if (reduceMotion)
      return { opacity, transform: [{ translateX: x }, { translateY: y }] };
    const along = optionTravel(pageIn.value, index, STAGGER);
    return {
      opacity,
      transform: [
        { translateX: x * along },
        { translateY: y * along },
        { scale: 0.4 + 0.6 * Math.min(1, along) },
      ],
    };
  });
  const Icon = gem.Icon;
  const count = gem.badge ?? 0;
  return (
    <Animated.View
      style={[styles.option, { left, bottom }, placed]}
      pointerEvents={interactive ? 'auto' : 'none'}
    >
      <Pressable
        onPress={() => {
          haptics.choose();
          gem.onPress();
        }}
        accessible={interactive}
        accessibilityRole="button"
        accessibilityLabel={
          gem.badge ? `${gem.label}, ${gem.badge} waiting` : gem.label
        }
        testID="page-gem"
        style={({ pressed }) => [
          StyleSheet.absoluteFill,
          pressed && styles.pagePressed,
        ]}
      >
        <GemRing kinds={gem.kinds ?? NO_KINDS} />
        <View
          style={[
            styles.chip,
            styles.chipPlain,
            rim ? [styles.pageRim, { borderColor: rim }] : null,
          ]}
        >
          <View style={count > 0 && styles.counted}>
            <Icon color={colors.faded} size={count > 0 ? COUNTED_ICON : ICON} />
          </View>
          <GemCount count={count} />
        </View>
      </Pressable>
    </Animated.View>
  );
}

/**
 * One of the secondary gems on the outer ring while the dial is held or open. They leave the dial
 * just after the tabs, and fill buckram when lit. A set that arrives while the fan is open (the
 * thumb resting on another tab) pops in place from a little nearer the dial.
 */
function OuterOption({
  gem,
  index,
  angle,
  radius,
  left,
  bottom,
  progress,
  litIndex,
  reduceMotion,
  interactive,
  onPress,
}: {
  gem: PageGem;
  index: number;
  angle: number;
  radius: number;
  left: number;
  bottom: number;
  progress: SharedValue<number>;
  litIndex: SharedValue<number>;
  reduceMotion: boolean;
  interactive: boolean;
  onPress: () => void;
}) {
  const styles = useStyles();
  const count = gem.badge ?? 0;
  const kinds = gem.kinds ?? NO_KINDS;
  const size = count > 0 ? COUNTED_ICON : ICON;
  const { x, y } = optionOffset(angle, radius);
  // Already open when it mounts: it pops in on its own.
  const born = useSharedValue(progress.value > 0.5 ? 0 : 1);
  useEffect(() => {
    if (born.value < 1) {
      born.value = reduceMotion
        ? withTiming(1, FADE)
        : withSpring(1, OPEN_SPRING);
    }
  }, [born, reduceMotion]);
  const on = useDerivedValue<number>(() =>
    withTiming(litIndex.value === OUTER + index ? 1 : 0, LIT),
  );
  // They follow the tabs out: two steps of the stagger later.
  const turn = index + 2;
  const placed = useAnimatedStyle(() => {
    const start = Math.min(turn * STAGGER, 0.9);
    const opacity =
      interpolate(
        progress.value,
        [start, start + 0.3],
        [0, 1],
        Extrapolation.CLAMP,
      ) * Math.min(1, born.value);
    if (reduceMotion) {
      return { opacity, transform: [{ translateX: x }, { translateY: y }] };
    }
    const along =
      optionTravel(progress.value, turn, STAGGER) * (0.7 + 0.3 * born.value);
    return {
      opacity,
      transform: [
        { translateX: x * along },
        { translateY: y * along },
        {
          scale:
            (0.4 + 0.6 * Math.min(1, along)) * (1 + (LIT_SCALE - 1) * on.value),
        },
      ],
    };
  });
  const Icon = gem.Icon;
  return (
    <Animated.View
      style={[styles.option, { left, bottom }, placed]}
      pointerEvents={interactive ? 'auto' : 'none'}
    >
      <GemGlow on={on} />
      <GemRing kinds={kinds} />
      <Pressable
        onPress={onPress}
        accessible={interactive}
        accessibilityRole="button"
        accessibilityLabel={
          gem.badge ? `${gem.label}, ${gem.badge} waiting` : gem.label
        }
        importantForAccessibility={interactive ? 'yes' : 'no-hide-descendants'}
        accessibilityElementsHidden={!interactive}
        testID="outer-gem"
        style={StyleSheet.absoluteFill}
      >
        <GemFace
          at={OUTER + index}
          litIndex={litIndex}
          count={count}
          still={reduceMotion}
          icon={color => <Icon color={color} size={size} />}
        />
      </Pressable>
    </Animated.View>
  );
}

/**
 * A gem's face. Lit, the main colour comes in from its rim and closes to the middle, as on the
 * button in an edge swipe (user, 2026-12-28); let go, it goes back out the way it came.
 */
function GemFace({
  at,
  litIndex,
  count,
  still,
  icon,
}: {
  /** `litIndex`'s value for this gem. */
  at: number;
  litIndex: SharedValue<number>;
  count: number;
  /** Reduce Motion: it is simply lit. */
  still: boolean;
  icon: (color: string, lit: boolean) => React.ReactNode;
}) {
  const colors = useColors();
  const styles = useStyles();
  /** How much of the plain face is left over the lit one. */
  const plain = useDerivedValue<number>(() => {
    const to = litIndex.value === at ? 0 : 1;
    return still ? to : withTiming(to, to === 0 ? OLD_CLOSES : GOES_BACK);
  });
  // Not under a plain face, whose soft edge would let its colour through.
  const under = useAnimatedStyle(() => ({ opacity: plain.value < 1 ? 1 : 0 }));
  const face = (lit: boolean) => (
    <View style={[styles.chip, lit ? styles.chipLit : styles.chipPlain]}>
      <View style={count > 0 && styles.counted}>
        {icon(lit ? colors.onAccent : colors.faded, lit)}
      </View>
      <GemCount count={count} lit={lit} />
    </View>
  );
  return (
    <>
      <Animated.View
        style={[StyleSheet.absoluteFill, under]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {face(true)}
      </Animated.View>
      <DiscWipe open={plain} size={OPTION} testID="gem-plain-face">
        {face(false)}
      </DiscWipe>
    </>
  );
}

/** An arc of `radius` round (`c`, `c`), from one angle to a smaller or a larger one. */
function arcPath(c: number, radius: number, from: number, to: number): string {
  const a = optionOffset(from, radius);
  const b = optionOffset(to, radius);
  const large = Math.abs(from - to) > 180 ? 1 : 0;
  const clockwise = from > to ? 1 : 0;
  return `M ${c + a.x} ${
    c + a.y
  } A ${radius} ${radius} 0 ${large} ${clockwise} ${c + b.x} ${c + b.y}`;
}

interface TrackProps {
  radius: number;
  plateRadius: number;
  spread: number;
  /** The arc's middle, in degrees: straight up unless a ring has moved along. */
  centre?: number;
  litIndex: SharedValue<number>;
  /** Its gems' angles, which the lit stretch slides between. */
  gemAngles: number[];
  reduceMotion: boolean;
}

/**
 * The hairline arc behind a ring of gems. It is two halves that draw
 * outward from the middle and fade away past the end gems, with a short accent stretch that sits
 * under the lit gem.
 */
function Track({
  id,
  testID,
  radius,
  plateRadius,
  spread,
  centre = 90,
  reveal,
  litIndex,
  firstLit,
  gemAngles,
  reduceMotion,
}: TrackProps & {
  /** Keeps this track's gradients apart from the other's. */
  id: string;
  testID: string;
  /** How much of the line is drawn, from 0 to 1. */
  reveal: SharedValue<number>;
  /** `litIndex`'s value for this ring's first gem. */
  firstLit: number;
}) {
  const colors = useColors();
  const arc = trackArc(spread, radius, OPTION / 2, TRACK_TAIL);
  const c = plateRadius;
  const size = plateRadius * 2;
  const start = centre + arc.half;
  const count = gemAngles.length;
  const middle = optionOffset(centre, radius);

  const on = useDerivedValue(() => {
    const gem = litIndex.value - firstLit;
    return withTiming(gem >= 0 && gem < count ? 1 : 0, LIT);
  });
  const offset = useSharedValue(0);
  useAnimatedReaction(
    () => litIndex.value - firstLit,
    (gem, before) => {
      if (gem < 0 || gem >= count) return;
      const to = litDashOffset(
        start,
        gemAngles[gem],
        radius,
        LIT_STRETCH,
        arc.length * 2,
      );
      // It slides from the gem lit before; from none, it appears where it is needed.
      const slides =
        !reduceMotion && before !== null && before >= 0 && before < count;
      offset.value = slides ? withSpring(to, SNAP_SPRING) : to;
    },
    [gemAngles, start, radius, arc.length, firstLit, reduceMotion],
  );
  const litProps = useAnimatedProps(() => ({
    strokeOpacity: on.value,
    strokeDashoffset: offset.value,
  }));
  const drawn = useAnimatedProps(() => ({
    strokeDashoffset: arc.length * (1 - reveal.value),
  }));

  return (
    <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
      {[1, -1].map(side => {
        const tip = optionOffset(centre + side * arc.half, radius);
        const gradient = `track-${id}-${side > 0 ? 'l' : 'r'}`;
        return (
          <React.Fragment key={side}>
            <Defs>
              <LinearGradient
                id={gradient}
                gradientUnits="userSpaceOnUse"
                x1={c + middle.x}
                y1={c + middle.y}
                x2={c + tip.x}
                y2={c + tip.y}
              >
                <Stop
                  offset="0"
                  stopColor={colors.onDim}
                  stopOpacity={TRACK_OPACITY}
                />
                <Stop
                  offset={arc.solid}
                  stopColor={colors.onDim}
                  stopOpacity={TRACK_OPACITY}
                />
                <Stop offset="1" stopColor={colors.onDim} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <AnimatedPath
              testID="nav-dial-track-half"
              d={arcPath(c, radius, centre, centre + side * arc.half)}
              stroke={`url(#${gradient})`}
              strokeWidth={StyleSheet.hairlineWidth * 2}
              strokeLinecap="round"
              strokeDasharray={[arc.length, arc.length]}
              animatedProps={drawn}
              fill="none"
            />
          </React.Fragment>
        );
      })}
      <AnimatedPath
        testID={`${testID}-lit`}
        d={arcPath(c, radius, start, centre - arc.half)}
        stroke={colors.buckram}
        strokeWidth={LIT_WIDTH}
        strokeLinecap="round"
        strokeDasharray={[LIT_STRETCH, arc.length * 4]}
        animatedProps={litProps}
        fill="none"
      />
    </Svg>
  );
}

/**
 * The outer ring's track. Like its gems, it leaves two steps of the stagger after the tabs', and one
 * that arrives while the fan is open (the thumb resting on another tab) draws itself in.
 */
function OuterTrack({
  progress,
  ...track
}: TrackProps & { progress: SharedValue<number> }) {
  const born = useSharedValue(progress.value > 0.5 ? 0 : 1);
  const { reduceMotion } = track;
  useEffect(() => {
    if (born.value < 1) {
      born.value = reduceMotion
        ? withTiming(1, FADE)
        : withSpring(1, OPEN_SPRING);
    }
  }, [born, reduceMotion]);
  const reveal = useDerivedValue(() =>
    reduceMotion
      ? 1
      : interpolate(progress.value, [0.22, 0.95], [0, 1], Extrapolation.CLAMP) *
        Math.max(0, Math.min(1, born.value)),
  );
  // With Reduce Motion there is no drawing, so a new line fades in.
  const fade = useAnimatedStyle(() => ({
    opacity: reduceMotion ? born.value : 1,
  }));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, fade]}>
      <Track
        {...track}
        id="outer"
        testID="nav-dial-outer-track"
        reveal={reveal}
        firstLit={OUTER}
      />
    </Animated.View>
  );
}

/** The soft light behind a gem while it is lit. It rides with the gem; only its opacity changes. */
function GemGlow({ on }: { on: SharedValue<number> }) {
  const colors = useColors();
  const styles = useStyles();
  const lit = useAnimatedStyle(() => ({ opacity: on.value * GEM_GLOW_PEAK }));
  return (
    <Animated.View
      pointerEvents="none"
      testID="nav-dial-gem-glow"
      style={[styles.gemGlow, lit]}
    >
      <Glow
        id="gem-glow"
        color={colors.buckram}
        size={GEM_GLOW}
        // Strongest at the chip's edge.
        inner={OPTION / GEM_GLOW}
      />
    </Animated.View>
  );
}

/** A soft round glow in the accent, drawn at its real size so it stays crisp. */
function Glow({
  id,
  color,
  size,
  inner,
}: {
  id: string;
  color: string;
  size: number;
  /** Where it starts to fade, from 0 (the centre) to 1 (the edge). */
  inner: number;
}) {
  return (
    <Svg width={size} height={size}>
      <Defs>
        <RadialGradient id={id} cx="50%" cy="50%" r="50%">
          <Stop offset={inner} stopColor={color} stopOpacity={0.35} />
          <Stop offset="1" stopColor={color} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Circle cx={size / 2} cy={size / 2} r={size / 2} fill={`url(#${id})`} />
    </Svg>
  );
}

const useStyles = makeStyles(colors => ({
  scrim: { backgroundColor: colors.dim },
  track: { position: 'absolute' },
  glow: {
    position: 'absolute',
    width: GLOW,
    height: GLOW,
    top: (DIAL - GLOW) / 2,
  },
  readoutPlace: { position: 'absolute', left: 0, right: 0 },
  gemGlow: {
    position: 'absolute',
    width: GEM_GLOW,
    height: GEM_GLOW,
    left: (OPTION - GEM_GLOW) / 2,
    top: (OPTION - GEM_GLOW) / 2,
  },
  option: {
    position: 'absolute',
    width: OPTION,
    height: OPTION,
  },
  chip: {
    width: OPTION,
    height: OPTION,
    borderRadius: OPTION / 2,
    borderWidth: StyleSheet.hairlineWidth * 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipPlain: { backgroundColor: colors.leaf, borderColor: colors.leaf },
  chipLit: { backgroundColor: colors.buckram, borderColor: colors.buckram },
  pageRim: { borderWidth: 3 },
  pagePressed: { opacity: 0.6 },
  /** A new gem's gilt ring in the intro. */
  chipRing: {
    ...StyleSheet.absoluteFill,
    margin: -2,
    borderRadius: OPTION / 2 + 2,
    borderWidth: 2,
    borderColor: colors.gilt,
  },
  /** An icon with a number under it. */
  counted: { transform: [{ translateY: -COUNTED_LIFT }] },
  optionDot: { top: 2, right: 2 },
  dock: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: DIAL,
    alignItems: 'center',
  },
  touch: { width: DIAL, height: DIAL },
  dial: {
    width: DIAL,
    height: DIAL,
    borderRadius: DIAL / 2,
    backgroundColor: colors.leaf,
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderColor: colors.leaf,
  },
  dot: {
    position: 'absolute',
    width: DOT,
    height: DOT,
    borderRadius: DOT / 2,
    backgroundColor: colors.gilt,
  },
  /** Lower right on the rim. */
  dialDot: { bottom: 6, right: 6 },
}));
