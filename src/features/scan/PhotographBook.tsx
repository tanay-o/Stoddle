// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Photographing a book (1.2, F27; the user's design, 2026-12-24). A frame on the camera shows where
 * the front, spine or back goes. The app looks for the book's corners in the photo, the reader
 * checks and moves them, and what is inside is straightened and kept. The photo itself is only ever
 * in memory. It opens over whatever asked (`stores/bookPhoto`), with `openBookPhoto`.
 */
import React, { useEffect, useRef, useState } from 'react';
import {
  BackHandler,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, {
  FadeIn,
  FadeOut,
  useSharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path, Rect } from 'react-native-svg';
import { CommonResolutions, usePhotoOutput } from 'react-native-vision-camera';
import type { CameraPhotoOutput } from 'react-native-vision-camera';

import { PAGE_PHOTO } from '../../domain/bookPages';
import { frameFor, inPhoto } from '../../domain/bookCorners';
import type { Quad } from '../../domain/bookCorners';
import { COPY_SIDES } from '../../domain/bookCopy';
import type { CopySide } from '../../domain/bookCopy';
import { useBookPhoto } from '../../stores/bookPhoto';
import type { BookPhotoRequest } from '../../stores/bookPhoto';
import { BackButton } from '../../ui/BackButton';
import { findBook, openPhoto, sizeOf, straighten } from '../../ui/bookPhoto';
import type { BookPhoto } from '../../ui/bookPhoto';
import { Button } from '../../ui/Button';
import { haptics } from '../../ui/haptics';
import { duration } from '../../ui/motion';
import { SegmentedControl } from '../../ui/SegmentedControl';
import {
  cornerPaints,
  coverShadow,
  makeStyles,
  radius,
  sizes,
  spacing,
  useColors,
} from '../../ui/theme';
import { choosePhoto } from '../photoPicker';
import { CornerStage } from './CornerStage';
import { CameraAccess, ScanCamera } from './ScanCamera';

/** The camera starts once the page has faded in. */
const CAMERA_AFTER_MS = 450;
/** The camera's picture is as wide for its height as the photo, so the frame is true. */
const PICTURE = 3 / 4;
/** The tallest the sides are together at the end. */
const JACKET = 250;

const NAMES: Record<CopySide, string> = {
  front: 'Front',
  spine: 'Spine',
  back: 'Back',
};
const AIM: Record<CopySide, string> = {
  front: 'Lay the book flat and fit its front in the frame.',
  spine: 'Stand the book up and fit its spine in the frame.',
  back: 'Turn it over and fit its back in the frame.',
};

interface Shot {
  photo: BookPhoto;
  /** Where the corners started, for Reset, and where they are. */
  start: Quad;
  quad: Quad;
  found: boolean;
}
type Step = 'camera' | 'taking' | 'corners' | 'together';

export function PhotographBookHost() {
  const open = useBookPhoto(state => state.open);
  return open ? <PhotographBook request={open} /> : null;
}

/** Finds the book near the frame, or leaves the corners on it. */
function shotOf(photo: BookPhoto, frame: Quad): Shot {
  const found = findBook(photo, frame);
  const quad = found ?? frame;
  return { photo, start: quad, quad, found: found !== null };
}
/** A photo from the library was never framed, so the frame is laid over the whole of it. */
const chosenShot = (uri: string, side: CopySide, pages: number): Shot => {
  const photo = openPhoto(uri);
  return shotOf(photo, frameFor(side, pages, photo.width, photo.height));
};

function PhotographBook({ request }: { request: BookPhotoRequest }) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { copy, pages, take } = request;
  const [side, setSide] = useState<CopySide>(take[0] ?? 'front');
  const [shots, setShots] = useState<Partial<Record<CopySide, Shot>>>({});
  const [done, setDone] = useState(request.have);
  const [step, setStep] = useState<Step>('camera');
  const [running, setRunning] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  /** Opened from the sides together, so Done goes back there. */
  const [again, setAgain] = useState(false);
  const [library, setLibrary] = useState(request.chosen !== undefined);
  const [moved, setMoved] = useState(false);
  const [busy, setBusy] = useState(false);
  const quad = useSharedValue<Quad>([0, 0, 1, 0, 1, 1, 0, 1]);
  const gone = useRef(false);
  const working = useRef(false);
  const shot = shots[side];

  const close = () => useBookPhoto.getState().close();

  function showCorners(next: Shot, of: CopySide) {
    quad.value = next.quad;
    setShots(before => ({ ...before, [of]: next }));
    setMoved(false);
    setNote(null);
    setStep('corners');
  }

  /** Opens a photo from the library on its corners. */
  function showChosen(uri: string) {
    try {
      showCorners(chosenShot(uri, side, pages), side);
    } catch (e) {
      console.warn('[bookPhoto]', e);
      setNote("That photo didn't open. Try another.");
    }
  }
  const openChosen = useRef(showChosen);
  useEffect(() => {
    gone.current = false;
    if (request.chosen !== undefined) openChosen.current(request.chosen);
    const timer = setTimeout(() => setRunning(true), CAMERA_AFTER_MS);
    return () => {
      gone.current = true;
      clearTimeout(timer);
    };
  }, [request]);

  async function pickAnother() {
    if (working.current) return;
    working.current = true;
    try {
      const uri = await choosePhoto();
      if (!uri || gone.current) return;
      setLibrary(true);
      showChosen(uri);
    } catch (e) {
      console.warn('[bookPhoto]', e);
      if (!gone.current)
        setNote('To choose a photo, allow photos in Settings.');
    } finally {
      working.current = false;
    }
  }

  async function capture(output: CameraPhotoOutput, frame: Quad, view: Room) {
    if (step === 'taking') return;
    haptics.choose();
    setNote(null);
    setStep('taking');
    try {
      const taken = await output.capturePhoto({ flashMode: 'off' }, {});
      let bytes: ArrayBuffer;
      try {
        bytes = await taken.getFileDataAsync();
      } finally {
        taken.dispose();
      }
      if (gone.current) return;
      const photo = openPhoto(bytes);
      setLibrary(false);
      showCorners(
        shotOf(
          photo,
          inPhoto(frame, view.width, view.height, photo.width, photo.height),
        ),
        side,
      );
    } catch (e) {
      console.warn('[bookPhoto]', e);
      if (gone.current) return;
      setNote("That photo didn't work. Try again.");
      setStep('camera');
    }
  }

  function toCamera(of: CopySide) {
    setSide(of);
    setNote(null);
    setLibrary(false);
    setStep('camera');
  }
  /** The next side to take after this one, or all of them together. */
  function goOn(have: Partial<Record<CopySide, string>>) {
    const next = take.slice(take.indexOf(side) + 1)[0];
    if (!again && next) toCamera(next);
    else if (Object.keys(have).length > 0) {
      setAgain(true);
      setNote(null);
      setStep('together');
    } else close();
  }

  async function keep() {
    if (!shot || working.current) return;
    working.current = true;
    setBusy(true);
    try {
      const at = quad.value;
      const image = straighten(
        shot.photo,
        at,
        request.page ? PAGE_PHOTO : undefined,
      );
      await request.onPhoto(side, image);
      haptics.logged();
      if (gone.current) return;
      if (!copy) {
        close();
        return;
      }
      setShots(before => ({ ...before, [side]: { ...shot, quad: at } }));
      const have = { ...done, [side]: image };
      setDone(have);
      goOn(have);
    } catch (e) {
      console.warn('[bookPhoto]', e);
      if (!gone.current)
        setNote("That didn't straighten. Move the corners and try again.");
    } finally {
      working.current = false;
      if (!gone.current) setBusy(false);
    }
  }

  /** From the corners to the camera, or to the sides together; from anywhere else, out. */
  function back() {
    if (step === 'corners' && again) setStep('together');
    else if (step === 'corners' && !library) toCamera(side);
    else close();
  }
  const backNow = useRef(back);
  backNow.current = back;
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      backNow.current();
      return true;
    });
    return () => sub.remove();
  }, []);

  const last = again || !copy;
  return (
    <Animated.View
      entering={FadeIn.duration(duration.quick)}
      exiting={FadeOut.duration(duration.quick)}
      style={[
        styles.page,
        { paddingTop: insets.top, paddingBottom: insets.bottom + spacing.md },
      ]}
      accessibilityViewIsModal
      onAccessibilityEscape={back}
      testID="photograph-book"
    >
      <View style={styles.bar}>
        <View style={styles.barButton}>
          <BackButton onPress={back} />
        </View>
        <Text
          style={styles.title}
          accessibilityRole="header"
          numberOfLines={1}
          maxFontSizeMultiplier={1.4}
        >
          {step === 'corners'
            ? `${copy ? NAMES[side] : request.page ? 'Page' : 'Cover'} corners`
            : copy
            ? 'Photograph my copy'
            : 'Photograph the cover'}
        </Text>
        <View style={[styles.barButton, styles.barEnd]}>
          {step === 'corners' && moved && shot ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                haptics.choose();
                quad.value = shot.start;
                setMoved(false);
              }}
              style={styles.barAction}
            >
              <Text style={styles.action} maxFontSizeMultiplier={1.4}>
                Reset
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      {step === 'together' ? (
        <Together
          done={done}
          retakes={shots}
          onSide={of => {
            const before = shots[of];
            setSide(of);
            if (before) showCorners({ ...before }, of);
            else toCamera(of);
          }}
          onDone={close}
        />
      ) : step === 'corners' && shot ? (
        <View style={styles.body}>
          <CornerStage
            key={side}
            photo={shot.photo}
            quad={quad}
            onMoved={() => setMoved(true)}
          />
          <Text style={styles.hint} accessibilityLiveRegion="polite">
            {note ??
              (shot.found
                ? 'Check the corners. Drag any that are off.'
                : "Drag each corner onto the book's own.")}
          </Text>
          <View style={styles.pair}>
            <View style={styles.flex}>
              <Button
                title={library ? 'Choose another' : 'Retake'}
                variant="plain"
                onPress={() => {
                  if (library) pickAnother().catch(() => {});
                  else toCamera(side);
                }}
              />
            </View>
            <View style={styles.flex}>
              <Button
                title={last ? 'Done' : 'Next'}
                busy={busy}
                onPress={() => {
                  keep().catch(() => {});
                }}
              />
            </View>
          </View>
        </View>
      ) : request.chosen !== undefined && library ? (
        // A photo from the library that couldn't be opened: only another one helps.
        <View style={styles.sorry}>
          {note ? <Text style={styles.hint}>{note}</Text> : null}
          <Button
            title="Choose another"
            onPress={() => {
              pickAnother().catch(() => {});
            }}
          />
        </View>
      ) : (
        <Aim
          side={side}
          pages={pages}
          tabs={copy}
          done={done}
          note={note}
          running={running}
          taking={step === 'taking'}
          onSide={toCamera}
          onPhotos={() => {
            pickAnother().catch(() => {});
          }}
          onSkip={copy && side !== 'front' ? () => goOn(done) : null}
          onTake={capture}
        />
      )}
    </Animated.View>
  );
}

