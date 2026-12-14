// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Where each walkthrough target is on screen. Screens mark a view with `useWalkthroughTarget(id)`;
 * the dial, which knows its own rectangles, reports them with `useRegisterWalkthroughRect`, and
 * hands the overlay a way to open its fan. The overlay reads them all from here.
 */
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import type { ComponentRef, ReactNode, RefObject } from 'react';
import type { View } from 'react-native';

import { measureInWindow } from '../../ui/measure';

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** How long a step waits for its target before it centres its card, or drops an optional step. */
export const TARGET_WAIT_MS = 1000;

type FanOpener = (on: boolean) => void;

export interface TargetRegistry {
  rects: Map<string, Rect>;
  /** Re-measures a screen's target, for when a step names it (it may have moved since layout). */
  measurers: Map<string, () => void>;
  fan: FanOpener | null;
  set(id: string, rect: Rect | null): void;
  subscribe(listener: () => void): () => void;
}

export function createTargetRegistry(): TargetRegistry {
  const listeners = new Set<() => void>();
  const registry: TargetRegistry = {
    rects: new Map(),
    measurers: new Map(),
    fan: null,
    set(id, rect) {
      const old = registry.rects.get(id);
      if (rect === null) {
        if (!old) return;
        registry.rects.delete(id);
      } else {
        if (
          old &&
          old.x === rect.x &&
          old.y === rect.y &&
          old.width === rect.width &&
          old.height === rect.height
        )
          return;
        registry.rects.set(id, rect);
      }
      listeners.forEach(listener => listener());
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
  return registry;
}

/** Screens drawn outside the provider (screen tests) register here, where nothing reads them. */
const Targets = createContext<TargetRegistry>(createTargetRegistry());

export function WalkthroughTargetsProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [registry] = useState(createTargetRegistry);
  return <Targets.Provider value={registry}>{children}</Targets.Provider>;
}

export function useWalkthroughTargets(): TargetRegistry {
  return useContext(Targets);
}

/** Marks a view as a walkthrough target: spread `ref` and `onLayout` onto it. */
export function useWalkthroughTarget(id: string): {
  ref: RefObject<ComponentRef<typeof View> | null>;
  onLayout: () => void;
} {
  const registry = useContext(Targets);
  const ref = useRef<ComponentRef<typeof View> | null>(null);
  const measure = useCallback(() => {
    measureInWindow(ref.current)
      .then(rect => {
        if (rect) registry.set(id, rect);
      })
      .catch(() => {});
  }, [registry, id]);
  useEffect(() => {
    registry.measurers.set(id, measure);
    return () => {
      if (registry.measurers.get(id) === measure) registry.measurers.delete(id);
      registry.set(id, null);
    };
  }, [registry, id, measure]);
  return { ref, onLayout: measure };
}

/** For views that know their own rectangle in the window, such as the dial's. */
export function useRegisterWalkthroughRect(): (
  id: string,
  rect: Rect | null,
) => void {
  const registry = useContext(Targets);
  return useCallback((id, rect) => registry.set(id, rect), [registry]);
}

/** The dial gives the overlay a way to open and close its fan, for the basics' tabs step. */
export function useRegisterWalkthroughFan(open: FanOpener): void {
  const registry = useContext(Targets);
  const latest = useRef(open);
  useEffect(() => {
    latest.current = open;
  }, [open]);
  useEffect(() => {
    const opener: FanOpener = on => latest.current(on);
    registry.fan = opener;
    return () => {
      if (registry.fan === opener) registry.fan = null;
    };
  }, [registry]);
}
