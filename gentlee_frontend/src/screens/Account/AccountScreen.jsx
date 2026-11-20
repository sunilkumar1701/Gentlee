import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
} from 'react-native';
import Icon from '../../components/common/Icon';
import COLORS from '../../constants/colors';
import LAYOUT from '../../constants/layout';
import { USER_NAME } from '../../data/companionData';

/**
 * Account Screen for Gentlee.
 * Replicates Runable Companion's Account subpage presentation:
 * - User profile header (avatar, username, email)
 * - Credits / Membership status card with actions
 * - Settings & Security action rows
 * - Sign Out button
 */
export default function AccountScreen({ onBack, onSignOut }) {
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
        <Text style={styles.topBarTitle}>Account</Text>
        <View style={styles.placeholder} />
      </View>

      <ScrollView
        style={styles.body}
        contentContainerStyle={styles.bodyContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Profile Info Header */}
        <View style={styles.profileHeader}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{USER_NAME[0]}</Text>
          </View>
          <View style={styles.profileInfo}>
            <Text style={styles.userName}>{USER_NAME}</Text>
            <Text style={styles.userEmail}>sunil@gentlee.app</Text>
          </View>
        </View>

        {/* Plan / Membership Card */}
        <View style={styles.planCard}>
          <View style={styles.planTop}>
            <View style={styles.planLabelWrap}>
              <Icon name="sparkle" size={16} color={COLORS.primary} />
              <Text style={styles.planName}>Gentlee Mindful Plan</Text>
            </View>
            <View style={styles.planBadge}>
              <Text style={styles.planBadgeText}>Active</Text>
            </View>
          </View>

          <Text style={styles.planDesc}>
            Enjoy unlimited serene companion sessions, mindful routines, and smart breathing tools.
          </Text>

          <View style={styles.planActions}>
            <TouchableOpacity style={styles.usageBtn}>
              <Text style={styles.usageBtnText}>Usage stats</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.manageBtn}>
              <Text style={styles.manageBtnText}>Manage Plan</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Menu Rows */}
        <View style={styles.menuCard}>
          <TouchableOpacity style={styles.menuRow}>
            <View style={styles.rowLeft}>
              <Icon name="user" size={16} color={COLORS.textSecondary} />
              <Text style={styles.rowLabel}>Personal Information</Text>
            </View>
            <Icon name="chevron-right" size={16} color={COLORS.textMuted} />
          </TouchableOpacity>

          <View style={styles.divider} />

          <TouchableOpacity style={styles.menuRow}>
            <View style={styles.rowLeft}>
              <Icon name="settings" size={16} color={COLORS.textSecondary} />
              <Text style={styles.rowLabel}>Security & Preferences</Text>
            </View>
            <Icon name="chevron-right" size={16} color={COLORS.textMuted} />
          </TouchableOpacity>

          <View style={styles.divider} />

          <TouchableOpacity style={styles.menuRow}>
            <View style={styles.rowLeft}>
              <Icon name="smile" size={16} color={COLORS.textSecondary} />
              <Text style={styles.rowLabel}>Help & Feedback</Text>
            </View>
            <Icon name="chevron-right" size={16} color={COLORS.textMuted} />
          </TouchableOpacity>

          <View style={styles.divider} />

          <TouchableOpacity
            style={styles.menuRow}
            onPress={onSignOut}
          >
            <View style={styles.rowLeft}>
              <Icon name="close" size={16} color={COLORS.error} />
              <Text style={[styles.rowLabel, { color: COLORS.error }]}>
                Sign Out
              </Text>
            </View>
            <Icon name="chevron-right" size={16} color={COLORS.textMuted} />
          </TouchableOpacity>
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
    borderBottomColor: COLORS.border,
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
    gap: 16,
  },
  profileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 8,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.accentDark,
    alignItems: 'center',
    justifyContent: 'center',
    ...LAYOUT.cardElevation,
  },
  avatarText: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.white,
  },
  profileInfo: {
    gap: 2,
  },
  userName: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  userEmail: {
    fontSize: 12.5,
    color: COLORS.textSecondary,
  },
  planCard: {
    backgroundColor: COLORS.surfaceSoft,
    borderRadius: LAYOUT.radiusLg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 16,
    gap: 12,
  },
  planTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  planLabelWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  planName: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  planBadge: {
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: LAYOUT.radiusFull,
    backgroundColor: '#DCFCE7',
  },
  planBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#16A34A',
  },
  planDesc: {
    fontSize: 12.5,
    color: COLORS.textSecondary,
    lineHeight: 17,
  },
  planActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  usageBtn: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: LAYOUT.radiusMd,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  usageBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  manageBtn: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: LAYOUT.radiusMd,
    backgroundColor: COLORS.accentDark,
  },
  manageBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.white,
  },
  menuCard: {
    backgroundColor: COLORS.surface,
    borderRadius: LAYOUT.radiusLg,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 4,
    ...LAYOUT.cardElevation,
  },
  menuRow: {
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
  },
  rowLabel: {
    fontSize: 13.5,
    fontWeight: '500',
    color: COLORS.textPrimary,
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.borderLight,
    marginHorizontal: 14,
  },
});
