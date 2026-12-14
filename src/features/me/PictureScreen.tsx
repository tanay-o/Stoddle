// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Picture, from Me: the symbol and colour your circles see (or your initials), and a photo that
 * stays on this phone. Every choice saves at once through `changeMyProfile`; only the symbol and
 * colour ever reach a circle.
 */
import React, { useState } from 'react';
import { Alert, Linking, Pressable, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useCameraPermission } from 'react-native-vision-camera';

import { BINDING_NAMES, bindingForSeed } from '../../domain/bindings';
import type { BindingName } from '../../domain/bindings';
import { EMOJI, EMOJI_LABELS, SYMBOLS } from '../../domain/profile';
import type { ProfileLook } from '../../domain/profile';
import { changeMyProfile } from '../../stores/circles';
import { useIdentity } from '../../stores/identity';
import { PageScroll } from '../../ui/PageScroll';
import { Avatar } from '../../ui/Avatar';
import { useDialInset } from '../../ui/dialInset';
import { SwitchRow } from '../../ui/FormRows';
import { initials } from '../../ui/format';
import { Group, Row } from '../../ui/Group';
import { CheckIcon } from '../../ui/icons';
import {
  bindings,
  insets,
  makeStyles,
  sizes,
  spacing,
  useColors,
} from '../../ui/theme';
import type { MeParams } from './MeNavigator';
import { choosePhoto, photoErrorCode } from '../photoPicker';
import type { PhotoSource } from '../photoPicker';
import { useConfirm } from '../../ui/useConfirm';

type Props = NativeStackScreenProps<MeParams, 'Picture'>;

export const PICTURE_FOOTER =
  'Your circles see your emoji. Your photo stays on this phone.';

/** A symbol or colour choice: a tap target, the disc inside its ring. */
const TILE = sizes.minTap;
const RING = 3;

const CAMERA_TEXT =
  'To take a photo, allow camera access in Settings. It stays on this phone.';
const LIBRARY_TEXT =
  'To choose a photo, allow photo access in Settings. It stays on this phone.';

export const SAVE_FAILED = 'Unable to save your picture. Try again.';
type Section = 'emoji' | 'colour' | 'photo';

/** Access was refused: only Settings can give it back. */
function askForSettings(title: string, text: string) {
  Alert.alert(title, text, [
    { text: 'Cancel', style: 'cancel' },
    {
      text: 'Settings',
      isPreferred: true,
      onPress: () => Linking.openSettings(),
    },
  ]);
}

