import React, { useState } from 'react';
import { View, StyleSheet, Platform } from 'react-native';
import Animated from 'react-native-reanimated';
import AppText from '../../components/common/AppText';
import Checkbox from '../../components/common/Checkbox';
import PrimaryButton from '../../components/common/PrimaryButton';
import { APP, COLORS, TYPOGRAPHY } from '../../constants';

/**
 * WelcomeScreen — welcome text, T&C + privacy checkboxes, and Continue button.
 * Preserves the exact visual design, layout, and percentage-based positioning from GentleeSplash.js.
 *
 * Props:
 *   style: Reanimated animated style object (opacity + translateY)
 *   onContinue: () => void — called when user taps Continue with both boxes checked
 */
function WelcomeScreen({ style, onContinue }) {
  const [terms, setTerms] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  const ready = terms && privacy;

  return (
    <Animated.View style={[styles.welcome, style]}>
      {/* Title positioned at 53.5% height to sit gracefully below cloud */}
      <AppText variant="title" style={styles.title}>
        Welcome to {APP.name}
      </AppText>

      {/* Subtitle positioned with marginTop below title */}
      <AppText variant="subtitle" style={styles.subtitle}>
        {APP.tagline}
      </AppText>

      {/* Checkboxes and Continue button pinned towards the bottom with % padding */}
      <View style={styles.checks}>
        <Checkbox
          checked={terms}
          onPress={() => setTerms(v => !v)}
          label={APP.termsLabel}
          boldLabel={APP.termsBold}
        />
        <Checkbox
          checked={privacy}
          onPress={() => setPrivacy(v => !v)}
          label={APP.privacyLabel}
          boldLabel={APP.privacyBold}
        />
      </View>

      <PrimaryButton
        label={APP.continueLabel}
        onPress={onContinue}
        disabled={!ready}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  welcome: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: '6%',
    paddingBottom: '8%', // Lifts Continue button up to match reference image 2
    justifyContent: 'flex-end',
  },
  title: {
    position: 'absolute',
    left: '6%',
    right: '6%',
    top: '53.5%',
    textAlign: 'center',
    fontSize: TYPOGRAPHY.titleSize,
    fontWeight: TYPOGRAPHY.titleWeight,
    color: COLORS.ink,
    fontFamily: Platform.select({ ios: 'System', android: 'sans-serif-medium' }),
  },
  subtitle: {
    position: 'absolute',
    left: '6%',
    right: '6%',
    top: '53.5%',
    marginTop: 44,
    textAlign: 'center',
    fontSize: TYPOGRAPHY.subtitleSize,
    color: COLORS.muted,
    fontFamily: Platform.select({ ios: 'System', android: 'sans-serif' }),
  },
  checks: {
    gap: 12,
    marginBottom: 22,
  },
});

export default WelcomeScreen;
