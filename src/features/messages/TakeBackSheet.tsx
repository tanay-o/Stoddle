// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Taking back a message that hasn't reached them (1.2, user-approved pictures 2026-12-28): it asks
 * first, showing the message, and says so when it has already gone. `useTakeBack` gives a chat the
 * question; render `sheet` in it.
 */
import React, { useRef, useState } from 'react';
import { Text, View } from 'react-native';

import type { StoredMessage } from '../../data/messages';
import { useDirect } from '../../stores/direct';
import { ActionSheet } from '../../ui/ActionSheet';
import { makeStyles, radius, spacing } from '../../ui/theme';
import { personTop } from '../menuTop';

const warn = (error: unknown) => console.warn('[takeBack]', error);

export function useTakeBack(address: string, name: string) {
  const styles = useStyles();
  const [message, setMessage] = useState<StoredMessage | null>(null);
  const [gone, setGone] = useState(false);
  const [open, setOpen] = useState(false);
  /** Whether it was taken back, once asked to be. */
  const taken = useRef<Promise<boolean> | null>(null);

  return {
    ask(about: StoredMessage) {
      setMessage(about);
      setGone(false);
      setOpen(true);
    },
    sheet: (
      <ActionSheet
        visible={open}
        title={gone ? 'Too late to take back' : 'Take this message back?'}
        top={personTop(
          address,
          name,
          gone ? 'It has left your phone' : "Your phone won't send it",
        )}
        actions={[]}
        confirm={
          gone
            ? undefined
            : {
                title: 'Take back',
                destructive: true,
                onPress: () => {
                  taken.current = message
                    ? useDirect.getState().takeBack(message.id)
                    : null;
                },
              }
        }
        cancelTitle={gone ? 'Done' : 'Keep it'}
        onClose={() => setOpen(false)}
        // iOS shows a second sheet only once the first has gone.
        onDismissed={() => {
          const asked = taken.current;
          taken.current = null;
          asked
            ?.then(held => {
              if (held) return;
              setGone(true);
              setOpen(true);
            })
            .catch(warn);
        }}
      >
        <View style={styles.body}>
          <View style={styles.bubble}>
            <Text style={styles.text} numberOfLines={6}>
              {message?.text}
            </Text>
          </View>
          <Text style={styles.line}>
            {gone
              ? 'The message stays in this chat.'
              : `It goes from this chat. If it's already on its way, ${name} may still get it.`}
          </Text>
        </View>
      </ActionSheet>
    ),
  };
}

const useStyles = makeStyles((colors, type) => ({
  body: { padding: spacing.md, gap: spacing.md },
  bubble: {
    alignSelf: 'flex-end',
    maxWidth: '78%',
    borderRadius: radius.bubble,
    borderBottomRightRadius: radius.sm,
    paddingHorizontal: spacing.row,
    paddingVertical: spacing.sm,
    backgroundColor: colors.buckram,
  },
  text: { ...type.body, color: colors.onAccent },
  line: { ...type.subhead, color: colors.faded, textAlign: 'center' },
}));