export function PictureScreen(_props: Props) {
  const styles = useStyles();
  const { ask, sheet } = useConfirm();
  const colors = useColors();
  // The dial floats over the screen: the content ends above it.
  const dialPad = useDialInset();
  const name = useIdentity(state => state.name) ?? '?';
  const address = useIdentity(state => state.address);
  const picture = useIdentity(state => state.picture);
  const symbol = useIdentity(state => state.symbol);
  const colour = useIdentity(state => state.colour);
  const photo = useIdentity(state => state.photo);
  const camera = useCameraPermission();
  const seed = address ?? name;
  const look: ProfileLook = { symbol, colour };
  const shown: BindingName = colour ?? bindingForSeed(seed);
  const disc = bindings[shown].light;
  const showingPhoto = picture === 'photo' && photo !== null;

  /** The section whose last change didn't save, so the message shows where the tap was. */
  const [failed, setFailed] = useState<Section | null>(null);
  const save = (
    patch: Parameters<typeof changeMyProfile>[0],
    at: Section = 'photo',
  ) => {
    setFailed(null);
    return changeMyProfile(patch).catch(error => {
      console.warn('[picture]', error);
      setFailed(at);
    });
  };
  const footer = (section: Section, otherwise: string) => ({
    footer: failed === section ? SAVE_FAILED : otherwise,
    footerTone: failed === section ? ('danger' as const) : ('muted' as const),
  });

  async function addPhoto(source: PhotoSource) {
    if (source === 'camera' && !camera.hasPermission) {
      if (!camera.canRequestPermission) {
        askForSettings('Camera Access Is Off', CAMERA_TEXT);
        return;
      }
      if (!(await camera.requestPermission())) return;
    }
    try {
      const taken = await choosePhoto(source);
      if (taken) await save({ photo: taken, picture: 'photo' });
    } catch (error) {
      const why = photoErrorCode(error);
      if (why === 'camera') askForSettings('Camera Access Is Off', CAMERA_TEXT);
      else if (why === 'library')
        askForSettings('Photo Access Is Off', LIBRARY_TEXT);
      else {
        console.warn('[picture]', error);
        Alert.alert('Unable to Use Photo', 'Try a different photo.', [
          { text: 'OK' },
        ]);
      }
    }
  }

  function removePhoto() {
    ask({
      message:
        'Your photo will be deleted from this phone. Your circles keep seeing your symbol.',
      action: {
        title: 'Remove Photo',
        destructive: true,
        onPress: () => {
          save({ photo: null, picture: symbol ? 'symbol' : 'initials' });
        },
      },
    });
  }

  return (
    <PageScroll
      style={styles.scroll}
      contentContainerStyle={[styles.content, { paddingBottom: dialPad }]}
    >
      <View style={styles.preview}>
        <Avatar
          name={name}
          seed={seed}
          size={sizes.avatarLarge}
          look={look}
          photo={showingPhoto ? photo : null}
        />
        {showingPhoto && (
          <View style={styles.seen}>
            <Avatar
              name={name}
              seed={seed}
              size={sizes.avatarSmall}
              look={look}
            />
            <Text style={styles.seenText}>Your circles see this</Text>
          </View>
        )}
      </View>

      <Group header="Emoji" {...footer('emoji', PICTURE_FOOTER)}>
        <View style={styles.grid} accessibilityRole="radiogroup">
          <Choice
            label="Initials"
            picked={symbol === null}
            onPress={() => save({ look: { symbol: null, colour } }, 'emoji')}
          >
            <View style={[styles.disc, { backgroundColor: disc }]}>
              <Text style={styles.initials}>{initials(name)}</Text>
            </View>
          </Choice>
          {SYMBOLS.map(each => (
            <Choice
              key={each}
              label={EMOJI_LABELS[each]}
              picked={symbol === each}
              onPress={() => save({ look: { symbol: each, colour } }, 'emoji')}
            >
              <View style={[styles.disc, { backgroundColor: disc }]}>
                <Text
                  style={{ fontSize: (TILE - 2 * RING) * 0.5 }}
                  allowFontScaling={false}
                >
                  {EMOJI[each]}
                </Text>
              </View>
            </Choice>
          ))}
        </View>
      </Group>

      <Group header="Colour" {...footer('colour', bindings[shown].label)}>
        <View style={styles.grid} accessibilityRole="radiogroup">
          {BINDING_NAMES.map(each => (
            <Choice
              key={each}
              label={bindings[each].label}
              picked={colour === each}
              onPress={() => save({ look: { symbol, colour: each } }, 'colour')}
            >
              <View
                style={[styles.disc, { backgroundColor: bindings[each].light }]}
              >
                {colour === each && (
                  <CheckIcon color={colors.onBinding} size={18} />
                )}
              </View>
            </Choice>
          ))}
        </View>
      </Group>

      <Group
        header="Photo"
        inset={insets.plain}
        {...footer(
          'photo',
          'Only this phone shows your photo: on Me, and on your own rows, such as in Members.',
        )}
      >
        <Row
          title="Choose a photo"
          tone="accent"
          onPress={() =>
            addPhoto('library').catch(error => console.warn('[picture]', error))
          }
        />
        <Row
          title="Take a photo"
          tone="accent"
          onPress={() =>
            addPhoto('camera').catch(error => console.warn('[picture]', error))
          }
        />
        {photo !== null && (
          <SwitchRow
            title="Show my photo"
            value={picture === 'photo'}
            trackOn={colors.buckram}
            onChange={on =>
              save({
                picture: on ? 'photo' : symbol ? 'symbol' : 'initials',
              })
            }
          />
        )}
        {photo !== null && (
          <Row title="Remove photo" tone="danger" onPress={removePhoto} />
        )}
      </Group>
      {sheet}
    </PageScroll>
  );
}

/** One round choice in a grid, ringed in ink when picked. */
function Choice({
  label,
  picked,
  onPress,
  children,
}: {
  label: string;
  picked: boolean;
  onPress: () => void;
  children: React.ReactNode;
}) {
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ selected: picked }}
      onPress={onPress}
      style={[styles.ring, picked && styles.ringPicked]}
    >
      {children}
    </Pressable>
  );
}

const useStyles = makeStyles((colors, type, fonts) => ({
  scroll: { flex: 1, backgroundColor: colors.paper },
  content: { padding: spacing.md, gap: spacing.lg, paddingBottom: spacing.xl },
  preview: { alignItems: 'center', gap: spacing.sm },
  seen: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  seenText: { ...type.footnote, color: colors.faded },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    padding: spacing.md,
  },
  ring: {
    width: TILE,
    height: TILE,
    padding: RING - 2,
    borderRadius: TILE / 2,
    borderWidth: 2,
    borderColor: colors.none,
  },
  ringPicked: { borderColor: colors.ink },
  disc: {
    flex: 1,
    borderRadius: TILE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: {
    ...type.footnote,
    color: colors.onBinding,
    fontFamily: fonts.semiBold,
  },
}));
