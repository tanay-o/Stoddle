// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Each tab's base secondary gems: the ones its first screen puts on the dial. The first screens
 * build their gems from here, and the dial's outer ring shows them for a tab not opened yet this
 * launch, so every tab offers its gems before its screen has ever been drawn (0.15.0, user's
 * decision 2026-11-28). Events has none: Plan a meetup shows only for a circle's admins.
 */
import type { PageGem } from './dialPageGems';
import type { TabBadge, TabName } from './tabBadges';
import {
  BarcodeIcon,
  BellIcon,
  GearIcon,
  PencilIcon,
  PersonAddIcon,
  PlusIcon,
  QrCodeIcon,
  SearchIcon,
} from '../ui/icons';

export type BaseGem = Omit<PageGem, 'onPress' | 'badge'>;

export const TAB_GEMS: Record<TabName, BaseGem[]> = {
  Log: [
    { key: 'notifications', label: 'Notifications', Icon: BellIcon },
    { key: 'search', label: 'Search', Icon: SearchIcon },
    { key: 'scan', label: 'Scan a book', Icon: BarcodeIcon },
    { key: 'add', label: 'Add a book', Icon: PlusIcon },
  ],
  Circles: [
    { key: 'create', label: 'Create a circle', Icon: PlusIcon },
    { key: 'join', label: 'Join a circle', Icon: QrCodeIcon },
  ],
  Messages: [
    { key: 'compose', label: 'New message', Icon: PencilIcon },
    { key: 'friend', label: 'Add friend', Icon: PersonAddIcon },
    { key: 'scan', label: 'Scan a code', Icon: QrCodeIcon },
  ],
  Events: [],
  Me: [
    { key: 'settings', label: 'Settings', Icon: GearIcon },
    { key: 'code', label: 'My code', Icon: QrCodeIcon },
  ],
};

/** Each tab's first screen, which offers its base gems. */
export const TAB_ROOTS: Record<TabName, string> = {
  Log: 'LogHome',
  Circles: 'CirclesList',
  Messages: 'MessagesHome',
  Events: 'EventsList',
  Me: 'MeHome',
};

/** A tab's base gems with the first screen's actions, and what its badge puts on each. */
export function tabGems(
  tab: TabName,
  actions: Record<string, () => void>,
  badge?: TabBadge,
): PageGem[] {
  return TAB_GEMS[tab].map(gem => ({
    ...gem,
    onPress: () => actions[gem.key]?.(),
    badge: badge?.gems?.[gem.key],
    kinds: badge?.gemKinds?.[gem.key],
  }));
}
