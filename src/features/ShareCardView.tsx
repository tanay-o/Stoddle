// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A profile's card, exactly as someone else sees it (0.10.0): on onboarding's last step, on What
 * others see, and for other readers in People and the profile sheet. Empty parts are left out.
 */
import React from 'react';
import { Text, View } from 'react-native';
import Animated, { LinearTransition, useReducedMotion } from 'react-native-reanimated';

import { FORMAT_LABELS, PACE_LABELS } from '../domain/profiles';
import type { ShareCard } from '../domain/shareCard';
import { Avatar } from '../ui/Avatar';
import { duration } from '../ui/motion';
import { makeStyles, radius, sizes, spacing } from '../ui/theme';

interface Props {
  card: ShareCard;
  /** For the avatar's colour when the card has none. */
  seed: string;
  /** Your own photo, shown only on your own phone. */
  photo?: string | null;
  /** Highlighted as "In common". */
  common?: string[];
  aboutTestID?: string;
}

function untilDate(at: number): string {
  return new Date(at).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function ShareCardView({ card, seed, photo, common = [], aboutTestID }: Props) {
  const styles = useStyles();
  const reduced = useReducedMotion();
  const layout = reduced ? undefined : LinearTransition.duration(duration.standard);
  const line = [
    card.formats.map(f => FORMAT_LABELS[f]).join(', '),
    card.pace ? PACE_LABELS[card.pace] : '',
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <Animated.View style={styles.card} layout={layout} accessibilityLabel={`${card.name}'s card`}>
      <View style={styles.head}>
        <Avatar
          name={card.name}
          seed={seed}
          size={sizes.avatarLarge}
          look={{ symbol: card.symbol, colour: card.colour }}
          photo={photo}
        />
        <View style={styles.names}>
          <Text style={styles.name}>{card.name}</Text>
          {card.handle !== '' && <Text style={styles.handle}>@{card.handle}</Text>}
        </View>
      </View>
      {card.about && (
        <Text testID={aboutTestID} style={styles.about}>
          {card.about}
        </Text>
      )}
      {common.length > 0 && (
        <Section title="In common">
          <Tags items={common} accent />
        </Section>
      )}
      {card.genres.length > 0 && (
        <Section title="Reads">
          <Tags items={card.genres} />
        </Section>
      )}
      {line !== '' && (
        <Section title="How">
          <Text style={styles.text}>{line}</Text>
        </Section>
      )}
      {card.languages.length > 0 && (
        <Section title="Languages">
          <Text style={styles.text}>{card.languages.join(', ')}</Text>
        </Section>
      )}
      {card.interests.length > 0 && (
        <Section title="Into">
          <Tags items={card.interests} />
        </Section>
      )}
      {card.favourites.length > 0 && (
        <Section title="Favourites">
          {card.favourites.map(book => (
            <Text key={`${book.title}|${book.author}`} style={styles.text}>
              <Text style={styles.title}>{book.title}</Text>
              {book.author !== '' ? ` — ${book.author}` : ''}
            </Text>
          ))}
        </Section>
      )}
      {card.pastNames.length > 0 && (
        <Section title="Also known as">
          {card.pastNames.map(p => (
            <Text key={`${p.name}|${p.until}`} style={styles.text}>
              {`${p.name} · until ${untilDate(p.until)}`}
            </Text>
          ))}
        </Section>
      )}
    </Animated.View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

function Tags({ items, accent }: { items: string[]; accent?: boolean }) {
  const styles = useStyles();
  return (
    <View style={styles.tags}>
      {items.map(item => (
        <View key={item} style={[styles.tag, accent && styles.tagAccent]}>
          <Text style={[styles.tagText, accent && styles.tagAccentText]}>{item}</Text>
        </View>
      ))}
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  card: {
    backgroundColor: colors.leaf,
    borderRadius: radius.md,
    padding: spacing.card,
    gap: spacing.md,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.row },
  names: { flex: 1 },
  name: { ...type.title2, color: colors.ink },
  handle: { ...type.subhead, color: colors.faded },
  about: { ...type.bodySerif, color: colors.ink },
  section: { gap: spacing.xs },
  sectionTitle: { ...type.footnote, color: colors.faded },
  text: { ...type.subhead, color: colors.ink },
  title: { ...type.subhead, fontFamily: type.headline.fontFamily, color: colors.ink },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  tag: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.sm,
    backgroundColor: colors.pressed,
  },
  tagAccent: {
    backgroundColor: colors.buckramSoft,
    borderWidth: 1,
    borderColor: colors.buckram,
  },
  tagText: { ...type.footnote, color: colors.ink },
  tagAccentText: { color: colors.buckram },
}));