interface Room {
  width: number;
  height: number;
}

/** The camera with the frame for one side. */
function Aim({
  side,
  pages,
  tabs,
  done,
  note,
  running,
  taking,
  onSide,
  onPhotos,
  onSkip,
  onTake,
}: {
  side: CopySide;
  pages: number;
  tabs: boolean;
  done: Partial<Record<CopySide, string>>;
  note: string | null;
  running: boolean;
  /** A photo is being taken: the camera stays, as Android's drops it once the camera goes. */
  taking: boolean;
  onSide: (side: CopySide) => void;
  onPhotos: () => void;
  onSkip: (() => void) | null;
  onTake: (output: CameraPhotoOutput, frame: Quad, view: Room) => Promise<void>;
}) {
  const styles = useStyles();
  const [room, setRoom] = useState<Room>({ width: 0, height: 0 });
  const output = usePhotoOutput({
    containerFormat: 'jpeg',
    targetResolution: CommonResolutions.QHD_4_3,
  });
  const width = Math.min(room.width, room.height * PICTURE);
  const view = { width, height: width / PICTURE };
  // Before the first layout there is no frame to aim with; the shape stands in for it.
  const measured = width > 0;
  const frame = measured
    ? frameFor(side, pages, view.width, view.height)
    : frameFor(side, pages, PICTURE * 100, 100);
  const busy = !running || taking;
  return (
    <CameraAccess
      why="Stoddle uses the camera to photograph your book. Only the straightened picture is kept, on this phone."
      closeUp
      extra={
        <Button title="Choose a photo" variant="plain" onPress={onPhotos} />
      }
    >
      {device => (
        <View style={styles.body}>
          {tabs ? (
            <SegmentedControl
              value={side}
              onChange={onSide}
              options={COPY_SIDES.map(value => ({
                value,
                label:
                  done[value] && value !== side
                    ? `${NAMES[value]} ✓`
                    : NAMES[value],
              }))}
            />
          ) : null}
          <View
            style={styles.room}
            onLayout={event => {
              const { width: w, height: h } = event.nativeEvent.layout;
              setRoom({ width: w, height: h });
            }}
          >
            <View style={[styles.camera, measured ? view : styles.flex]}>
              <ScanCamera
                device={device}
                outputs={[output]}
                running={running}
                closeUp
              />
              {measured ? <Frame quad={frame} view={view} /> : null}
            </View>
          </View>
          <Text style={styles.hint} accessibilityLiveRegion="polite">
            {note ?? AIM[side]}
          </Text>
          <View style={styles.shutterRow}>
            <Side title="Photos" onPress={onPhotos} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Take the photo"
              accessibilityState={{ disabled: busy }}
              disabled={busy}
              onPress={() => {
                onTake(
                  output,
                  frame,
                  measured ? view : { width: PICTURE, height: 1 },
                ).catch(() => {});
              }}
              style={styles.shutter}
            >
              {({ pressed }) => (
                <View style={[styles.button, pressed && styles.pressed]} />
              )}
            </Pressable>
            {onSkip ? (
              <Side title="Skip" end onPress={onSkip} />
            ) : (
              <View style={styles.flex} />
            )}
          </View>
        </View>
      )}
    </CameraAccess>
  );
}

