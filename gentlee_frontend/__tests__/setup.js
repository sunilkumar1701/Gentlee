jest.mock('react-native-reanimated', () => {
  const native = require('react-native');
  const identity = value => value;
  const easing = {linear: identity, ease: identity, in: identity, out: identity, inOut: identity, bezier: () => identity};
  const fade = {duration: () => fade};
  return {
    __esModule: true,
    default: {
      View: native.View,
      Text: native.Text,
      Image: native.Image,
      ScrollView: native.ScrollView,
      createAnimatedComponent: identity,
    },
    Easing: easing,
    FadeIn: fade,
    cancelAnimation: () => {},
    interpolate: (_value, _input, output) => output[0],
    useAnimatedStyle: style => style(),
    useSharedValue: value => require('react').useRef({value}).current,
    withDelay: (_delay, value) => value,
    withRepeat: value => value,
    withSequence: (...values) => values[values.length - 1],
    withTiming: value => value,
  };
});
jest.mock('@react-native-async-storage/async-storage', () => {
  const values = new Map();
  return {
    getItem: key => Promise.resolve(values.get(key) ?? null),
    setItem: (key, value) => { values.set(key, value); return Promise.resolve(); },
    removeItem: key => { values.delete(key); return Promise.resolve(); },
    clear: () => { values.clear(); return Promise.resolve(); },
  };
});
jest.mock('react-native-safe-area-context', () =>
  require('react-native-safe-area-context/jest/mock').default,
);
