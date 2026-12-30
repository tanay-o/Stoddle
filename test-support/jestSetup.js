// SPDX-License-Identifier: AGPL-3.0-or-later
/* eslint-env jest */
// Native modules that every rendered screen can touch.
jest.mock('react-native-reanimated', () =>
  require('react-native-reanimated/mock'),
);
jest.mock('react-native-keyboard-controller', () =>
  require('react-native-keyboard-controller/jest'),
);
jest.mock('@react-native-community/datetimepicker', () => {
  const React = require('react');
  const Picker = props => React.createElement('DateTimePicker', props);
  Picker.DateTimePickerAndroid = { open: jest.fn(), dismiss: jest.fn() };
  return {
    __esModule: true,
    default: Picker,
    DateTimePickerAndroid: Picker.DateTimePickerAndroid,
  };
});
// Skia draws natively. Its canvas becomes a plain view, and a shader one whose props a test can read.
jest.mock('@shopify/react-native-skia', () => {
  const React = require('react');
  const { View } = require('react-native');
  const pass = name => {
    const Part = props => React.createElement(View, props);
    Part.displayName = name;
    return Part;
  };
  return {
    Canvas: pass('Canvas'),
    Fill: pass('Fill'),
    Image: pass('Image'),
    ImageShader: pass('ImageShader'),
    Shader: props =>
      React.createElement(View, { testID: 'skia-shader', ...props }),
    Picture: pass('Picture'),
    Path: props => React.createElement(View, { testID: 'skia-path', ...props }),
    // Never drawn: there is no canvas to draw on.
    createPicture: () => null,
    AlphaType: {},
    BlendMode: {},
    ClipOp: {},
    ColorType: {},
    ImageFormat: {},
    PaintStyle: {},
    StrokeCap: {},
    StrokeJoin: {},
    FilterMode: {},
    MipmapMode: {},
    TileMode: {},
    VertexMode: {},
    Skia: {
      // A path is the list of what was drawn, for a test to read.
      PathBuilder: {
        Make: () => {
          const steps = [];
          const add =
            name =>
            (...at) =>
              steps.push([name, ...at]);
          return {
            moveTo: add('move'),
            lineTo: add('line'),
            cubicTo: add('cubic'),
            addCircle: add('circle'),
            close: add('close'),
            build: () => steps,
          };
        },
      },
      RuntimeEffect: { Make: source => ({ source }) },
      Color: colour => colour,
      Data: { fromBase64: text => text },
      Image: { MakeImageFromEncoded: data => ({ data }) },
      Paint: () => ({
        setAlphaf: () => {},
        setAntiAlias: () => {},
        setColor: () => {},
        setShader: () => {},
        setStrokeCap: () => {},
        setStrokeJoin: () => {},
        setStrokeWidth: () => {},
        setStyle: () => {},
      }),
    },
  };
});
require('react-native-gesture-handler/jestSetup');
// As on iOS, a Modal reports `onDismiss` once it has closed (ActionSheet waits for it).
jest.mock('react-native/Libraries/Modal/Modal', () => {
  const React = require('react');
  const Base = jest.requireActual(
    '@react-native/jest-preset/jest/mocks/Modal',
  ).default;
  class Modal extends React.Component {
    componentDidUpdate(prev) {
      if (prev.visible !== false && this.props.visible === false)
        this.props.onDismiss?.();
    }
    render() {
      return React.createElement(Base, this.props);
    }
  }
  return { __esModule: true, default: Modal };
});
jest.mock('react-native-haptic-feedback', () => ({
  __esModule: true,
  default: { trigger: jest.fn(), triggerPattern: jest.fn() },
  trigger: jest.fn(),
  triggerPattern: jest.fn(),
}));
// Gesture Handler binds to Reanimated's UI runtime, which the JS build of worklets that Jest uses doesn't have.
jest.mock('react-native-worklets', () => ({
  ...jest.requireActual('react-native-worklets'),
  getUIRuntimeHolder: undefined,
}));
jest.mock('@react-native-community/netinfo', () =>
  require('@react-native-community/netinfo/jest/netinfo-mock.js'),
);

// The file picker is native; the import tests stub `data/pickCsv` itself.
jest.mock('@react-native-documents/picker', () => ({
  pick: jest.fn(),
  keepLocalCopy: jest.fn(),
  types: { csv: 'text/csv', plainText: 'text/plain' },
  errorCodes: { OPERATION_CANCELED: 'OPERATION_CANCELED' },
  isErrorWithCode: () => false,
}));
// Device details are native; a test file's own mock still takes over.
jest.mock('react-native-device-info', () =>
  require('react-native-device-info/jest/react-native-device-info-mock'),
);
// The photo picker and its crop are native; the Picture tests stub `features/me/photoPicker`.
jest.mock('react-native-nitro-image', () => ({
  Images: { loadFromEncodedImageDataAsync: jest.fn() },
}));

jest.mock('react-native-image-crop-picker', () => ({
  __esModule: true,
  default: {
    openPicker: jest.fn(),
    openCamera: jest.fn(),
    clean: jest.fn(async () => {}),
  },
}));
// Local notifications are native. Stores are tested with `FakeNotifier`; the real one's own test
// looks at these calls.
jest.mock('react-native-notify-kit', () => {
  const api = {
    getNotificationSettings: jest.fn(async () => ({ authorizationStatus: -1 })),
    requestPermission: jest.fn(async () => ({ authorizationStatus: 1 })),
    createChannel: jest.fn(async channel => channel.id),
    displayNotification: jest.fn(async n => n.id),
    createTriggerNotification: jest.fn(async n => n.id),
    getTriggerNotificationIds: jest.fn(async () => []),
    cancelTriggerNotifications: jest.fn(async () => {}),
    getDisplayedNotifications: jest.fn(async () => []),
    cancelDisplayedNotifications: jest.fn(async () => {}),
    cancelAllNotifications: jest.fn(async () => {}),
    setBadgeCount: jest.fn(async () => {}),
    getInitialNotification: jest.fn(async () => null),
    onForegroundEvent: jest.fn(() => () => {}),
    onBackgroundEvent: jest.fn(),
    registerForegroundService: jest.fn(),
    stopForegroundService: jest.fn(async () => {}),
    cancelNotification: jest.fn(async () => {}),
  };
  return {
    __esModule: true,
    default: api,
    AuthorizationStatus: {
      NOT_DETERMINED: -1,
      DENIED: 0,
      AUTHORIZED: 1,
      PROVISIONAL: 2,
    },
    AndroidImportance: { LOW: 2, DEFAULT: 3, HIGH: 4 },
    AndroidForegroundServiceType: { FOREGROUND_SERVICE_TYPE_DATA_SYNC: 1 },
    EventType: { PRESS: 1 },
    TriggerType: { TIMESTAMP: 0 },
    AlarmType: { SET_AND_ALLOW_WHILE_IDLE: 1 },
  };
});
// Permissions are native. The library's own mock answers "granted"; tests that need other answers
// mock it themselves.
jest.mock('react-native-permissions', () =>
  require('react-native-permissions/mock'),
);
