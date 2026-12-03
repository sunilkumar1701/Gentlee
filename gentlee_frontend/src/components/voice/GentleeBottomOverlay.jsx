// GentleeBottomOverlay.jsx — Assistant voice overlay (UI + animation)
// Preserves the Gentlee orb mascot (breathing, ripples, blinking eyes),
// attachment menu (+), microphone toggle, and close controls.
// Rendered as an overlay at the bottom of the screen.

import useOverlayDictation from '../../hooks/useOverlayDictation';
import DictationComposer from '../chat/DictationComposer';
import SttInstallModal from '../chat/SttInstallModal';
import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  BackHandler,
  useWindowDimensions,
  Platform,
  NativeModules,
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
import Svg, { Circle, Defs, Path, RadialGradient, LinearGradient, Rect, Stop } from 'react-native-svg';
import { OVERLAY_COLORS as C, OVERLAY_LAYOUT as L } from '../../constants/overlay';

const CW = L.menuCardWidth;
const CH = L.menuCardHeight;
const ORB = L.orbSize;

const ICONS = {
  plus: ['M12 5v14M5 12h14'],
  x: ['M18 6 6 18M6 6l12 12'],
  camera: [
    'M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z',
    'M12 10a3 3 0 1 0 0 6a3 3 0 1 0 0-6',
  ],
  photos: [
    'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z',
    'M9 7a2 2 0 1 0 0 4a2 2 0 1 0 0-4',
    'm21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21',
  ],
  text: [
    'M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z',
    'M6 8h.01M10 8h.01M14 8h.01M18 8h.01M8 12h.01M12 12h.01M16 12h.01M7 16h10',
  ],
  files: [
    'm21.4 11-9.2 9.2a6 6 0 0 1-8.5-8.5l8.6-8.6A4 4 0 1 1 18 8.8l-8.6 8.6a2 2 0 0 1-2.8-2.8l8.5-8.5',
  ],
  mic: [
    'M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z',
    'M19 10v2a7 7 0 0 1-14 0v-2M12 19v3',
  ],
  micoff: [
    'M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z',
    'M19 10v2a7 7 0 0 1-14 0v-2M12 19v3',
    'M3 3l18 18',
  ],
};

const Icon = ({ name, size = 22, color = '#fff' }) => (
  <Svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={1.8}
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {ICONS[name].map((d, i) => (
      <Path key={i} d={d} />
    ))}
  </Svg>
);

/* ---------- Gentlee orb: breathing + ripples + blinking eyes ---------- */
function Orb({ muted }) {
  const breathe = useSharedValue(0);
  const r1 = useSharedValue(0);
  const r2 = useSharedValue(0);
  const blink = useSharedValue(1);
  const calm = useSharedValue(0);

  useEffect(() => {
    breathe.value = withRepeat(
      withTiming(1, { duration: 1800, easing: Easing.inOut(Easing.sin) }),
      -1,
      true
    );
    const ripple = withRepeat(
      withTiming(1, { duration: 2400, easing: Easing.out(Easing.quad) }),
      -1,
      false
    );
    r1.value = ripple;
    r2.value = withDelay(
      1200,
      withRepeat(
        withTiming(1, { duration: 2400, easing: Easing.out(Easing.quad) }),
        -1,
        false
      )
    );
    blink.value = withRepeat(
      withSequence(
        withDelay(2600, withTiming(0.1, { duration: 90 })),
        withTiming(1, { duration: 120 })
      ),
      -1
    );
  }, [breathe, r1, r2, blink]);

  useEffect(() => {
    calm.value = withTiming(muted ? 1 : 0, { duration: 450 });
  }, [muted, calm]);

  const core = useAnimatedStyle(() => ({
    opacity: 1 - 0.35 * calm.value,
    transform: [{ scale: 1 + 0.015 * breathe.value * (1 - 0.7 * calm.value) }],
  }));
  const ring1 = useAnimatedStyle(() => ({
    opacity: 0.35 * (1 - r1.value) * (1 - calm.value),
    transform: [{ scale: 1 + 0.45 * r1.value }],
  }));
  const ring2 = useAnimatedStyle(() => ({
    opacity: 0.35 * (1 - r2.value) * (1 - calm.value),
    transform: [{ scale: 1 + 0.45 * r2.value }],
  }));
  const eye = useAnimatedStyle(() => ({
    transform: [{ scaleY: Math.min(blink.value, 1 - 0.88 * calm.value) }],
  }));

  return (
    <View style={styles.orbBox}>
      <Animated.View style={[styles.ring, ring1]} />
      <Animated.View style={[styles.ring, ring2]} />
      <Animated.View style={core}>
        <Svg width={ORB} height={ORB}>
          <Defs>
            <RadialGradient id="o" cx="35%" cy="30%" r="75%">
              <Stop offset="0" stopColor="#FFFFFF" />
              <Stop offset="0.45" stopColor={C.blue} />
              <Stop offset="1" stopColor={C.deep} />
            </RadialGradient>
          </Defs>
          <Circle cx={ORB / 2} cy={ORB / 2} r={ORB / 2} fill="url(#o)" />
        </Svg>
        <View style={styles.eyes} pointerEvents="none">
          <Animated.View style={[styles.eye, eye]} />
          <Animated.View style={[styles.eye, eye]} />
        </View>
      </Animated.View>
    </View>
  );
}

