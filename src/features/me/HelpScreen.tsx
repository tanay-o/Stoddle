// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Settings → Help (spec F10): Start walkthrough replays the basics, Show tips turns the
 * walkthroughs on or off, and every walkthrough is listed, ticked once seen, to replay with a tap.
 */
import React from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import {
  TAB_ROOT_SCREENS,
  walkthroughById,
  WALKTHROUGHS,
} from '../../domain/walkthroughs';
import type {
  WalkthroughId,
  WalkthroughScreen,
} from '../../domain/walkthroughs';
import { useCircles } from '../../stores/circles';
import { useLibrary } from '../../stores/library';
import { useSetupAgain } from '../../stores/setupAgain';
import { useWalkthroughs } from '../../stores/walkthroughs';
import { PageScroll } from '../../ui/PageScroll';
import { useDialInset } from '../../ui/dialInset';
import { SwitchRow } from '../../ui/FormRows';
import { Group, Row } from '../../ui/Group';
import { CheckIcon, PlayIcon } from '../../ui/icons';
import { makeStyles, sizes, spacing, useColors } from '../../ui/theme';
import { openLogFor } from '../log/openLog';
import { goTo } from '../navigationRef';
import type { MeParams } from './MeNavigator';

const warn = (error: unknown) => console.warn('[help]', error);

/** Each tab root's tab, for a replay that goes there first. */
const TAB_OF: Partial<Record<WalkthroughScreen, string>> = {
  LogHome: 'Log',
  CirclesList: 'Circles',
  MessagesHome: 'Messages',
  EventsList: 'Events',
  MeHome: 'Me',
};

/** Starts a walkthrough at once, then goes where its steps point, when there is such a place. */
export function replayWalkthrough(id: WalkthroughId): void {
  useWalkthroughs.getState().replay(id);
  const { shows } = walkthroughById(id);
  const screen: WalkthroughScreen =
    shows === 'tabRoot' ? 'LogHome' : shows[0] ?? 'LogHome';
  if (screen === 'Book') {
    const book = useLibrary.getState().books[0];
    if (book) goTo('Log', 'Book', { id: book.id });
    return;
  }
  if (screen === 'CircleHome') {
    const circle = useCircles.getState().circles[0];
    if (!circle) return;
    useCircles.getState().openCircle(circle.id);
    goTo('Circles', 'CircleHome');
    return;
  }
  if (screen === 'LogPage') {
    const reading = useLibrary
      .getState()
      .books.find(book => book.status === 'reading');
    if (reading) openLogFor(reading.id);
    return;
  }
  const tab = TAB_OF[screen];
  if (tab && TAB_ROOT_SCREENS.includes(screen)) goTo(tab, screen);
}

export function HelpScreen(_: NativeStackScreenProps<MeParams, 'Help'>) {
  const styles = useStyles();
  const colors = useColors();
  const dialPad = useDialInset();
  const seen = useWalkthroughs(state => state.seen);
  const showTips = useWalkthroughs(state => state.showTips);

  return (
    <PageScroll
      style={styles.scroll}
      contentContainerStyle={[styles.content, { paddingBottom: dialPad }]}
    >
      <Group footer="Tips show once, the first time you reach a part of the app.">
        <Row
          title="Show me around"
          tone="accent"
          left={<PlayIcon color={colors.buckram} size={sizes.rowIcon} />}
          accessibilityLabel="Show me around"
          onPress={() => replayWalkthrough('basics')}
        />
        <Row
          title="Take setup again"
          chevron
          onPress={() => useSetupAgain.getState().invite()}
        />
        <SwitchRow
          title="Show tips"
          value={showTips}
          onChange={on =>
            useWalkthroughs.getState().setShowTips(on).catch(warn)
          }
          trackOn={colors.buckram}
        />
      </Group>

      <Group header="Tips by page">
        {WALKTHROUGHS.map(w => {
          const done = seen.includes(w.id);
          return (
            <Row
              key={w.id}
              title={w.name}
              accessibilityLabel={done ? `${w.name}, seen` : w.name}
              right={
                done ? (
                  <CheckIcon color={colors.buckram} size={sizes.rowIcon} />
                ) : null
              }
              onPress={() => replayWalkthrough(w.id)}
            />
          );
        })}
      </Group>
    </PageScroll>
  );
}

const useStyles = makeStyles(colors => ({
  scroll: { flex: 1, backgroundColor: colors.paper },
  content: { padding: spacing.md, gap: spacing.lg, paddingBottom: spacing.xl },
}));
