// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A screen's own gems on the nav dial. A screen hands its gems over while it has focus; the dial
 * shows them at rest, round its centre button on the same arc as the tabs, and swaps them for the
 * tabs while held or open. The book view uses it for + (Log reading), Edit and Move.
 *
 * Since 0.15.0 a screen's gems stay listed while it is out of focus, under its route's key, so the
 * dial can show another tab's gems on its outer ring while the thumb rests on that tab. They are
 * listed under their tab too (`dialTabLayout`): React Navigation leaves a lazily opened tab's stack
 * out of the navigation state until something navigates inside it, so the state alone can't say
 * which screen that tab has open.
 */
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { NavigationRouteContext } from '@react-navigation/native';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';

import { SCROLL_START, scrollGemsStep } from '../domain/dial';
import type { ScrollGems } from '../domain/dial';

import type { WaitingKind } from '../domain/friendsBar';
import type { IconProps } from '../ui/icons';
import { TabEdges } from './TabEdges';

export interface PageGem {
  key: string;
  /** What a screen reader says. */
  label: string;
  Icon: (props: IconProps) => React.ReactElement;
  onPress: () => void;
  /** A count drawn on the gem, as on the tabs (0.12.0): Notifications waiting, say. 0 hides it. */
  badge?: number;
  /** Its ring's colours: each kind it holds (2026-12-28). */
  kinds?: WaitingKind[];
}

export interface PageGems {
  gems: PageGem[];
  /** Rim colours, one per gem in turn: the book's cover colours, say. */
  rims?: string[];
}

/** Where a screen's gems come from: its route, and whether it has focus now. */
export interface PageGemsFrom {
  routeKey?: string;
  /** Left out, focused: an overlay that sets gems is on screen. */
  focused?: boolean;
}

/** `PageGemsFrom`, with the tab `useDialPageGems` finds for itself. */
type Placed = PageGemsFrom & { tabKey?: string };

interface Entry {
  owner: object;
  page: PageGems;
  routeKey?: string;
  tabKey?: string;
  focused: boolean;
}

interface Registry {
  page: PageGems | null;
  /** Who set `page`: it changes only when another screen takes over, not when its gems change. */
  owner: object | null;
  /** Each mounted screen's gems by its route's key, focused or not. */
  byRoute: Readonly<Record<string, PageGems>>;
  /**
   * By tab route key, the gems of the screen last on top in that tab: the one that mounted or came
   * into focus last.
   */
  byTab: Readonly<Record<string, PageGems>>;
  set(owner: object, page: PageGems | null, from?: Placed): void;
}

const NO_ROUTES: Readonly<Record<string, PageGems>> = {};

const Context = createContext<Registry>({
  page: null,
  owner: null,
  byRoute: NO_ROUTES,
  byTab: NO_ROUTES,
  set: () => {},
});

/** What a screen's scrolling asks of its gems on the dial. */
export type ScrollSignal = 'show' | 'hide';

/** A stable channel from screens' scrolling to the dial, so a scroll re-renders nothing else. */
interface ScrollChannel {
  emit(signal: ScrollSignal): void;
  listen(run: (signal: ScrollSignal) => void): () => void;
}

const ScrollContext = createContext<ScrollChannel>({
  emit: () => {},
  listen: () => () => {},
});

/** The route key of the tab a screen is in. */
const TabContext = createContext<string | undefined>(undefined);

/**
 * The tab navigator's `screenLayout`: it tells each tab's screens which tab they are in, and lets
 * the page follow a swipe in from the screen's edge (1.2).
 */
export function dialTabLayout({
  route,
  children,
}: {
  route: { key: string; name: string };
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <TabContext.Provider value={route.key}>
      <TabEdges tab={route.name}>{children}</TabEdges>
    </TabContext.Provider>
  );
}

/** Wraps the tabs and the dial, so both can reach the gems. */
export function DialPageGemsProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  // A stack, so an overlay (the Log reading page) can put its gems over a screen's and hand them
  // back when it closes.
  const [entries, setEntries] = useState<Entry[]>([]);
  // The setter never changes, so screens holding it never re-run their effects.
  const set = useCallback(
    (owner: object, page: PageGems | null, from: Placed = {}) =>
      setEntries(current => {
        const at = current.findIndex(e => e.owner === owner);
        // Only the screen that set them can take them away.
        if (!page)
          return at < 0 ? current : current.filter(e => e.owner !== owner);
        const entry: Entry = {
          owner,
          page,
          routeKey: from.routeKey,
          tabKey: from.tabKey,
          focused: from.focused ?? true,
        };
        if (at < 0) return [...current, entry];
        // A screen coming back into focus goes back on top.
        if (entry.focused && !current[at].focused) {
          return [...current.filter(e => e.owner !== owner), entry];
        }
        const next = current.slice();
        next[at] = entry;
        return next;
      }),
    [],
  );
  const top = [...entries].reverse().find(e => e.focused);
  const byRoute = useMemo(() => {
    const map: Record<string, PageGems> = {};
    for (const e of entries) if (e.routeKey) map[e.routeKey] = e.page;
    return map;
  }, [entries]);
  const byTab = useMemo(() => {
    const map: Record<string, PageGems> = {};
    for (const e of entries) if (e.tabKey) map[e.tabKey] = e.page;
    return map;
  }, [entries]);
  const value = useMemo<Registry>(
    () => ({
      page: top?.page ?? null,
      owner: top?.owner ?? null,
      byRoute,
      byTab,
      set,
    }),
    [top, byRoute, byTab, set],
  );
  const scroll = useMemo<ScrollChannel>(() => {
    const listeners = new Set<(signal: ScrollSignal) => void>();
    return {
      emit: signal => listeners.forEach(run => run(signal)),
      listen: run => {
        listeners.add(run);
        return () => {
          listeners.delete(run);
        };
      },
    };
  }, []);
  return (
    <ScrollContext.Provider value={scroll}>
      <Context.Provider value={value}>{children}</Context.Provider>
    </ScrollContext.Provider>
  );
}