/* ---------- one menu row, staggered (bottom item first) ---------- */
function Item({ i, open, icon, label, active, onPress }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = open
      ? withDelay(
          (4 - i) * 15,
          withTiming(1, { duration: 130, easing: Easing.out(Easing.cubic) })
        )
      : withTiming(0, { duration: 80 });
  }, [open, i, t]);

  const st = useAnimatedStyle(() => ({
    opacity: t.value,
    transform: [{ translateY: interpolate(t.value, [0, 1], [6, 0]) }],
  }));

  return (
    <Animated.View style={st}>
      <Pressable
        onPress={onPress}
        style={[styles.item, active && styles.itemActive]}
        accessibilityRole="button"
        accessibilityLabel={label}
      >
        <Icon name={icon} color={C.ink} />
        <Text style={styles.label}>{label}</Text>
      </Pressable>
    </Animated.View>
  );
}

/* ---------------------------------------------------------------- Overlay */
export default function GentleeBottomOverlay({
  visible = true,
  floating = false,
  onClose,
  onPick,
  onMuteChange,
  onTranscript,
}) {
  const { width } = useWindowDimensions();
  const cardWidth = Math.min(CW, width * 0.72);

  const transcriptRef = React.useRef(onTranscript);
  transcriptRef.current = onTranscript;
  const submit = useCallback(text => transcriptRef.current?.(text), []);
  const speech = useOverlayDictation(visible, submit);
  const [menu, setMenu] = useState(false);
  const [muted, setMuted] = useState(false);
  const bar = useSharedValue(0);
  const orb = useSharedValue(0);
  const side = useSharedValue(0);
  const mp = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      bar.value = withTiming(1, { duration: 160, easing: Easing.out(Easing.cubic) });
      orb.value = withDelay(40, withTiming(1, { duration: 160, easing: Easing.out(Easing.cubic) }));
      side.value = withDelay(80, withTiming(1, { duration: 150, easing: Easing.out(Easing.cubic) }));
    } else {
      setMenu(false);
      side.value = withTiming(0, { duration: 110 });
      orb.value = withTiming(0, { duration: 110 });
      bar.value = withTiming(0, { duration: 140 });
    }
  }, [visible, bar, orb, side]);

  useEffect(() => {
    mp.value = withTiming(menu ? 1 : 0, { duration: 150, easing: Easing.out(Easing.cubic) });
  }, [menu, mp]);

  const barSt = useAnimatedStyle(() => ({
    opacity: bar.value,
    transform: [{ translateY: interpolate(bar.value, [0, 1], [16, 0]) }],
  }));
  const orbSt = useAnimatedStyle(() => ({
    transform: [{ scale: orb.value }],
  }));
  const sideSt = useAnimatedStyle(() => ({
    opacity: side.value,
    transform: [{ scale: side.value }],
  }));
  const plusSt = useAnimatedStyle(() => ({
    transform: [{ rotate: `${mp.value * 45}deg` }],
  }));
  const card = useAnimatedStyle(() => {
    const s = interpolate(mp.value, [0, 1], [0.3, 1]);
    return {
      opacity: Math.min(1, mp.value * 2),
      transform: [
        { translateX: -(cardWidth / 2) * (1 - s) },
        { translateY: (CH / 2) * (1 - s) },
        { scale: s },
      ],
    };
  });

  const handleClose = useCallback(() => {
    setMenu(false);
    side.value = withTiming(0, { duration: 110 });
    orb.value = withTiming(0, { duration: 110 });
    bar.value = withTiming(0, { duration: 140 });
    setTimeout(() => {
      if (onClose) onClose();
    }, 150);
  }, [bar, onClose, orb, side]);

  // Android hardware back button handler
  useEffect(() => {
    if (!visible) return;
    const backSub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (menu) {
        setMenu(false);
        return true;
      }
      handleClose();
      return true;
    });
    return () => backSub.remove();
  }, [visible, menu, handleClose]);

  // Adjust native overlay height when attachment menu opens or closes
  useEffect(() => {
    if (floating && Platform.OS === 'android' && NativeModules.GentleeVoiceAssistant?.setOverlayHeight) {
      NativeModules.GentleeVoiceAssistant.setOverlayHeight(menu ? 420 : 140);
    }
  }, [floating, menu]);

  const toggleMute = () => {
    const v = !muted;
    setMuted(v);
    if (v) speech.cancel(); else speech.start();
    if (onMuteChange) onMuteChange(v);
  };

  const pick = (id) => {
    setMenu(false);
    if (onPick) onPick(id);
  };

  return (
    <View
      pointerEvents={visible ? 'box-none' : 'none'}
      style={styles.host}
    >
      {/* Outside touch dismisses overlay */}
      {visible && (
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => (menu ? setMenu(false) : handleClose())}
          accessibilityRole="button"
          accessibilityLabel="Dismiss assistant"
        />
      )}

      {/* Bottom Bar: Black bottom sheet with top blend (Issue 4) */}
      <Animated.View style={[styles.bar, barSt]} pointerEvents="box-none">
        {/* Top gradient blend matching ChatGPT reference (Issue 4) */}
        <View style={styles.topGradientWrap} pointerEvents="none">
          <Svg width="100%" height={48} style={StyleSheet.absoluteFill}>
            <Defs>
              <LinearGradient id="blackFade" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor="#000000" stopOpacity="0" />
                <Stop offset="0.5" stopColor="#000000" stopOpacity="0.65" />
                <Stop offset="1" stopColor="#000000" stopOpacity="1" />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height={48} fill="url(#blackFade)" />
          </Svg>
        </View>

        {/* Removed horizontal line (Issue 4) */}

        <View style={styles.barControls}>
          <Animated.View style={sideSt}>
            <Pressable
              style={styles.round}
              onPress={() => setMenu((v) => !v)}
              accessibilityRole="button"
              accessibilityLabel={menu ? 'Close menu' : 'Open attachments menu'}
            >
              <Animated.View style={plusSt}>
                <Icon name="plus" size={28} />
              </Animated.View>
            </Pressable>
          </Animated.View>

          <Animated.View style={orbSt}>
            {speech.phase === 'idle' ? <Pressable accessibilityLabel="Start offline voice input" accessibilityRole="button" disabled={muted} onPress={speech.start}><Orb muted={muted} /></Pressable> : <DictationComposer speech={speech} />}
            {speech.notice ? <Text style={{color:'white'}}>{speech.notice}</Text> : null}
          </Animated.View>

          <Animated.View style={sideSt}>
            <Pressable
              style={styles.round}
              onPress={handleClose}
              accessibilityRole="button"
              accessibilityLabel="Close assistant overlay"
            >
              <Icon name="x" size={26} />
            </Pressable>
          </Animated.View>
        </View>
      </Animated.View>

      {/* Attachment Menu Card rendered on top of the bar (Issue 1) */}
      <Animated.View
        pointerEvents={menu ? 'auto' : 'none'}
        style={[styles.card, { width: cardWidth }, card]}
      >
        <Item
          i={0}
          open={menu}
          icon="camera"
          label="Camera"
          onPress={() => pick('camera')}
        />
        <Item
          i={1}
          open={menu}
          icon="photos"
          label="Photos"
          onPress={() => pick('photos')}
        />
        <Item
          i={2}
          open={menu}
          icon="text"
          label="Text"
          onPress={() => pick('text')}
        />
        <Item
          i={3}
          open={menu}
          icon="files"
          label="Files"
          onPress={() => pick('files')}
        />
        <Item
          i={4}
          open={menu}
          icon={muted ? 'micoff' : 'mic'}
          label="Microphone"
          active={muted}
          onPress={toggleMute}
        />
      </Animated.View>
      <SttInstallModal speech={speech} />
    </View>
  );
}

