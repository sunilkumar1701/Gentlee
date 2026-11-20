import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Image } from 'react-native';
import Icon from '../common/Icon';
import COLORS from '../../constants/colors';
import LAYOUT from '../../constants/layout';
import TYPOGRAPHY from '../../constants/typography';

const logoImage = require('../../../assets/images/gentlee-transparent.png');

/**
 * Top Header bar for Gentlee Companion.
 * Matches Runable Companion's layout: Logo tile + App Title on the left,
 * History button & More Options button on the right.
 */
export default function Header({
  onToggleHistory,
  historyOpen,
  onToggleMenu,
  menuOpen,
}) {
  return (
    <View style={styles.header}>
      {/* Left: App Logo tile & App Title */}
      <View style={styles.headerLeft}>
        <View style={styles.logoTile}>
          <Image
            source={logoImage}
            style={styles.logoImage}
            resizeMode="contain"
          />
        </View>
        <Text style={styles.headerTitle}>Gentlee</Text>
      </View>

      {/* Right: History & More Options actions */}
      <View style={styles.headerRight}>
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={onToggleHistory}
          style={[
            styles.iconButton,
            historyOpen && styles.iconButtonActive,
          ]}
          accessibilityLabel="Chat history"
          accessibilityRole="button"
        >
          <Icon
            name="history"
            size={18}
            color={historyOpen ? COLORS.primary : COLORS.textSecondary}
          />
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.7}
          onPress={onToggleMenu}
          style={[
            styles.iconButton,
            menuOpen && styles.iconButtonActive,
          ]}
          accessibilityLabel="More options"
          accessibilityRole="button"
        >
          <Icon
            name="more-vertical"
            size={18}
            color={menuOpen ? COLORS.primary : COLORS.textSecondary}
          />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    height: LAYOUT.headerHeight,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    backgroundColor: COLORS.panelBg,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  logoTile: {
    width: 32,
    height: 32,
    borderRadius: LAYOUT.radiusSm,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  logoImage: {
    width: 24,
    height: 24,
  },
  headerTitle: {
    fontSize: TYPOGRAPHY.headerTitleSize,
    fontWeight: TYPOGRAPHY.headerTitleWeight,
    color: COLORS.textPrimary,
    letterSpacing: -0.2,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: LAYOUT.radiusFull,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  iconButtonActive: {
    backgroundColor: COLORS.surfaceSoft,
  },
});
