import React from 'react';
import { Text, StyleSheet, Platform } from 'react-native';
import COLORS from '../../constants/colors';
import TYPOGRAPHY from '../../constants/typography';

/**
 * AppText — base text component with Gentlee default typography and colors.
 * Props:
 *   variant: 'body' | 'title' | 'subtitle' | 'button' | 'muted'
 *   style: additional style override
 */
function AppText({ children, variant = 'body', style, ...rest }) {
  return (
    <Text style={[styles[variant] || styles.body, style]} {...rest}>
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  body: {
    fontSize: TYPOGRAPHY.bodySize,
    fontWeight: TYPOGRAPHY.bodyWeight,
    color: COLORS.ink,
    fontFamily: Platform.select({ ios: 'System', android: 'sans-serif' }),
  },
  title: {
    fontSize: TYPOGRAPHY.titleSize,
    fontWeight: TYPOGRAPHY.titleWeight,
    color: COLORS.ink,
    fontFamily: Platform.select({ ios: 'System', android: 'sans-serif-medium' }),
  },
  subtitle: {
    fontSize: TYPOGRAPHY.subtitleSize,
    fontWeight: TYPOGRAPHY.subtitleWeight,
    color: COLORS.muted,
    fontFamily: Platform.select({ ios: 'System', android: 'sans-serif' }),
  },
  button: {
    fontSize: TYPOGRAPHY.buttonSize,
    fontWeight: TYPOGRAPHY.buttonWeight,
    color: COLORS.white,
    fontFamily: Platform.select({ ios: 'System', android: 'sans-serif-medium' }),
  },
  muted: {
    fontSize: TYPOGRAPHY.bodySize,
    fontWeight: TYPOGRAPHY.bodyWeight,
    color: COLORS.muted,
    fontFamily: Platform.select({ ios: 'System', android: 'sans-serif' }),
  },
});

export default AppText;
