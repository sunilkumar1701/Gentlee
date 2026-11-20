/**
 * GentleeVoiceOverlay.jsx
 *
 * Gentlee selector voice overlay:
 * - Central visual area displays the exact text "Gentlee" (listening text and waveform removed)
 * - Agent mode preserves the 3 animated action dots
 * - Bottom toggle track allows selecting Assistant or Agent
 * - Anchored at the bottom of the screen like Google Assistant
 * - Smooth entrance and exit animations
 */

import React, { useEffect, useState, useRef, useCallback } from 'react';
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  BackHandler,
  Platform,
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
import { OVERLAY_COLORS as C } from '../../constants/overlay';

const loop = (to, from, ms, delay = 0) =>
  withDelay(
    delay,
    withRepeat(
      withSequence(
        withTiming(to, { duration: ms, easing: Easing.inOut(Easing.sin) }),
        withTiming(from, { duration: ms, easing: Easing.inOut(Easing.sin) })
      ),
      -1
    )
  );

/** Single animated agent-mode dot */
function Dot({ delay }) {
  const s = useSharedValue(0.5);
  useEffect(() => {
    s.value = loop(1.15, 0.5, 380, delay);
  }, [delay, s]);
  const st = useAnimatedStyle(() => ({
    transform: [{ scale: s.value }],
    opacity: 0.4 + 0.6 * (s.value - 0.5),
  }));
  return <Animated.View style={[styles.dot, st]} />;
}

