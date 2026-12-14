// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Me → Dial: the gems you have earned, each with a switch, in the dial's order. Move one up or down
 * to change where it sits on the fan. Me always stays, so this screen can always be reached.
 * Gems still to earn show faint, with how to earn them. Kept on this phone only.
 */
import React from 'react';
import type { ComponentType } from 'react';
import { Pressable, Switch, Text, View } from 'react-native';
import type { AccessibilityActionEvent } from 'react-native';

import { GEMS, dialGems } from '../../domain/gems';
import type { Gem, GemId } from '../../domain/gems';
import { useGems } from '../../stores/gems';
import { PageScroll } from '../../ui/PageScroll';
import { Group } from '../../ui/Group';
import { ArrowUpIcon } from '../../ui/icons';
import {
  CircleTabIcon,
  EventsTabIcon,
  LogTabIcon,
  MeTabIcon,
  MessagesTabIcon,
} from '../../ui/TabIcons';
import type { TabIconProps } from '../../ui/TabIcons';
import { makeStyles, sizes, spacing, useColors } from '../../ui/theme';
import { useDialInset } from '../../ui/dialInset';
import { tabLabel } from '../tabBadges';

const ICONS: Record<GemId, ComponentType<TabIconProps>> = {
  circles: CircleTabIcon,
  log: LogTabIcon,
  events: EventsTabIcon,
  people: MessagesTabIcon,
  me: MeTabIcon,
};

const ARROW = 18;
/** Wide enough for "Always on" in the largest font. */
const TRAILING = 96;

const warn = (error: unknown) => console.warn('[gems]', error);

export function DialScreen() {
  const styles = useStyles();
  // The dial floats over the screen: the content ends above it.
  const dialPad = useDialInset();
  const earned = useGems(state => state.earned);
  const prefs = useGems(state => state.prefs);
  const setHidden = useGems(state => state.setHidden);
  const move = useGems(state => state.move);
  // Every earned gem in the dial's order, shown or not.
  const order = dialGems(earned, { ...prefs, hidden: [] });
  const locked = GEMS.filter(gem => !earned.includes(gem.id));
  const byId = (id: GemId) => GEMS.find(gem => gem.id === id) as Gem;

  return (
    <PageScroll
      style={styles.scroll}
      contentContainerStyle={[styles.content, { paddingBottom: dialPad }]}
    >
      <Group
        header="Your gems"
        footer="The dial shows the gems that are on, in this order, left to right. Me always stays. Kept on this phone only."
      >
        {order.map((id, index) => (
          <GemRow
            key={id}
            gem={byId(id)}
            on={id === 'me' || !prefs.hidden.includes(id)}
            first={index === 0}
            last={index === order.length - 1}
            onToggle={value => setHidden(id, !value).catch(warn)}
            onMove={delta => move(id, delta).catch(warn)}
          />
        ))}
      </Group>

      {locked.length > 0 && (
        <Group header="Still to earn">
          {locked.map(gem => (
            <LockedRow key={gem.id} gem={gem} />
          ))}
        </Group>
      )}
    </PageScroll>
  );
}

function GemRow({
  gem,
  on,
  first,
  last,
  onToggle,
  onMove,
}: {
  gem: Gem;
  on: boolean;
  first: boolean;
  last: boolean;
  onToggle: (on: boolean) => void;
  onMove: (delta: -1 | 1) => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const Icon = ICONS[gem.id];
  const actions = [
    ...(first ? [] : [{ name: 'up', label: 'Move up' }]),
    ...(last ? [] : [{ name: 'down', label: 'Move down' }]),
  ];
  const onAction = (event: AccessibilityActionEvent) => {
    if (event.nativeEvent.actionName === 'up') onMove(-1);
    if (event.nativeEvent.actionName === 'down') onMove(1);
  };
  return (
    <View style={styles.row}>
      <View
        style={styles.label}
        accessible
        accessibilityLabel={tabLabel(gem.route)}
        accessibilityActions={actions}
        onAccessibilityAction={onAction}
      >
        <Icon
          color={on ? colors.buckram : colors.faded}
          size={sizes.rowIcon}
          focused={on}
          play={0}
        />
        <Text style={[styles.title, !on && styles.off]}>
          {tabLabel(gem.route)}
        </Text>
      </View>
      <View style={styles.moves}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Move ${tabLabel(gem.route)} up`}
          disabled={first}
          hitSlop={6}
          onPress={() => onMove(-1)}
          style={[styles.move, first && styles.hiddenMove]}
        >
          <ArrowUpIcon color={colors.buckram} size={ARROW} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Move ${tabLabel(gem.route)} down`}
          disabled={last}
          hitSlop={6}
          onPress={() => onMove(1)}
          style={[styles.move, styles.down, last && styles.hiddenMove]}
        >
          <ArrowUpIcon color={colors.buckram} size={ARROW} />
        </Pressable>
      </View>
      {/* One width for the switch and "Always on", so the arrows line up in a column. */}
      <View style={styles.trailing}>
        {gem.id === 'me' ? (
          <Text style={styles.always}>Always on</Text>
        ) : (
          <Switch
            value={on}
            onValueChange={onToggle}
            trackColor={{ true: colors.buckram, false: colors.rule }}
            thumbColor={colors.onBinding}
            ios_backgroundColor={colors.rule}
            accessibilityLabel={`Show ${tabLabel(gem.route)} on the dial`}
          />
        )}
      </View>
    </View>
  );
}

function LockedRow({ gem }: { gem: Gem }) {
  const styles = useStyles();
  const colors = useColors();
  const Icon = ICONS[gem.id];
  return (
    <View
      style={[styles.row, styles.locked]}
      accessible
      accessibilityLabel={`${tabLabel(gem.route)}, not earned yet. ${gem.hint}`}
    >
      <Icon
        color={colors.faded}
        size={sizes.rowIcon}
        focused={false}
        play={0}
      />
      <View style={styles.lockedText}>
        <Text style={[styles.title, styles.off]}>{tabLabel(gem.route)}</Text>
        <Text style={styles.hint}>{gem.hint}</Text>
      </View>
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  scroll: { flex: 1, backgroundColor: colors.paper },
  content: { padding: spacing.md, gap: spacing.lg, paddingBottom: spacing.xl },
  row: {
    minHeight: sizes.row,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.row,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  label: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.row,
  },
  title: { ...type.body, color: colors.ink },
  off: { color: colors.faded },
  moves: { flexDirection: 'row', gap: spacing.xs },
  move: {
    width: sizes.minTap - 12,
    height: sizes.minTap - 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  down: { transform: [{ rotate: '180deg' }] },
  hiddenMove: { opacity: 0 },
  trailing: {
    width: TRAILING,
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  always: { ...type.subhead, color: colors.faded, textAlign: 'right' },
  locked: { alignItems: 'flex-start', opacity: 0.7 },
  lockedText: { flex: 1, gap: 2 },
  hint: { ...type.footnote, color: colors.faded },
}));
