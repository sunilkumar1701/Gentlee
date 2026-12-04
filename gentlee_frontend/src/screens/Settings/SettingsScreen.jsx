import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Switch,
  StyleSheet,
  Alert,
  Platform,
  NativeModules,
  DeviceEventEmitter,
} from 'react-native';
import Icon from '../../components/common/Icon';
import COLORS from '../../constants/colors';
import LAYOUT from '../../constants/layout';
import useVoiceAssistant from '../../hooks/useVoiceAssistant';
import LocalServerCard from '../../components/connection/LocalServerCard';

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
  const [stt, setStt] = useState(null);
  useEffect(() => {
    let mounted = true;
    const refresh = () => NativeModules.GentleeVoiceAssistant?.getSttModelStatus?.()
      .then(status => { if (mounted) setStt(status); }).catch(() => {});
    refresh();
    const subscription = DeviceEventEmitter.addListener('GentleeSttStatus', status => {
      if (mounted) setStt(status);
    });
    return () => { mounted = false; subscription.remove(); };
  }, []);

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
  const handleScreenControl = () => {
    Alert.alert('Gentlee screen control',
      'Optional access lets Agent briefly read visible controls and perform up to ten steps for a task you explicitly request: opening an app, tapping a named control, typing into a named field, or submitting a search. If you explicitly ask to send a message, Agent may send it after selecting the named contact and typing the exact requested text. Android grants broad screen access, so enable it only if you trust Gentlee. You can turn it off in Android Accessibility Settings at any time. Gentlee does not save screen content.',
      [{ text: 'Cancel', style: 'cancel' },
        { text: 'Open Android settings', onPress: () => NativeModules.GentleeLocalAI?.openAccessibilitySettings?.() }]);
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
        {Platform.OS === 'android' && <LocalServerCard />}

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

        {Platform.OS === 'android' && <View style={styles.group}>
          <Text style={styles.groupLabel}>VOICE RECOGNITION (STT)</Text>
          <View style={styles.card}>
            <View style={[styles.navRow, styles.sttRow]}>
              <View style={styles.rowLeft}>
                <Icon name="mic" size={16} color={COLORS.primary} />
                <View style={styles.rowTextBlock}>
                  <Text style={styles.rowLabel}>Moonshine v2 Small Streaming</Text>
                  <Text style={styles.rowSub}>Speech-to-text · English · On-device CPU</Text>
                  <Text style={styles.rowSub}>{stt?.state === 'installed' ? 'Installed · Offline ready' :
                    stt?.state === 'downloading' ? `Downloading${stt.progress ? ` · file ${stt.progress.fileIndex} of ${stt.progress.fileCount}${stt.progress.totalBytes > 0 ? ` · ${Math.floor(100 * stt.progress.bytes / stt.progress.totalBytes)}%` : ''}` : ''}` :
                    stt?.state === 'failed' ? 'Failed' : stt?.state === 'incomplete' ? 'Download incomplete' : 'Not installed'}</Text>
                  {stt?.installed ? <Text style={styles.rowSub}>Version {stt.version} · {(stt.installedBytes / 1048576).toFixed(1)} MiB installed</Text> :
                    <Text style={styles.rowSub}>Tap the microphone to install.</Text>}
                  {stt?.error ? <Text style={[styles.rowSub, {color: COLORS.error}]}>{stt.error}</Text> : null}
                </View>
              </View>
            </View>
          </View>
        </View>}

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

              <TouchableOpacity style={styles.navRow} onPress={handleScreenControl}>
                <View style={styles.rowLeft}>
                  <Icon name="sparkles" size={16} color={COLORS.primary} />
                  <View style={styles.rowTextBlock}>
                    <Text style={styles.rowLabel}>Optional screen control</Text>
                    <Text style={styles.rowSub}>Allow requested actions in the foreground app</Text>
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
  sttRow: {alignItems: 'flex-start'},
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