export default function GentleeVoiceOverlay({
  visible = true,
  onClose,
  onModeChange,
  onSelectAssistant,
  onSelectAgent,
}) {
  const { width } = useWindowDimensions();
  const cardWidth = Math.min(width * 0.94, 420);
  const innerTrackWidth = cardWidth - 32;

  const [mode, setMode] = useState(0); // 0 = Assistant, 1 = Agent
  const isTransitioningRef = useRef(false);

  const pop = useSharedValue(0);     // circle rises from bottom
  const expand = useSharedValue(0);  // circle -> pill card
  const content = useSharedValue(0); // inner content fade
  const m = useSharedValue(0);       // mode switch spring
  const glow = useSharedValue(0);    // breathing ring glow

  // Entrance / Exit animation lifecycle (minimal movement for instant usability)
  useEffect(() => {
    if (visible) {
      setMode(0);
      m.value = 0;
      isTransitioningRef.current = false;
      pop.value = withTiming(1, { duration: 160, easing: Easing.out(Easing.cubic) });
      expand.value = withTiming(1, { duration: 160, easing: Easing.out(Easing.cubic) });
      content.value = withTiming(1, { duration: 160 });
      glow.value = loop(1, 0.4, 2800);
    } else {
      content.value = withTiming(0, { duration: 120 });
      expand.value = withTiming(0, { duration: 140, easing: Easing.inOut(Easing.cubic) });
      pop.value = withTiming(0, { duration: 140 });
      glow.value = withTiming(0, { duration: 120 });
    }
  }, [visible, content, expand, glow, m, pop]);

  // Snappy mode thumb
  useEffect(() => {
    m.value = withTiming(mode, { duration: 140, easing: Easing.out(Easing.cubic) });
  }, [mode, m]);

  // Animated styles (minimal translateY)
  const pillStyle = useAnimatedStyle(() => ({
    width: interpolate(expand.value, [0, 1], [56, cardWidth]),
    height: interpolate(expand.value, [0, 1], [56, 150]),
    borderRadius: interpolate(expand.value, [0, 1], [28, 32]),
    opacity: pop.value,
    transform: [
      { translateY: interpolate(pop.value, [0, 1], [16, 0]) },
      { scale: interpolate(pop.value, [0, 1], [0.92, 1]) },
    ],
  }));

  const ringStyle = useAnimatedStyle(() => ({
    opacity: glow.value,
    shadowOpacity: 0.55 * glow.value,
  }));

  const bodyStyle = useAnimatedStyle(() => ({
    opacity: content.value,
    transform: [{ translateY: interpolate(content.value, [0, 1], [8, 0]) }],
  }));

  const eyesStyle = useAnimatedStyle(() => ({
    opacity: interpolate(expand.value, [0, 0.4], [1, 0], 'clamp'),
  }));

  // Title crossfades out when switched to Agent mode
  const titleStyle = useAnimatedStyle(() => ({
    opacity: 1 - m.value,
    transform: [{ scale: 1 - 0.15 * m.value }],
  }));

  // Dots crossfade in when switched to Agent mode
  const dotsStyle = useAnimatedStyle(() => ({
    opacity: m.value,
    transform: [{ scale: 0.8 + 0.2 * m.value }],
  }));

  const thumbStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: m.value * (innerTrackWidth / 2) }],
  }));

  const handleClose = useCallback(() => {
    content.value = withTiming(0, { duration: 120 });
    expand.value = withTiming(0, { duration: 200, easing: Easing.inOut(Easing.cubic) });
    pop.value = withDelay(160, withTiming(0, { duration: 180 }));
    glow.value = withTiming(0, { duration: 160 });
    setTimeout(() => {
      if (onClose) onClose();
    }, 240);
  }, [content, expand, glow, onClose, pop]);

  // Handle hardware back button on Android
  useEffect(() => {
    if (!visible) return;
    const backSub = BackHandler.addEventListener('hardwareBackPress', () => {
      handleClose();
      return true;
    });
    return () => backSub.remove();
  }, [visible, handleClose]);

  // Handle mode toggle (Assistant or Agent)
  const pick = useCallback(
    (index) => {
      if (isTransitioningRef.current) return;
      isTransitioningRef.current = true;
      setMode(index);
      if (onModeChange) onModeChange(index);

      // Brief spring animation before delegating to the selected overlay
      setTimeout(() => {
        if (index === 0 && onSelectAssistant) {
          onSelectAssistant();
        } else if (index === 1 && onSelectAgent) {
          onSelectAgent();
        }
      }, 140);
    },
    [onModeChange, onSelectAssistant, onSelectAgent]
  );

  return (
    <View
      pointerEvents={visible ? 'box-none' : 'none'}
      style={styles.host}
    >
      {/* Tap outside pill to dismiss */}
      {visible && (
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={handleClose}
          accessibilityRole="button"
          accessibilityLabel="Dismiss voice overlay"
        />
      )}

      {/* Main Pill Overlay */}
      <Animated.View style={[styles.pill, pillStyle]}>
        {/* Soft breathing halo ring */}
        <Animated.View style={[styles.ring, ringStyle]} pointerEvents="none" />

        {/* Mascot eyes visible during initial circle expansion */}
        <Animated.View style={[styles.eyes, eyesStyle]} pointerEvents="none">
          <View style={styles.eye} />
          <View style={styles.eye} />
        </Animated.View>

        {/* Inner Card Content */}
        <Animated.View style={[styles.body, bodyStyle]}>
          {/* Central Visual Area: "Gentlee" text (Listening text removed) */}
          <View style={styles.stage}>
            <Animated.View style={[styles.center, titleStyle]}>
              <Text
                style={[
                  styles.brandTitle,
                  width < 360 && styles.brandTitleSmall,
                ]}
                numberOfLines={1}
              >
                Gentlee
              </Text>
            </Animated.View>

            {/* Agent Mode pulsating action dots */}
            <Animated.View style={[styles.center, dotsStyle]}>
              {[0, 130, 260].map((d) => (
                <Dot key={d} delay={d} />
              ))}
            </Animated.View>
          </View>

          {/* Assistant | Agent Toggle Track */}
          <View style={[styles.track, { width: innerTrackWidth }]}>
            <Animated.View
              style={[
                styles.thumb,
                { width: innerTrackWidth / 2 },
                thumbStyle,
              ]}
            />
            {['Assistant', 'Agent'].map((label, i) => (
              <Pressable
                key={label}
                style={styles.seg}
                onPress={() => pick(i)}
                accessibilityRole="button"
                accessibilityLabel={`Select ${label}`}
              >
                <Text
                  style={[
                    styles.segText,
                    mode === i && styles.segTextActive,
                  ]}
                >
                  {label}
                </Text>
              </Pressable>
            ))}
          </View>
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  host: {
    width: '100%',
    height: '100%',
    justifyContent: 'flex-end',
    alignItems: 'center',
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingBottom: Platform.OS === 'android' ? 20 : 30,
    zIndex: 1000,
    elevation: 20,
  },
  pill: {
    backgroundColor: C.glass,
    overflow: 'visible',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  ring: {
    ...StyleSheet.absoluteFillObject,
    margin: -3,
    borderRadius: 36,
    borderWidth: 2.5,
    borderColor: C.glow,
    shadowColor: C.glow,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 0 },
  },
  eyes: {
    position: 'absolute',
    flexDirection: 'row',
    gap: 10,
    backgroundColor: C.blue,
    borderRadius: 28,
    width: 56,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eye: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: C.ink,
  },
  body: {
    ...StyleSheet.absoluteFillObject,
    paddingTop: 16,
    paddingBottom: 14,
    paddingHorizontal: 16,
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  stage: {
    height: 50,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 7,
  },
  brandTitle: {
    fontSize: 25,
    fontWeight: '700',
    color: C.ink,
    letterSpacing: -0.4,
    textAlign: 'center',
  },
  brandTitleSmall: {
    fontSize: 22,
  },
  dot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: C.deep,
  },
  track: {
    height: 44,
    borderRadius: 22,
    backgroundColor: '#E3EEFA',
    flexDirection: 'row',
    padding: 0,
    overflow: 'hidden',
  },
  thumb: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    borderRadius: 22,
    backgroundColor: C.ink,
  },
  seg: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  segText: {
    fontSize: 14.5,
    fontWeight: '600',
    color: C.ink,
  },
  segTextActive: {
    color: '#FFFFFF',
  },
});