/** A word beside the shutter. */
function Side({
  title,
  end = false,
  onPress,
}: {
  title: string;
  end?: boolean;
  onPress: () => void;
}) {
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[styles.beside, end && styles.barEnd]}
    >
      <Text style={styles.action} maxFontSizeMultiplier={1.4}>
        {title}
      </Text>
    </Pressable>
  );
}

/** Where the book goes: a thin line, heavy corners, and the rest dimmed. */
function Frame({ quad, view }: { quad: Quad; view: Room }) {
  const colors = useColors();
  const [x, y] = [quad[0] * view.width, quad[1] * view.height];
  const [right, foot] = [quad[4] * view.width, quad[5] * view.height];
  const r = radius.spine;
  const arm = Math.min(26, (right - x) * 0.36);
  return (
    <Svg
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      width={view.width}
      height={view.height}
    >
      <Path
        fill={cornerPaints.dim}
        fillRule="evenodd"
        d={`M0 0H${view.width}V${view.height}H0ZM${x} ${y}H${right}V${foot}H${x}Z`}
      />
      <Rect
        x={x}
        y={y}
        width={right - x}
        height={foot - y}
        fill="none"
        stroke={colors.onCamera}
        strokeOpacity={0.55}
      />
      <Path
        fill="none"
        stroke={colors.onCamera}
        strokeWidth={4}
        strokeLinecap="round"
        d={
          `M${x} ${y + arm}V${y + r}q0 ${-r} ${r} ${-r}H${x + arm}` +
          `M${right - arm} ${y}H${right - r}q${r} 0 ${r} ${r}V${y + arm}` +
          `M${right} ${foot - arm}V${foot - r}q0 ${r} ${-r} ${r}H${
            right - arm
          }` +
          `M${x + arm} ${foot}H${x + r}q${-r} 0 ${-r} ${-r}V${foot - arm}`
        }
      />
    </Svg>
  );
}

