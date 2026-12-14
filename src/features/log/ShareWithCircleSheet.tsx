// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Share with circle (0.11.0, the user's request): from a book read in a circle, give the circle
 * your quotes and thoughts about it, and the cover you wear when it has an Open Library cover id.
 * They go over the mesh to the circle's members, who keep them even if you leave. Since
 * 2026-12-05 the cover you share becomes the circle's, and its picture goes to the members too.
 */
import React, { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import type { Contribution } from '../../domain/contributions';
import { Button } from '../../ui/Button';
import { GrowSheet } from '../../ui/GrowSheet';
import { haptics } from '../../ui/haptics';
import { CheckIcon } from '../../ui/icons';
import { makeStyles, radius, sizes, spacing, useColors } from '../../ui/theme';

export interface ShareTarget {
  circleId: string;
  name: string;
  /** The book's id in that circle. */
  circleBookId: string;
}

export interface ShareChoice {
  key: string;
  label: string;
  /** What it becomes, without the circle's book id. */
  item:
    | { kind: 'quote' | 'thought'; text: string; page?: number }
    | { kind: 'cover'; coverId: number };
}

export function ShareWithCircleSheet({
  visible,
  targets,
  choices,
  onShare,
  onClose,
}: {
  visible: boolean;
  targets: ShareTarget[];
  choices: ShareChoice[];
  onShare: (
    target: ShareTarget,
    items: { key: string; item: Contribution }[],
  ) => Promise<void>;
  onClose: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function share(target: ShareTarget) {
    setBusy(true);
    setError(null);
    try {
      const at = Date.now();
      await onShare(
        target,
        choices
          .filter(c => picked.includes(c.key))
          .map(c => ({
            // A cover is kept per circle book (2026-12-05): sharing another book's cover no
            // longer replaces this one's.
            key: c.key === 'cover' ? `cover.${target.circleBookId}` : c.key,
            item: { ...c.item, book: target.circleBookId, at } as Contribution,
          })),
      );
      haptics.choose();
      setPicked([]);
      onClose();
    } catch {
      setError("Unable to share. Try again when the circle's open.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <GrowSheet
      visible={visible}
      from={null}
      title="Share with circle"
      onClose={onClose}
    >
      <Text style={styles.note}>
        Everyone in the circle keeps what you share, even if you leave.
      </Text>
      {choices.length === 0 ? (
        <Text style={styles.note}>
          Nothing to share yet. Quotes and thoughts you add when you log reading
          show here.
        </Text>
      ) : (
        <ScrollView style={styles.list}>
          {choices.map(c => {
            const on = picked.includes(c.key);
            return (
              <Pressable
                key={c.key}
                accessibilityRole="checkbox"
                accessibilityLabel={c.label}
                accessibilityState={{ checked: on }}
                onPress={() =>
                  setPicked(p =>
                    on ? p.filter(k => k !== c.key) : [...p, c.key],
                  )
                }
                style={styles.choice}
              >
                <View style={[styles.box, on && styles.boxOn]}>
                  {on ? (
                    <CheckIcon
                      color={colors.onAccent}
                      size={sizes.rowIcon - 8}
                    />
                  ) : null}
                </View>
                <Text style={styles.label} numberOfLines={3}>
                  {c.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <View style={styles.buttons}>
        {targets.map(t => (
          <Button
            key={t.circleId}
            title={`Share with ${t.name}`}
            busy={busy}
            disabled={picked.length === 0}
            onPress={() => {
              share(t).catch(() => {});
            }}
          />
        ))}
      </View>
    </GrowSheet>
  );
}

const useStyles = makeStyles((colors, type) => ({
  note: { ...type.footnote, color: colors.faded },
  list: { maxHeight: 360 },
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.row,
    paddingVertical: spacing.sm,
  },
  box: {
    width: 24,
    height: 24,
    borderRadius: radius.sm,
    borderWidth: 1.5,
    borderColor: colors.rule,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxOn: { backgroundColor: colors.buckram, borderColor: colors.buckram },
  label: { ...type.body, color: colors.ink, flex: 1 },
  error: { ...type.footnote, color: colors.danger },
  buttons: { gap: spacing.sm, marginTop: spacing.sm },
}));
