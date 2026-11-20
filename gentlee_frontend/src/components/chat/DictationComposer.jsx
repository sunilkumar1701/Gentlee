import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import COLORS from '../../constants/colors';
import Icon from '../common/Icon';

const barWeights = [0.32, 0.48, 0.68, 0.84, 1, 0.78, 0.60, 0.44, 0.30];
const statusLabels = {
  requesting: 'Allow microphone access to start dictation.',
  starting: 'Starting microphone…',
  listening: 'Listening...',
  transcribing: 'Transcribing…',
};

function LevelBar({ weight, level }) {
  const animated = useAnimatedStyle(() => ({
    opacity: 0.42 + level.value * 0.58,
    transform: [{ scaleY: 0.10 + level.value * weight * 0.90 }],
  }));
  return <Animated.View style={[styles.bar, animated]} />;
}

export default function DictationComposer({ speech }) {
  const listening = speech.phase === 'listening';
  const canConfirm = listening || speech.phase === 'review';
  const label = statusLabels[speech.phase] || speech.transcript;

  return (
    <>
      <Text
        accessibilityLiveRegion="polite"
        style={[styles.prompt, speech.phase === 'review' && styles.transcript]}
        numberOfLines={3}
      >
        {label}
      </Text>
      <View style={styles.controls}>
        <View accessible={false} style={styles.wave}>
          {listening && barWeights.map((weight, index) => (
            <LevelBar key={index} weight={weight} level={speech.level} />
          ))}
        </View>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Cancel dictation"
          onPress={speech.cancel}
          style={styles.button}
        >
          <Icon name="x" color={COLORS.textSecondary} size={18} />
        </TouchableOpacity>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Confirm dictation"
          accessibilityState={{ disabled: !canConfirm }}
          onPress={speech.confirm}
          disabled={!canConfirm}
          style={[styles.button, canConfirm ? styles.confirm : styles.disabled]}
        >
          <Icon name="check" color={canConfirm ? COLORS.primary : COLORS.textMuted} size={18} />
        </TouchableOpacity>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  prompt: {
    minHeight: 42,
    paddingHorizontal: 2,
    paddingVertical: 6,
    color: COLORS.textMuted,
    fontSize: 16,
  },
  transcript: { color: COLORS.textPrimary },
  controls: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 7,
  },
  wave: { flexDirection: 'row', gap: 3, alignItems: 'center', height: 36, marginRight: 3 },
  bar: { width: 2, height: 24, borderRadius: 1, backgroundColor: COLORS.primary },
  button: {
    width: 44,
    height: 44,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.surfaceSoft,
  },
  confirm: { backgroundColor: '#E0EDFC' },
  disabled: { opacity: 0.45 },
});
