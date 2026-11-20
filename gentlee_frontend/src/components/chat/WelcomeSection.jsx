import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Icon from '../common/Icon';
import COLORS from '../../constants/colors';
import TYPOGRAPHY from '../../constants/typography';
import { USER_NAME } from '../../data/companionData';

/**
 * Welcome greeting section for Gentlee Companion.
 * Matches Runable Companion's greeting layout with sparkle icon,
 * heading, and supporting gentle tagline.
 */
export default function WelcomeSection() {
  return (
    <View style={styles.container}>
      <View style={styles.sparkleWrap}>
        <Icon
          name="sparkle"
          size={26}
          color={COLORS.primary}
          strokeWidth={1.7}
        />
      </View>
      <Text style={styles.heading}>Good afternoon, {USER_NAME}</Text>
      <Text style={styles.subtext}>How can Gentlee help you today?</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    paddingTop: 36,
    paddingBottom: 24,
    paddingHorizontal: 20,
  },
  sparkleWrap: {
    marginBottom: 10,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.surfaceSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heading: {
    fontSize: TYPOGRAPHY.h2Size,
    fontWeight: TYPOGRAPHY.h2Weight,
    color: COLORS.textPrimary,
    textAlign: 'center',
    marginBottom: 6,
    letterSpacing: -0.3,
  },
  subtext: {
    fontSize: 13.5,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
});

