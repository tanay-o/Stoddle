// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * One profile (0.10.0): its private label, name, @handle, About, look, and what it reads and is
 * into. Every change saves at once and reaches the circles and friends that see it.
 */
import React, { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { BINDING_NAMES } from '../../domain/bindings';
import { EMOJI_LABELS, SYMBOLS, cleanAbout } from '../../domain/profile';
import {
  FORMATS,
  FORMAT_LABELS,
  GENRES,
  toggleGenre,
  INTERESTS,
  LABEL_MAX,
  PACES,
  PACE_LABELS,
  cleanHandle,
  handleProblem,
} from '../../domain/profiles';
import { validateDisplayName } from '../../domain/validate';
import { useCircles } from '../../stores/circles';
import { useFriends } from '../../stores/friends';
import { toggled } from '../../stores/onboardingDraft';
import { usePeople } from '../../stores/people';
import { deleteProfile, saveProfile } from '../../stores/profileSync';
import type { ProfilePatch } from '../../stores/profiles';
import { circlesUsing, useProfiles } from '../../stores/profiles';
import { PageScroll } from '../../ui/PageScroll';
import { Avatar } from '../../ui/Avatar';
import { useDialInset } from '../../ui/dialInset';
import { Group, Row } from '../../ui/Group';
import { haptics } from '../../ui/haptics';
import { CheckIcon } from '../../ui/icons';
import { TextPrompt } from '../../ui/TextPrompt';
import {
  bindings,
  insets,
  makeStyles,
  spacing,
  useColors,
} from '../../ui/theme';
import { ChipGrid } from '../onboarding/ChipGrid';
import { LanguagePicker } from '../onboarding/LanguagePicker';
import type { MeParams } from './MeNavigator';
import { cleanLabel } from './ProfilesScreen';
import { DeleteProfilePrompt } from './DeleteProfilePrompt';

type Props = NativeStackScreenProps<MeParams, 'ProfileEdit'>;

type Field = 'label' | 'name' | 'handle' | 'about';

const DISC = 40;
const warn = (error: unknown) => console.warn('[profile]', error);

export function ProfileEditScreen({ navigation, route }: Props) {
  const styles = useStyles();
  const colors = useColors();
  const dialPad = useDialInset();
  const profiles = useProfiles(state => state.profiles);
  const profile = profiles.find(p => p.id === route.params.id);
  const first = profiles[0]?.id === route.params.id;
  const circles = useCircles(state => state.circles);
  const friends = useFriends(state => state.friends);
  const people = usePeople(state => state.people);
  const [editing, setEditing] = useState<Field | null>(null);
  const [used, setUsed] = useState<string[]>([]);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    navigation.setOptions({ title: profile?.label ?? 'Profile' });
  }, [navigation, profile?.label]);

  useEffect(() => {
    circlesUsing(route.params.id).then(setUsed).catch(warn);
  }, [route.params.id, profiles]);

  if (!profile) return null;
  const save = (patch: ProfilePatch) =>
    saveProfile(profile.id, patch).catch(warn);
  const otherHandles = profiles
    .filter(p => p.id !== profile.id)
    .map(p => p.handle);
  const takenColours = profiles
    .filter(p => p.id !== profile.id)
    .map(p => p.colour);
  const circleNames = circles.filter(c => used.includes(c.id)).map(c => c.name);
  const friendNames = friends
    .filter(f => f.profileId === profile.id)
    .map(
      f =>
        people.find(p => p.address === f.address)?.name ??
        f.card?.name ??
        'Someone',
    );

  const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
  const deleteMessage = `Your circles and friends who see it (${count(
    circleNames.length,
    'circle',
  )}, ${count(friendNames.length, 'friend')}) will see ${
    profiles[0].label
  } instead. This can't be undone.`;

  const prompt = (field: Field) => {
    const common = {
      visible: editing === field,
      onCancel: () => setEditing(null),
    };
    const done = async (patch: ProfilePatch) => {
      await save(patch);
      setEditing(null);
    };
    switch (field) {
      case 'label':
        return (
          <TextPrompt
            {...common}
            key={field}
            heading="Profile name"
            message="Only you see it."
            label="Name"
            action="Save"
            initial={profile.label}
            invalid={`1 to ${LABEL_MAX} characters.`}
            parse={cleanLabel}
            onSave={label => done({ label })}
          />
        );
      case 'name':
        return (
          <TextPrompt
            {...common}
            key={field}
            heading="Name"
            message="What readers see."
            label="Name"
            action="Save"
            initial={profile.name}
            invalid="Use 2 to 32 characters."
            parse={text => (validateDisplayName(text) ? text.trim() : null)}
            onSave={name => done({ name })}
          />
        );
      case 'handle':
        return (
          <TextPrompt
            {...common}
            key={field}
            heading="Handle"
            message="Letters, numbers and _."
            label="Handle"
            action="Save"
            initial={profile.handle}
            invalid="Use 3 to 20 letters, numbers or _, not one you already use."
            parse={text => {
              const handle = cleanHandle(text);
              return handleProblem(handle, otherHandles) ? null : handle;
            }}
            onSave={handle => done({ handle })}
          />
        );
      case 'about':
        return (
          <TextPrompt
            {...common}
            key={field}
            heading="About"
            message="One line about you."
            label="About"
            action="Save"
            initial={profile.about}
            invalid="Up to 80 characters."
            parse={text => cleanAbout(text)}
            onSave={about => done({ about })}
          />
        );
    }
  };

  return (
    <PageScroll
      style={styles.scroll}
      contentContainerStyle={[styles.content, { paddingBottom: dialPad }]}
    >
      <View style={styles.preview}>
        <Avatar
          name={profile.name}
          seed={profile.handle}
          size={72}
          look={{ symbol: profile.symbol, colour: profile.colour }}
        />
      </View>
      <Group inset={insets.plain} footer="Only you see the profile's name.">
        <Row
          title="Profile"
          value={profile.label}
          chevron
          onPress={() => setEditing('label')}
        />
        <Row
          title="Name"
          value={profile.name}
          chevron
          onPress={() => setEditing('name')}
        />
        <Row
          title="Handle"
          value={`@${profile.handle}`}
          chevron
          onPress={() => setEditing('handle')}
        />
        <Row
          title="About"
          value={profile.about || 'None'}
          chevron
          onPress={() => setEditing('about')}
        />
      </Group>

      <Section title="Emoji">
        <View style={styles.grid}>
          {SYMBOLS.map(symbol => (
            <Pressable
              key={symbol}
              accessibilityRole="radio"
              accessibilityLabel={EMOJI_LABELS[symbol]}
              accessibilityState={{ checked: profile.symbol === symbol }}
              onPress={() => {
                const next = profile.symbol === symbol ? null : symbol;
                save({
                  symbol: next,
                  picture:
                    profile.picture === 'photo'
                      ? 'photo'
                      : next
                      ? 'symbol'
                      : 'initials',
                });
              }}
              style={profile.symbol === symbol && styles.ringed}
            >
              <Avatar
                name=""
                seed={profile.handle}
                size={DISC}
                look={{ symbol, colour: profile.colour }}
              />
            </Pressable>
          ))}
        </View>
      </Section>

      <Section
        title="Colour"
        note="A colour another profile wears can't be picked."
      >
        <View style={styles.grid}>
          {BINDING_NAMES.map(colour => {
            const taken = takenColours.includes(colour);
            return (
              <Pressable
                key={colour}
                accessibilityRole="radio"
                accessibilityLabel={bindings[colour].label}
                accessibilityState={{
                  checked: profile.colour === colour,
                  disabled: taken,
                }}
                disabled={taken}
                onPress={() => save({ colour })}
                style={[
                  styles.swatch,
                  { backgroundColor: bindings[colour].light },
                  taken && styles.taken,
                ]}
              >
                {profile.colour === colour && (
                  <CheckIcon color={colors.onBinding} size={16} />
                )}
              </Pressable>
            );
          })}
        </View>
      </Section>

      <Section
        title="What you read"
        note="At least two. Stoddle picks are chosen from these."
      >
        <ChipGrid
          items={GENRES}
          selected={profile.genres}
          onToggle={g => save({ genres: toggleGenre(profile.genres, g) })}
        />
      </Section>
      <Section title="Formats">
        <ChipGrid
          items={FORMATS}
          labels={FORMAT_LABELS}
          selected={profile.formats}
          onToggle={f =>
            save({
              formats: toggled(profile.formats, f as (typeof FORMATS)[number]),
            })
          }
        />
      </Section>
      <Section title="Pace">
        <ChipGrid
          items={PACES}
          labels={PACE_LABELS}
          selected={profile.pace ? [profile.pace] : []}
          onToggle={p =>
            save({
              pace: profile.pace === p ? null : (p as (typeof PACES)[number]),
            })
          }
        />
      </Section>
      <Section title="Languages">
        <LanguagePicker
          selected={profile.languages}
          onToggle={l => save({ languages: toggled(profile.languages, l) })}
        />
      </Section>
      <Section title="Interests">
        <ChipGrid
          items={INTERESTS}
          selected={profile.interests}
          onToggle={i => save({ interests: toggled(profile.interests, i) })}
        />
      </Section>
      {profile.favourites.length > 0 && (
        <Group header="Favourites" inset={insets.plain}>
          {profile.favourites.map((book, i) => (
            <Row
              key={`${book.title}|${i}`}
              title={book.title}
              subtitle={book.author}
              right={<Text style={styles.remove}>Remove</Text>}
              onPress={() =>
                save({
                  favourites: profile.favourites.filter((_, j) => j !== i),
                })
              }
            />
          ))}
        </Group>
      )}

      <Group
        header="Used by"
        inset={insets.plain}
        footer={
          circleNames.length + friendNames.length === 0
            ? 'No circle or friend sees this profile yet.'
            : null
        }
      >
        {circleNames.map(name => (
          <Row key={`c${name}`} title={name} value="Circle" />
        ))}
        {friendNames.map((name, i) => (
          <Row key={`f${i}`} title={name} value="Friend" />
        ))}
      </Group>

      {first && profiles.length > 1 && (
        <Group
          inset={insets.plain}
          footer="To delete this profile, make another one main first."
        >
          <Row
            title="Main profile"
            right={<CheckIcon color={colors.buckram} size={20} />}
          />
        </Group>
      )}
      {!first && (
        <Group
          inset={insets.plain}
          footer="It also becomes the profile you're on. Circles and friends keep seeing the one they see now."
        >
          <Row
            title="Make main profile"
            tone="accent"
            centered
            onPress={() => {
              haptics.choose();
              useProfiles.getState().setMain(profile.id).catch(warn);
            }}
          />
        </Group>
      )}
      {!first && (
        <Group inset={insets.plain}>
          <Row
            title="Delete profile"
            tone="danger"
            centered
            onPress={() => setDeleting(true)}
          />
        </Group>
      )}
      {(['label', 'name', 'handle', 'about'] as Field[]).map(prompt)}
      <DeleteProfilePrompt
        visible={deleting}
        label={profile.label}
        message={deleteMessage}
        onCancel={() => setDeleting(false)}
        onDelete={() => {
          setDeleting(false);
          deleteProfile(profile.id)
            .then(() => navigation.goBack())
            .catch(warn);
        }}
      />
    </PageScroll>
  );
}

function Section({
  title,
  note,
  children,
}: {
  title: string;
  note?: string;
  children: React.ReactNode;
}) {
  const styles = useStyles();
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle} accessibilityRole="header">
        {title}
      </Text>
      {children}
      {note && <Text style={styles.note}>{note}</Text>}
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  scroll: { flex: 1, backgroundColor: colors.paper },
  content: { paddingVertical: spacing.md, gap: spacing.lg },
  preview: { alignItems: 'center' },
  section: { paddingHorizontal: spacing.md, gap: spacing.sm },
  sectionTitle: {
    ...type.footnote,
    color: colors.faded,
    textTransform: 'uppercase',
  },
  note: { ...type.footnote, color: colors.faded },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  ringed: {
    borderRadius: DISC,
    borderWidth: 2,
    borderColor: colors.buckram,
    margin: -2,
  },
  swatch: {
    width: DISC,
    height: DISC,
    borderRadius: DISC / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  taken: { opacity: 0.25 },
  remove: { ...type.subhead, color: colors.danger },
}));
