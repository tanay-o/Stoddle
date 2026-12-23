// SPDX-License-Identifier: AGPL-3.0-or-later
/** Settings → Privacy & Security → Blocked people. */
import React, { useEffect } from 'react';
import { Pressable, Text } from 'react-native';

import { shortAddress } from '../../domain/docs';
import { knownName } from '../../domain/people';
import { useDirect } from '../../stores/direct';
import { usePeople } from '../../stores/people';
import { Group, Row } from '../../ui/Group';
import { makeStyles, sizes } from '../../ui/theme';
import { SettingsPage } from './SettingsPage';

const warn = (error: unknown) => console.warn('[blocked]', error);

export function BlockedScreen() {
  const styles = useStyles();
  const blocked = useDirect(state => state.blocked);
  const people = usePeople(state => state.people);

  useEffect(() => {
    useDirect.getState().refresh().catch(warn);
  }, []);

  const nameOf = (address: string) =>
    knownName(people.find(p => p.address === address)) ?? shortAddress(address);

  return (
    <SettingsPage>
      <Group
        footer={
          blocked.length === 0
            ? "You haven't blocked anyone."
            : "A blocked person's messages don't reach this phone."
        }
      >
        {blocked.map(address => (
          <Row
            key={address}
            title={nameOf(address)}
            right={
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Unblock ${nameOf(address)}`}
                onPress={() =>
                  useDirect.getState().unblock(address).catch(warn)
                }
                style={styles.unblock}
              >
                <Text style={styles.unblockText}>Unblock</Text>
              </Pressable>
            }
          />
        ))}
      </Group>
    </SettingsPage>
  );
}

const useStyles = makeStyles((colors, type) => ({
  unblock: { minHeight: sizes.minTap, justifyContent: 'center' },
  unblockText: { ...type.body, color: colors.buckram },
}));
