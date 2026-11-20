import React, { useEffect } from 'react';
import {
  View,
  StyleSheet,
  StatusBar,
  useWindowDimensions,
} from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import CloudMascot from '../../components/illustrations/CloudMascot';
import WelcomeScreen from '../Welcome/WelcomeScreen';
import { COLORS, LAYOUT, ANIMATION } from '../../constants';

/**
 * SplashScreen — full splash animation sequence from GentleeSplash.js:
 *   0–600 ms     : hold — light-blue cover, cloud at scale 8 centered (eyes only)
 *   600–2000 ms  : cloud zooms out (scale 8 → 1), blue backdrop fades to reveal welcome screen
 *   2000–3100 ms : cloud rotates 360° while gliding up into the hero position
 *   2300–3100 ms : welcome text + checkboxes + button fade and slide into view
 *   3100 ms+     : gentle idle sway (loops forever)
 *
 * Props:
 *   onContinue: () => void — called when user taps Continue with both boxes checked
 */
function SplashScreen({ onContinue = () => {} }) {
  const { width, height } = useWindowDimensions();

  const scale = useSharedValue(LAYOUT.cloudStartScale);
  const spin = useSharedValue(0);   // 0 -> 1 = one full 360° turn
  const lift = useSharedValue(0);   // 0 -> 1 = glide up to hero position
  const sway = useSharedValue(0);   // −1 … +1 idle sway
  const overlay = useSharedValue(1); // solid blue cover over welcome screen
  const reveal = useSharedValue(0); // welcome content visibility

  useEffect(() => {
    // 2) zoom out (600–2000 ms)
    scale.value = withDelay(
      ANIMATION.zoomDelay,
      withTiming(1, {
        duration: ANIMATION.zoomDuration,
        easing: Easing.bezier(0.22, 1, 0.36, 1),
      }),
    );

    // blue cover fades -> welcome page appears from behind (1000–1900 ms)
    overlay.value = withDelay(
      ANIMATION.overlayFadeDelay,
      withTiming(0, {
        duration: ANIMATION.overlayFadeDuration,
        easing: Easing.inOut(Easing.quad),
      }),
    );

    // 3) rotate 360° + glide up (2000–3100 ms)
    spin.value = withDelay(
      ANIMATION.spinDelay,
      withTiming(1, {
        duration: ANIMATION.spinDuration,
        easing: Easing.inOut(Easing.cubic),
      }),
    );
    lift.value = withDelay(
      ANIMATION.liftDelay,
      withTiming(1, {
        duration: ANIMATION.liftDuration,
        easing: Easing.inOut(Easing.cubic),
      }),
    );

    // 4) welcome content fade and slide up (2300–3100 ms)
    reveal.value = withDelay(
      ANIMATION.revealDelay,
      withTiming(1, {
        duration: ANIMATION.revealDuration,
        easing: Easing.out(Easing.cubic),
      }),
    );

    // 5) gentle idle sway after everything lands (3100 ms+)
    sway.value = withDelay(
      ANIMATION.swayDelay,
      withRepeat(
        withSequence(
          withTiming(1, {
            duration: ANIMATION.swayPeriod,
            easing: Easing.inOut(Easing.sin),
          }),
          withTiming(-1, {
            duration: ANIMATION.swayPeriod,
            easing: Easing.inOut(Easing.sin),
          }),
        ),
        -1,
        true,
      ),
    );
  }, [scale, overlay, spin, lift, reveal, sway]);

  // Adjusted hero offset: moved slightly down (-0.135 instead of -0.17) as in reference image 2
  const heroOffset = -height * 0.135;

  const cloudStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: interpolate(lift.value, [0, 1], [0, heroOffset]) },
      { scale: scale.value },
      {
        rotate: `${spin.value * 360 + sway.value * ANIMATION.swayAmplitudeDeg}deg`,
      },
    ],
  }));

  const overlayStyle = useAnimatedStyle(() => ({
    opacity: overlay.value,
  }));

  const welcomeStyle = useAnimatedStyle(() => ({
    opacity: reveal.value,
    transform: [{ translateY: interpolate(reveal.value, [0, 1], [24, 0]) }],
  }));

  return (
    <View style={styles.root}>
      <StatusBar
        barStyle="dark-content"
        translucent
        backgroundColor="transparent"
      />

      {/* welcome page: light blue -> white gradient (the "backside") */}
      <Svg
        style={StyleSheet.absoluteFill}
        width={width}
        height={height}
        pointerEvents="none"
      >
        <Defs>
          <LinearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={COLORS.bgTop} />
            <Stop offset="0.55" stopColor={COLORS.bgMid} />
            <Stop offset="1" stopColor={COLORS.bgBottom} />
          </LinearGradient>
        </Defs>
        <Rect width={width} height={height} fill="url(#bg)" />
      </Svg>

      {/* welcome content with checkboxes and continue button */}
      <WelcomeScreen style={welcomeStyle} onContinue={onContinue} />

      {/* 1) solid light-blue cover: makes the first frame "only eyes on blue" */}
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: COLORS.cloud },
          overlayStyle,
        ]}
      />

      {/* the cloud mascot */}
      <View pointerEvents="none" style={styles.cloudWrap}>
        <Animated.View style={cloudStyle}>
          <CloudMascot size={LAYOUT.cloudSize} />
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.bgBottom,
  },
  cloudWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default SplashScreen;