/**
 * Takes a scroll view's offset and shows or hides the open screen's gems on the dial: down the page
 * hides them, back up shows them again (`scrollGemsStep`). For a scroll view that
 * already reads its own offset; others use `useDialScroll`.
 */
export function useDialScrollAt(): (y: number) => void {
  const { emit } = useContext(ScrollContext);
  const state = useRef<ScrollGems>(SCROLL_START);
  return useCallback(
    (y: number) => {
      const next = scrollGemsStep(state.current, y);
      state.current = next.state;
      if (next.signal) emit(next.signal);
    },
    [emit],
  );
}

/**
 * A scroll view's `onScroll` for `useDialScrollAt`. Give the scroll view a `scrollEventThrottle`
 * (16 or 32) so it reports while it moves.
 */
export function useDialScroll(): (
  event: NativeSyntheticEvent<NativeScrollEvent>,
) => void {
  const at = useDialScrollAt();
  return useCallback(event => at(event.nativeEvent.contentOffset.y), [at]);
}

/** Runs `run` each time a screen's scrolling asks the dial to show or hide its gems. */
export function useDialScrollSignal(run: (signal: ScrollSignal) => void) {
  const { listen } = useContext(ScrollContext);
  const latest = useRef(run);
  latest.current = run;
  useEffect(() => listen(signal => latest.current(signal)), [listen]);
}

/** The gems the dial shows at rest, or null. */
export const useCurrentPageGems = () => useContext(Context).page;

/** Who set the gems the dial shows now: a new owner means a new screen took over. */
export const useCurrentPageOwner = () => useContext(Context).owner;

/** Each mounted screen's gems by its route's key, whether it has focus or not. */
export const usePageGemsByRoute = () => useContext(Context).byRoute;

/** Each tab's gems by its route key, from the screen last on top in it. */
export const usePageGemsByTab = () => useContext(Context).byTab;

/** Sets gems for an owner directly: for an overlay that is not a navigator screen. */
export const useSetPageGems = () => useContext(Context).set;

/** The bit of a screen's navigation the gems need: whether it has focus, and when that changes. */
interface Focusable {
  isFocused?: () => boolean;
  addListener: (event: 'focus' | 'blur', run: () => void) => () => void;
}

/**
 * Puts `gems` on the dial while this screen has focus, and keeps them listed under its route while
 * it doesn't, for the dial's outer ring. Taps always reach the latest `onPress`; the gems are set
 * again only when their keys, labels, badges or rims change, or focus does.
 */
export function useDialPageGems(
  navigation: Focusable,
  gems: PageGem[],
  rims?: string[],
): void {
  const { set } = useContext(Context);
  // Undefined outside a navigator (a test, say).
  const routeKey = useContext(NavigationRouteContext)?.key;
  const tabKey = useContext(TabContext);
  const [focused, setFocused] = useState(
    () => navigation.isFocused?.() ?? true,
  );
  useEffect(() => {
    // A screen drawn outside a navigator (a test, say) counts as focused.
    if (typeof navigation.addListener !== 'function') return;
    const on = navigation.addListener('focus', () => setFocused(true));
    const off = navigation.addListener('blur', () => setFocused(false));
    return () => {
      on();
      off();
    };
  }, [navigation]);
  const owner = useRef({}).current;
  const latest = useRef(gems);
  latest.current = gems;
  const signature = [
    ...gems.map(g => `${g.key}:${g.label}:${g.badge ?? 0}`),
    ...(rims ?? []),
  ].join('|');

  useEffect(() => {
    if (latest.current.length === 0) {
      set(owner, null);
      return;
    }
    set(
      owner,
      {
        gems: latest.current.map(gem => ({
          ...gem,
          onPress: () => latest.current.find(g => g.key === gem.key)?.onPress(),
        })),
        rims,
      },
      { routeKey, tabKey, focused },
    );
    // `signature` stands for the gems and rims.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focused, signature, set, owner, routeKey, tabKey]);

  useEffect(() => () => set(owner, null), [set, owner]);
}
