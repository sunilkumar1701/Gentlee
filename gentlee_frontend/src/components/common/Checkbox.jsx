import React from 'react';
import { Pressable, View, StyleSheet, Platform } from 'react-native';
import AppText from './AppText';
import COLORS from '../../constants/colors';
import LAYOUT from '../../constants/layout';
import TYPOGRAPHY from '../../constants/typography';

/**
 * Checkbox — labeled checkbox row from GentleeSplash.js.
 * Props:
 *   checked: boolean
 *   onPress: () => void
 *   label: string — normal-weight prefix text
 *   boldLabel: string — bold suffix text (e.g. "Terms & Conditions")
 */
function Checkbox({ checked, onPress, label, boldLabel }) {
  return (
    <Pressable
      onPress={onPress}
      style={styles.checkRow}
      hitSlop={8}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
    >
      <View style={[styles.box, checked && styles.boxOn]}>
        {checked && <AppText style={styles.tick}>✓</AppText>}
      </View>
      <AppText style={styles.checkText}>
        {label}
        <AppText style={styles.checkBold}>{boldLabel}</AppText>
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  box: {
    width: LAYOUT.checkboxSize,
    height: LAYOUT.checkboxSize,
    borderRadius: LAYOUT.checkboxBorderRadius,
    borderWidth: LAYOUT.checkboxBorderWidth,
    borderColor: COLORS.checkBorder,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  boxOn: {
    backgroundColor: COLORS.ink,
  },
  tick: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.tickSize,
    fontWeight: TYPOGRAPHY.tickWeight,
    includeFontPadding: false,
  },
  checkText: {
    fontSize: TYPOGRAPHY.bodySize,
    color: COLORS.ink,
    fontFamily: Platform.select({ ios: 'System', android: 'sans-serif' }),
    flexShrink: 1,
  },
  checkBold: {
    fontWeight: TYPOGRAPHY.bodyBoldWeight,
    fontFamily: Platform.select({ ios: 'System', android: 'sans-serif-medium' }),
  },
});

export default Checkbox;
