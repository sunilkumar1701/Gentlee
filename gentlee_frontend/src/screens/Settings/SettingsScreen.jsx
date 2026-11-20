import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Switch,
  StyleSheet,
  Alert,
  Platform,
} from 'react-native';
import Icon from '../../components/common/Icon';
import COLORS from '../../constants/colors';
import LAYOUT from '../../constants/layout';
import useVoiceAssistant from '../../hooks/useVoiceAssistant';

/**
 * Settings Screen for Gentlee.
 * Replicates Runable Companion's Settings page layout with grouped sections,
 * clean icons, chevrons, and status switches.
 *
 * Includes the final assistant launch methods section:
 * "OPEN GENTLEE ASSISTANT" (Quick Settings Tile & Launcher App Shortcut).
 */
export default function SettingsScreen({ onBack }) {
  const [haptics, setHaptics] = useState(true);
  const [soundEffects, setSoundEffects] = useState(false);
  const [dailyNudges, setDailyNudges] = useState(true);

  const { requestAddTile } = useVoiceAssistant();

  const handleTilePress = async () => {
    const result = await requestAddTile();
    if (result && result.supported && result.status === 'tile_added') {
      Alert.alert(
        'Tile Added',
        'Gentlee Assistant tile has been added to your Quick Settings panel!',
      );
    } else {
      Alert.alert(
        'Add Quick Settings Tile',
        'To add the Gentlee Assistant tile to your phone:\n\n' +
        '1. Swipe down from the top of your screen to open Quick Settings.\n' +
        '2. Tap the Edit (pencil) icon.\n' +
        '3. Scroll down to find "Gentlee Assistant".\n' +
        '4. Drag and place it into your active tiles.\n\n' +
        'Once added, tapping the tile instantly opens the Gentlee Voice Assistant.',
        [{ text: 'Got it' }],
      );
    }
  };

  const handleShortcutInfo = () => {
    Alert.alert(
      'Launcher App Shortcut',
      'To launch Gentlee Assistant directly from your home screen:\n\n' +
      '1. Locate the Gentlee app icon on your home screen or app drawer.\n' +
      '2. Touch and hold (long-press) the Gentlee icon.\n' +
      '3. In the popup menu, tap "Open Voice Assistant".\n\n' +
      'Tip: You can drag the shortcut onto your home screen for one-tap access.',
      [{ text: 'Got it' }],
    );
  };

  return (
    <View style={styles.container}>
      {/* Top Bar */}
      <View style={styles.topBar}>
        <TouchableOpacity
          activeOpacity={0.7}
          style={styles.circleBtn}
          onPress={onBack}
          accessibilityLabel="Go back"
        >
          <Icon name="chevron-left" size={18} color={COLORS.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.topBarTitle}>Settings</Text>
        <View style={styles.placeholder} />
      </View>

      <ScrollView
        style={styles.body}
        contentContainerStyle={styles.bodyContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Section: General */}
        <View style={styles.group}>
          <Text style={styles.groupLabel}>GENERAL</Text>
          <View style={styles.card}>
            <View style={styles.row}>
              <View style={styles.rowLeft}>
                <Icon name="sparkle" size={16} color={COLORS.primary} />
                <Text style={styles.rowLabel}>Gentle Haptic Feedback</Text>
              </View>
              <Switch
                value={haptics}
                onValueChange={setHaptics}
                trackColor={{ false: COLORS.borderLight, true: COLORS.primaryLight }}
                thumbColor={haptics ? COLORS.primary : COLORS.disabled}
              />
            </View>

            <View style={styles.divider} />

            <View style={styles.row}>
              <View style={styles.rowLeft}>
                <Icon name="clock" size={16} color={COLORS.textSecondary} />
                <Text style={styles.rowLabel}>Daily Mindful Nudges</Text>
              </View>
              <Switch
                value={dailyNudges}
                onValueChange={setDailyNudges}
                trackColor={{ false: COLORS.borderLight, true: COLORS.primaryLight }}
                thumbColor={dailyNudges ? COLORS.primary : COLORS.disabled}
              />
            </View>

            <View style={styles.divider} />

            <View style={styles.row}>
              <View style={styles.rowLeft}>
                <Icon name="smile" size={16} color={COLORS.textSecondary} />
                <Text style={styles.rowLabel}>Calming Sound Effects</Text>
              </View>
              <Switch
                value={soundEffects}
                onValueChange={setSoundEffects}
                trackColor={{ false: COLORS.borderLight, true: COLORS.primaryLight }}
                thumbColor={soundEffects ? COLORS.primary : COLORS.disabled}
              />
            </View>
          </View>
        </View>

        {/* Section: Final Two Launch Methods (Android) */}
        {Platform.OS === 'android' && (
          <View style={styles.group}>
            <Text style={styles.groupLabel}>OPEN GENTLEE ASSISTANT</Text>
            <View style={styles.card}>

              {/* Method 1: Quick Settings tile */}
              <TouchableOpacity style={styles.navRow} onPress={handleTilePress}>
                <View style={styles.rowLeft}>
                  <Icon name="sparkles" size={16} color={COLORS.primary} />
                  <View style={styles.rowTextBlock}>
                    <Text style={styles.rowLabel}>Quick Settings Tile</Text>
                    <Text style={styles.rowSub}>
                      Open Gentlee Assistant from your phone's Quick Settings panel
                    </Text>
                  </View>
                </View>
                <Icon name="chevron-right" size={16} color={COLORS.textMuted} />
              </TouchableOpacity>

              <View style={styles.divider} />

              {/* Method 2: Launcher App Shortcut */}
              <TouchableOpacity style={styles.navRow} onPress={handleShortcutInfo}>
                <View style={styles.rowLeft}>
                  <Icon name="send" size={16} color={COLORS.primary} />
                  <View style={styles.rowTextBlock}>
                    <Text style={styles.rowLabel}>Launcher App Shortcut</Text>
                    <Text style={styles.rowSub}>
                      Long-press the Gentlee app icon and choose Open Voice Assistant
                    </Text>
                  </View>
                </View>
                <Icon name="chevron-right" size={16} color={COLORS.textMuted} />
              </TouchableOpacity>

            </View>
          </View>
        )}

        {/* Section: Privacy & Data */}
        <View style={styles.group}>
          <Text style={styles.groupLabel}>PRIVACY & DATA</Text>
          <View style={styles.card}>
            <TouchableOpacity style={styles.navRow}>
              <View style={styles.rowLeft}>
                <Icon name="box" size={16} color={COLORS.textSecondary} />
                <Text style={styles.rowLabel}>Export Session Archives</Text>
              </View>
              <Icon name="chevron-right" size={16} color={COLORS.textMuted} />
            </TouchableOpacity>

            <View style={styles.divider} />

            <TouchableOpacity style={styles.navRow}>
              <View style={styles.rowLeft}>
                <Icon name="trash" size={16} color={COLORS.error} />
                <Text style={[styles.rowLabel, { color: COLORS.error }]}>
                  Clear All Chat History
                </Text>
              </View>
              <Icon name="chevron-right" size={16} color={COLORS.textMuted} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Section: About */}
        <View style={styles.group}>
          <Text style={styles.groupLabel}>ABOUT</Text>
          <View style={styles.card}>
            <View style={styles.row}>
              <View style={styles.rowLeft}>
                <Icon name="sparkles" size={16} color={COLORS.primary} />
                <Text style={styles.rowLabel}>Version</Text>
              </View>
              <Text style={styles.versionText}>1.0.0 (Gentlee Android)</Text>
            </View>

            <View style={styles.divider} />

            <TouchableOpacity style={styles.navRow}>
              <View style={styles.rowLeft}>
                <Icon name="file-text" size={16} color={COLORS.textSecondary} />
                <Text style={styles.rowLabel}>Terms & Conditions</Text>
              </View>
              <Icon name="chevron-right" size={16} color={COLORS.textMuted} />
            </TouchableOpacity>

            <View style={styles.divider} />

            <TouchableOpacity style={styles.navRow}>
              <View style={styles.rowLeft}>
                <Icon name="file-text" size={16} color={COLORS.textSecondary} />
                <Text style={styles.rowLabel}>Privacy Policy</Text>
              </View>
              <Icon name="chevron-right" size={16} color={COLORS.textMuted} />
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.panelBg,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  circleBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
  topBarTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  placeholder: {
    width: 36,
  },
  body: {
    flex: 1,
  },
  bodyContent: {
    padding: 16,
    gap: 20,
    paddingBottom: 40,
  },
  group: {
    gap: 6,
  },
  groupLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textMuted,
    paddingHorizontal: 4,
    letterSpacing: 0.5,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: LAYOUT.radiusLg,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 4,
    ...LAYOUT.cardElevation,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  rowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  rowLabel: {
    fontSize: 13.5,
    fontWeight: '500',
    color: COLORS.textPrimary,
  },
  rowSub: {
    fontSize: 11.5,
    color: COLORS.textSecondary,
    marginTop: 2,
    lineHeight: 16,
  },
  rowTextBlock: {
    flex: 1,
    paddingRight: 8,
  },
  versionText: {
    fontSize: 12.5,
    color: COLORS.textMuted,
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.borderLight,
    marginHorizontal: 14,
  },
});
