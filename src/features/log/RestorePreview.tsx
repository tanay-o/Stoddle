// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What restoring a Stoddle export adds, with the main profile to pick, and Restore. Shared by
 * Import and the first-launch Restore screen.
 */
import React from 'react';
import { Text } from 'react-native';

import { restoreIsEmpty } from '../../domain/exportData';
import type { AppExportError, RestorePlan } from '../../domain/exportData';
import { Button } from '../../ui/Button';
import { Group, Row } from '../../ui/Group';
import { CheckIcon } from '../../ui/icons';
import { makeStyles, spacing, useColors } from '../../ui/theme';

/** Why a Stoddle export can't be restored, as the Import screen says it. */
export const RESTORE_ERRORS: Record<AppExportError, string> = {
  NOT_STODDLE: "That file isn't a Stoddle export.",
  NEWER_VERSION:
    'That export comes from a newer version of the app. Update the app, then try again.',
  DAMAGED: "That export is damaged and can't be restored. Nothing was added.",
};

const plural = (count: number, one: string, many: string) =>
  `${count} ${count === 1 ? one : many}`;

export function RestorePreview({
  plan,
  busy,
  onMain,
  onRestore,
}: {
  plan: RestorePlan;
  busy: boolean;
  onMain: (id: string) => void;
  onRestore: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const c = plan.counts;
  if (restoreIsEmpty(plan))
    return (
      <Text style={styles.note}>
        Everything in this export is already on this phone.
      </Text>
    );
  const rows: [string, number][] = [
    ['New books', c.newBooks],
    ['Books already here', c.alreadyHere],
    ['Reading sessions', c.sessions],
    ['Earlier reads', c.reads],
    ['Words', c.words],
    ['Quotes', c.quotes],
    ['New lists', c.lists],
    ['Profiles', c.profiles],
  ];
  return (
    <>
      <Group
        header="From a Stoddle export"
        footer={[
          'Books already here keep everything they have and get only what they are missing, such as sessions, quotes and words. Nothing is overwritten or deleted.',
          c.profilesSkipped > 0
            ? `${plural(
                c.profilesSkipped,
                'profile stays',
                'profiles stay',
              )} out: five is the most.`
            : null,
        ]
          .filter(Boolean)
          .join(' ')}
      >
        {rows
          .filter(([, count]) => count > 0)
          .map(([title, count]) => (
            <Row key={title} title={title} value={String(count)} />
          ))}
      </Group>
      {plan.mainChoices.length > 0 && (
        <Group
          header="Main profile"
          footer="You'll be on this profile after restoring, and it can't be deleted. All profiles are kept, and any with the same name gets a number. You can delete the others in Profiles, from your profile in Settings."
        >
          {plan.mainChoices.map(p => {
            const title =
              p.label === p.name ? p.name : `${p.label} · ${p.name}`;
            const from = p.restored ? 'From the file' : 'On this phone';
            const chosen = p.id === plan.mainId;
            return (
              <Row
                key={p.id}
                title={title}
                subtitle={from}
                accessibilityLabel={`${title}, ${from}${
                  chosen ? ', selected' : ''
                }`}
                right={
                  chosen ? <CheckIcon color={colors.buckram} size={20} /> : null
                }
                onPress={() => onMain(p.id)}
              />
            );
          })}
        </Group>
      )}
      <Button title="Restore" busy={busy} onPress={onRestore} />
    </>
  );
}

const useStyles = makeStyles((colors, type) => ({
  note: {
    ...type.subhead,
    color: colors.faded,
    paddingHorizontal: spacing.md,
  },
}));
