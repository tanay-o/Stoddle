// SPDX-License-Identifier: AGPL-3.0-or-later
/** What others see (0.10.0): the active profile's card as others get it, with a switch per field. */
import React from 'react';

import { SHARE_FIELDS, SHARE_LABELS } from '../../domain/profiles';
import { shareCard } from '../../domain/shareCard';
import { saveProfile, setVersionShown } from '../../stores/profileSync';
import { useProfiles } from '../../stores/profiles';
import { PageScroll } from '../../ui/PageScroll';
import { useDialInset } from '../../ui/dialInset';
import { SwitchRow } from '../../ui/FormRows';
import { Group } from '../../ui/Group';
import { haptics } from '../../ui/haptics';
import { makeStyles, spacing, useColors } from '../../ui/theme';
import { hasData } from '../onboarding/ShareScreen';
import { ShareCardView } from '../ShareCardView';

const warn = (error: unknown) => console.warn('[share]', error);

export function WhatOthersSeeScreen() {
  const styles = useStyles();
  const colors = useColors();
  const dialPad = useDialInset();
  const profile = useProfiles(state => state.active());
  const versions = useProfiles(state =>
    profile ? state.versions[profile.id] ?? [] : [],
  );
  if (!profile) return null;
  const fields = SHARE_FIELDS.filter(f => hasData(profile, f, versions.length));
  const dateOf = (at: number) =>
    new Date(at).toLocaleDateString(undefined, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });

  return (
    <PageScroll
      style={styles.scroll}
      contentContainerStyle={[styles.content, { paddingBottom: dialPad }]}
    >
      <ShareCardView
        card={shareCard(profile, versions)}
        seed={profile.handle}
      />
      <Group
        header={`Shown in ${profile.label}`}
        footer="Circles and friends on this profile see this card. Your name, @handle and look always show."
      >
        {fields.map(field => (
          <SwitchRow
            key={field}
            title={SHARE_LABELS[field]}
            value={profile.shares[field]}
            trackOn={colors.buckram}
            onChange={on => {
              haptics.tick();
              saveProfile(profile.id, {
                shares: { ...profile.shares, [field]: on },
              }).catch(warn);
            }}
          />
        ))}
      </Group>
      {versions.length > 0 && profile.shares.pastVersions && (
        <Group
          header="Past names"
          footer="Each one shows only if you turn it on."
        >
          {versions.map(v => (
            <SwitchRow
              key={v.until}
              title={`${v.name}, until ${dateOf(v.until)}`}
              value={v.shown}
              trackOn={colors.buckram}
              onChange={on =>
                setVersionShown(profile.id, v.until, on).catch(warn)
              }
            />
          ))}
        </Group>
      )}
    </PageScroll>
  );
}

const useStyles = makeStyles(colors => ({
  scroll: { flex: 1, backgroundColor: colors.paper },
  content: { padding: spacing.md, gap: spacing.lg },
}));
