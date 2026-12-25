// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The new setup, offered once to a reader who already has Stoddle (1.2, user-approved pictures
 * 2026-12-26): keep their profile, make another, or start over. It opens by itself when nothing else
 * is going on, and from Settings → Help → Take setup again. Not now is final: it never comes back by
 * itself.
 */
import React, { useEffect, useState } from 'react';
import { BackHandler, StyleSheet } from 'react-native';
import Animated, {
  ReduceMotion,
  SlideInDown,
  SlideOutDown,
} from 'react-native-reanimated';

import { canAddProfile } from '../../domain/profiles';
import { useLibrary } from '../../stores/library';
import { useOnboardingDraft } from '../../stores/onboardingDraft';
import { useProfiles } from '../../stores/profiles';
import { draftForAgain } from '../../stores/saveAgain';
import { invitationDue, useSetupAgain } from '../../stores/setupAgain';
import { Group, Row } from '../../ui/Group';
import { PersonIcon, PlusIcon, AgainIcon } from '../../ui/icons';
import { duration } from '../../ui/motion';
import { makeStyles, sizes, useColors } from '../../ui/theme';
import { useQuiet } from '../useQuiet';
import { SetupPage } from './SetupPage';
import { StartOverPage } from './StartOverPage';

/** How long nothing else may be showing before it opens by itself. */
export const INVITE_MS = 1200;

export function InvitationHost({ wait }: { wait: boolean }) {
  const styles = useStyles();
  const inviting = useSetupAgain(state => state.inviting);
  const due = useSetupAgain(invitationDue);
  const quiet = useQuiet(wait);
  useEffect(() => {
    if (!due || !quiet || inviting) return undefined;
    const timer = setTimeout(() => {
      const again = useSetupAgain.getState();
      again.invite();
      again.handled().catch(error => console.warn('[setup]', error));
    }, INVITE_MS);
    return () => clearTimeout(timer);
  }, [due, quiet, inviting]);
  if (!inviting) return null;
  return (
    <Animated.View
      entering={SlideInDown.duration(duration.emphasized).reduceMotion(
        ReduceMotion.System,
      )}
      exiting={SlideOutDown.duration(duration.standard).reduceMotion(
        ReduceMotion.System,
      )}
      style={styles.page}
      accessibilityViewIsModal
      testID="invitation"
    >
      <Invitation />
    </Animated.View>
  );
}

function begin(way: 'keep' | 'new'): void {
  useOnboardingDraft.getState().reset();
  useOnboardingDraft.getState().start(way, {
    draft: draftForAgain(way),
    goals: useLibrary.getState().goals,
  });
  useSetupAgain.getState().begin(way);
}

function Invitation() {
  const colors = useColors();
  const profiles = useProfiles(state => state.profiles.length);
  const [startingOver, setStartingOver] = useState(false);
  const { dismiss } = useSetupAgain.getState();
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      // Start over has its own, for while it saves or erases.
      if (startingOver) return false;
      dismiss();
      return true;
    });
    return () => back.remove();
  }, [startingOver, dismiss]);

  if (startingOver)
    return <StartOverPage onLeave={() => setStartingOver(false)} />;
  const icon = { color: colors.buckram, size: sizes.rowIcon };
  return (
    <SetupPage
      title="Stoddle has a new start."
      line="A minute or two. Your books stay."
      skip="Not now"
      onSkip={dismiss}
    >
      <Group>
        <Row
          title="Keep my profile"
          subtitle="Look it over, change what you like"
          left={<PersonIcon {...icon} />}
          chevron
          onPress={() => begin('keep')}
        />
        {canAddProfile(profiles) ? (
          <Row
            title="Make a new profile"
            subtitle="Beside this one, with the same books"
            left={<PlusIcon {...icon} />}
            chevron
            onPress={() => begin('new')}
          />
        ) : null}
        <Row
          title="Start over"
          subtitle="Save a copy, erase, bring it back"
          left={<AgainIcon {...icon} />}
          chevron
          onPress={() => setStartingOver(true)}
        />
      </Group>
    </SetupPage>
  );
}

const useStyles = makeStyles(colors => ({
  page: { ...StyleSheet.absoluteFill, backgroundColor: colors.paper },
}));