/** The sides as they wrap round the book: back, spine, front. */
function Together({
  done,
  retakes,
  onSide,
  onDone,
}: {
  done: Partial<Record<CopySide, string>>;
  /** The sides whose photo is still here, so their corners can be moved. */
  retakes: Partial<Record<CopySide, unknown>>;
  onSide: (side: CopySide) => void;
  onDone: () => void;
}) {
  const styles = useStyles();
  const [width, setWidth] = useState(0);
  const sides = (['back', 'spine', 'front'] as const).flatMap(side => {
    const image = done[side];
    if (!image) return [];
    const size = sizeOf(image);
    return [{ side, image, shape: size ? size.width / size.height : 0.68 }];
  });
  const shapes = sides.reduce((sum, { shape }) => sum + shape, 0);
  const tall = Math.min(JACKET, width / Math.max(shapes, 0.1));
  return (
    <View style={styles.body}>
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.together}
        onLayout={event => setWidth(event.nativeEvent.layout.width)}
      >
        <View style={styles.jacket}>
          {sides.map(({ side, image, shape }) => (
            <Pressable
              key={side}
              accessibilityRole="button"
              accessibilityLabel={
                retakes[side]
                  ? `${NAMES[side]}, move its corners`
                  : `${NAMES[side]}, photograph it again`
              }
              onPress={() => onSide(side)}
            >
              <Image
                source={{ uri: image }}
                style={{ width: tall * shape, height: tall }}
                fadeDuration={0}
              />
            </Pressable>
          ))}
        </View>
        <Text style={styles.big} accessibilityRole="header">
          Your copy, straightened
        </Text>
        <Text style={styles.hint}>
          These wrap around your 3D book. Tap a side to put it right.
        </Text>
      </ScrollView>
      <Button title="Done" onPress={onDone} />
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  page: { ...StyleSheet.absoluteFill, backgroundColor: colors.paper },
  flex: { flex: 1 },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: sizes.minTap,
    paddingHorizontal: spacing.md,
    gap: spacing.sm,
  },
  barButton: {
    minWidth: 64,
    minHeight: sizes.minTap,
    justifyContent: 'center',
  },
  barEnd: { alignItems: 'flex-end' },
  barAction: { minHeight: sizes.minTap, justifyContent: 'center' },
  title: {
    ...type.headline,
    color: colors.ink,
    flex: 1,
    textAlign: 'center',
  },
  action: { ...type.body, color: colors.buckram },
  body: {
    flex: 1,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    gap: spacing.md,
  },
  room: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  camera: {
    alignSelf: 'center',
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.cameraBackdrop,
  },
  hint: { ...type.subhead, color: colors.faded, textAlign: 'center' },
  pair: { flexDirection: 'row', gap: spacing.sm },
  sorry: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing.lg,
    gap: spacing.md,
  },
  shutterRow: { flexDirection: 'row', alignItems: 'center' },
  beside: { flex: 1, minHeight: sizes.minTap, justifyContent: 'center' },
  /** A ring round the button, as on a camera. */
  shutter: {
    width: sizes.dial + 12,
    height: sizes.dial + 12,
    borderRadius: radius.capsule,
    borderWidth: 3,
    borderColor: colors.buckram,
    padding: 3,
  },
  button: {
    flex: 1,
    borderRadius: radius.capsule,
    backgroundColor: colors.buckram,
  },
  pressed: { backgroundColor: colors.buckramPressed },
  together: { paddingVertical: spacing.lg, gap: spacing.md },
  jacket: {
    ...coverShadow,
    flexDirection: 'row',
    alignSelf: 'center',
    backgroundColor: colors.leaf,
  },
  big: { ...type.title2, color: colors.ink, textAlign: 'center' },
}));
