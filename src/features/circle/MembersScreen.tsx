// SPDX-License-Identifier: AGPL-3.0-or-later
import React, { useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { useIdentity } from '../../stores/identity';
import { useCircle } from '../../stores/circle';
import type { Member } from '../../stores/circle';
import { PageScroll } from '../../ui/PageScroll';
import { ActionSheet } from '../../ui/ActionSheet';
import type { SheetAction } from '../../ui/ActionSheet';
import { PersonAvatar } from '../PersonAvatar';
import { openProfile } from '../people/openProfile';

/** How long the action sheet takes to fade out (React Native's fade). */
const SHEET_FADE_MS = 350;
import { timeAgo } from '../../ui/format';
import { Group, Row } from '../../ui/Group';
import {
  EyeIcon,
  EyeOffIcon,
  MoreIcon,
  PersonAddIcon,
  PersonIcon,
  PersonOffIcon,
  ShieldIcon,
} from '../../ui/icons';
import { insets, makeStyles, spacing, useColors } from '../../ui/theme';
import { meshErrorText, shortAddress } from '../meshErrorText';
import type { CirclesParams } from '../circles/CirclesNavigator';
import { useDialInset } from '../../ui/dialInset';
import { useDialPageGems, useDialScroll } from '../dialPageGems';
import { useConfirm } from '../../ui/useConfirm';
import { personTop } from '../menuTop';

type Props = NativeStackScreenProps<CirclesParams, 'Members'>;

const nameOf = (member: Member) => member.name ?? shortAddress(member.address);

/** Two quiet lines: the role, then how fresh their reading is. */
function detail(member: Member, now: number): string[] {
  const parts = [member.role === 'admin' ? 'Admin' : 'Member'];
  if (member.hidden) parts.push('hidden from the board');
  return [
    parts.join(', '),
    member.updatedAt === null
      ? 'Not heard from yet'
      : `Updated ${timeAgo(member.updatedAt, now)}`,
  ];
}

export function MembersScreen({ navigation }: Props) {
  const colors = useColors();
  const styles = useStyles();
  const { ask, sheet } = useConfirm();
  // The dial floats over the screen: the content ends above it.
  const dialPad = useDialInset();
  const circleName = useCircle(state => state.name);
  const members = useCircle(state => state.members);
  const circleId = useCircle(state => state.circleId);
  const myRole = useCircle(state => state.myRole);
  const setRole = useCircle(state => state.setRole);
  const removeMember = useCircle(state => state.removeMember);
  const setHidden = useCircle(state => state.setHidden);
  const me = useIdentity(state => state.address);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Member | null>(null);
  const isAdmin = myRole === 'admin';
  const now = Date.now();

  function run(action: Promise<void>) {
    setError(null);
    action.catch(e => setError(meshErrorText(e)));
  }

  function confirmRemove(member: Member) {
    ask({
      message: `${nameOf(member)} won't get this circle's news any more.`,
      action: {
        title: 'Remove from circle',
        destructive: true,
        onPress: () => run(removeMember(member.address)),
      },
    });
  }

  function actionsFor(member: Member): SheetAction[] {
    return [
      {
        title: 'View profile',
        Icon: PersonIcon,
        // iOS shows one modal at a time: the sheet waits for this one to fade out.
        onPress: () =>
          setTimeout(
            () => openProfile(member.address, circleId),
            SHEET_FADE_MS,
          ),
      },
      member.role === 'admin'
        ? {
            title: 'Make a member',
            Icon: ShieldIcon,
            onPress: () => run(setRole(member.address, 'member')),
          }
        : {
            title: 'Make an admin',
            Icon: ShieldIcon,
            onPress: () => run(setRole(member.address, 'admin')),
          },
      {
        title: member.hidden ? 'Show on leaderboard' : 'Hide from leaderboard',
        Icon: member.hidden ? EyeIcon : EyeOffIcon,
        onPress: () => run(setHidden(member.address, !member.hidden)),
      },
      {
        title: 'Remove',
        Icon: PersonOffIcon,
        startsGroup: true,
        destructive: true,
        onPress: () => setTimeout(() => confirmRemove(member), SHEET_FADE_MS),
      },
    ];
  }

  // Invite is the screen's gem for admins (0.12.0).
  const dialScroll = useDialScroll();
  useDialPageGems(
    navigation,
    isAdmin
      ? [
          {
            key: 'invite',
            label: 'Invite a friend',
            Icon: PersonAddIcon,
            onPress: () => navigation.navigate('Invite'),
          },
        ]
      : [],
  );

  const sorted = [...members].sort((a, b) => {
    if (a.address === me) return -1;
    if (b.address === me) return 1;
    if (a.role !== b.role) return a.role === 'admin' ? -1 : 1;
    return nameOf(a).localeCompare(nameOf(b));
  });

  return (
    <PageScroll
      onScroll={dialScroll}
      style={styles.scroll}
      contentContainerStyle={[styles.content, { paddingBottom: dialPad }]}
    >
      <Group
        header={`${members.length} ${
          members.length === 1 ? 'member' : 'members'
        }`}
        footer={
          error ??
          (isAdmin ? 'Tap someone to change their role or remove them.' : null)
        }
        footerTone={error ? 'danger' : 'muted'}
        inset={insets.avatar}
      >
        {sorted.map(member => {
          const canManage = isAdmin && member.address !== me;
          return (
            <Row
              key={member.address}
              title={`${nameOf(member)}${
                member.address === me ? ' (you)' : ''
              }`}
              subtitle={detail(member, now)}
              left={
                <PersonAvatar name={nameOf(member)} address={member.address} />
              }
              right={
                canManage ? (
                  <MoreIcon color={colors.faint} size={22} />
                ) : undefined
              }
              onPress={
                canManage
                  ? () => setSelected(member)
                  : () => openProfile(member.address, circleId)
              }
              accessibilityLabel={
                canManage ? `${nameOf(member)}, manage` : undefined
              }
            />
          );
        })}
      </Group>
      <ActionSheet
        visible={selected !== null}
        title={selected ? nameOf(selected) : undefined}
        top={
          selected
            ? personTop(
                selected.address,
                nameOf(selected),
                `${selected.role === 'admin' ? 'Admin' : 'Member'}${
                  circleName ? ` of ${circleName}` : ''
                }`,
              )
            : undefined
        }
        actions={selected ? actionsFor(selected) : []}
        onClose={() => setSelected(null)}
      />
      {sheet}
    </PageScroll>
  );
}

const useStyles = makeStyles(colors => ({
  scroll: { flex: 1, backgroundColor: colors.paper },
  content: { padding: spacing.md, gap: spacing.lg },
}));
