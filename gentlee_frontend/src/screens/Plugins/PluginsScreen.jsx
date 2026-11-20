import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Switch,
  StyleSheet,
} from 'react-native';
import Icon from '../../components/common/Icon';
import COLORS from '../../constants/colors';
import LAYOUT from '../../constants/layout';
import TYPOGRAPHY from '../../constants/typography';
import { samplePlugins } from '../../data/companionData';

/**
 * Plugins Screen for Gentlee.
 * Adapts Runable Companion's Plugins page visual presentation with tabs,
 * workspace cards, and calm toggle switches.
 */
export default function PluginsScreen({ onBack }) {
  const [activeTab, setActiveTab] = useState('Installed');
  const [plugins, setPlugins] = useState(samplePlugins);

  const togglePlugin = id => {
    setPlugins(prev =>
      prev.map(p => (p.id === id ? { ...p, enabled: !p.enabled } : p))
    );
  };

  const displayedPlugins = plugins.filter(p =>
    activeTab === 'Installed' ? p.installed : !p.installed
  );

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

        <TouchableOpacity
          activeOpacity={0.8}
          style={styles.primaryPill}
          onPress={() => {}}
        >
          <Icon name="plus" size={13} color={COLORS.white} strokeWidth={2.4} />
          <Text style={styles.primaryPillText}>Add Custom</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.body}
        contentContainerStyle={styles.bodyContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Header Text */}
        <View style={styles.headerTextWrap}>
          <Text style={styles.title}>Plugins & Tools</Text>
          <Text style={styles.subtitle}>
            Extend Gentlee with gentle integrations and mindful utilities.
          </Text>
        </View>

        {/* Tabs Row */}
        <View style={styles.tabsRow}>
          {['Installed', 'Discover'].map(tab => {
            const isActive = activeTab === tab;
            return (
              <TouchableOpacity
                key={tab}
                activeOpacity={0.7}
                style={[styles.tabBtn, isActive && styles.tabBtnActive]}
                onPress={() => setActiveTab(tab)}
              >
                <Text style={[styles.tabText, isActive && styles.tabTextActive]}>
                  {tab}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Plugin Cards */}
        <View style={styles.pluginsList}>
          {displayedPlugins.map(plugin => (
            <View key={plugin.id} style={styles.pluginCard}>
              <View style={styles.cardHeader}>
                <View style={styles.pluginIconTile}>
                  <Icon name="at-sign" size={18} color={COLORS.primary} />
                </View>
                <View style={styles.pluginInfo}>
                  <View style={styles.titleRow}>
                    <Text style={styles.pluginName}>{plugin.name}</Text>
                    <View style={styles.categoryBadge}>
                      <Text style={styles.categoryText}>{plugin.category}</Text>
                    </View>
                  </View>
                  <Text style={styles.pluginDesc}>{plugin.description}</Text>
                </View>
                {plugin.installed ? (
                  <Switch
                    value={plugin.enabled}
                    onValueChange={() => togglePlugin(plugin.id)}
                    trackColor={{ false: COLORS.borderLight, true: COLORS.primaryLight }}
                    thumbColor={plugin.enabled ? COLORS.primary : COLORS.disabled}
                  />
                ) : (
                  <TouchableOpacity style={styles.installBtn}>
                    <Text style={styles.installBtnText}>Get</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          ))}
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
  },
  circleBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
    ...LAYOUT.cardElevation,
  },
  primaryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: LAYOUT.radiusFull,
    backgroundColor: COLORS.accentDark,
  },
  primaryPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.white,
  },
  body: {
    flex: 1,
  },
  bodyContent: {
    paddingHorizontal: 16,
    paddingBottom: 24,
  },
  headerTextWrap: {
    marginBottom: 16,
  },
  title: {
    fontSize: TYPOGRAPHY.h1Size,
    fontWeight: TYPOGRAPHY.h1Weight,
    color: COLORS.textPrimary,
    letterSpacing: -0.3,
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 13,
    color: COLORS.textSecondary,
    lineHeight: 18,
  },
  tabsRow: {
    flexDirection: 'row',
    gap: 20,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    marginBottom: 16,
  },
  tabBtn: {
    paddingBottom: 10,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabBtnActive: {
    borderBottomColor: COLORS.primary,
  },
  tabText: {
    fontSize: 13.5,
    fontWeight: '500',
    color: COLORS.textSecondary,
  },
  tabTextActive: {
    color: COLORS.textPrimary,
    fontWeight: '700',
  },
  pluginsList: {
    gap: 12,
  },
  pluginCard: {
    backgroundColor: COLORS.surface,
    borderRadius: LAYOUT.radiusLg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    ...LAYOUT.cardElevation,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  pluginIconTile: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: COLORS.surfaceSoft,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  pluginInfo: {
    flex: 1,
    gap: 4,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  pluginName: {
    fontSize: 13.5,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  categoryBadge: {
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 6,
    backgroundColor: COLORS.surfaceSoft,
  },
  categoryText: {
    fontSize: 10,
    fontWeight: '600',
    color: COLORS.primary,
  },
  pluginDesc: {
    fontSize: 12,
    color: COLORS.textSecondary,
    lineHeight: 16,
  },
  installBtn: {
    paddingVertical: 4,
    paddingHorizontal: 12,
    borderRadius: LAYOUT.radiusFull,
    backgroundColor: COLORS.surfaceSoft,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  installBtnText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: COLORS.primary,
  },
});

