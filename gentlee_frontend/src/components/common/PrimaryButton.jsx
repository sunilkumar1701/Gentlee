import React from 'react';
import { Pressable, StyleSheet, Platform } from 'react-native';
import AppText from './AppText';
import COLORS from '../../constants/colors';
import LAYOUT from '../../constants/layout';
import TYPOGRAPHY from '../../constants/typography';

/**
 * PrimaryButton — full-width primary action button from GentleeSplash.js.
 * Props:
 *   label: string
 *   onPress: () => void
 *   disabled: boolean
 */
function PrimaryButton({ label, onPress, disabled = false }) {
  return (
    <Pressable
      disabled={disabled}
      onPress={onContinueSafe(onPress)}
      style={({ pressed }) => [
        styles.button,
        disabled && styles.buttonDisabled,
        pressed && !disabled && styles.buttonPressed,
      ]}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
    >
      <AppText style={styles.buttonText}>{label}</AppText>
    </Pressable>
  );
}

function onContinueSafe(fn) {
  return typeof fn === 'function' ? fn : () => {};
}

const styles = StyleSheet.create({
  button: {
    height: LAYOUT.buttonHeight,
    borderRadius: LAYOUT.buttonBorderRadius,
    backgroundColor: COLORS.ink,
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },
  buttonDisabled: {
    backgroundColor: COLORS.disabled,
  },
  buttonPressed: {
    opacity: 0.85,
  },
  buttonText: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.buttonSize,
    fontWeight: TYPOGRAPHY.buttonWeight,
    fontFamily: Platform.select({ ios: 'System', android: 'sans-serif-medium' }),
  },
});

export default PrimaryButton;