const styles = StyleSheet.create({
  host: {
    width: '100%',
    height: '100%',
    justifyContent: 'flex-end',
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 1000,
    elevation: 20,
  },
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    backgroundColor: '#000000',
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    paddingHorizontal: '8%',
    paddingTop: 18,
    paddingBottom: Platform.OS === 'android' ? 24 : 34,
    elevation: 20,
    zIndex: 20,
  },
  topGradientWrap: {
    position: 'absolute',
    top: -46,
    left: 0,
    right: 0,
    height: 48,
  },
  barControls: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  round: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  orbBox: {
    width: ORB,
    height: ORB,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    position: 'absolute',
    width: ORB,
    height: ORB,
    borderRadius: ORB / 2,
    borderWidth: 2,
    borderColor: C.blue,
  },
  eyes: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 26,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 11,
  },
  eye: {
    width: 6,
    height: 8,
    borderRadius: 3,
    backgroundColor: C.ink,
  },
  card: {
    position: 'absolute',
    left: 16,
    bottom: Platform.OS === 'android' ? 104 : 114,
    height: CH,
    padding: 8,
    borderRadius: 28,
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
    zIndex: 9999,
    elevation: 35,
  },
  item: {
    height: 52,
    borderRadius: 18,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    gap: 16,
  },
  itemActive: {
    backgroundColor: '#E6F1FF',
  },
  label: {
    fontSize: 16,
    fontWeight: '600',
    color: C.ink,
  },
});

