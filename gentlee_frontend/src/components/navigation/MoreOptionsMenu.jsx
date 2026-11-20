import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  Modal,
  StyleSheet,
} from 'react-native';
import Icon from '../common/Icon';
import COLORS from '../../constants/colors';
import LAYOUT from '../../constants/layout';
import TYPOGRAPHY from '../../constants/typography';
import { menuItems } from '../../data/companionData';

/**
 * Floating more-options dropdown menu for Gentlee Companion.
 * Matches Runable Companion's floating popover below the header.
 */
export default function MoreOptionsMenu({ visible, topOffset = 56, onClose, onSelect }) {
  if (!visible) return null;

  return (
    <Modal
      transparent
      visible={visible}
      animationType="fade"
      onRequestClose={onClose}
    >
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={styles.backdrop}>
          <TouchableWithoutFeedback>
            <View style={[styles.menuPopover, { top: topOffset }]}>
              {menuItems.map(item => {
                if (item.type === 'divider') {
                  return <View key={item.id} style={styles.divider} />;
                }

                return (
                  <TouchableOpacity
                    key={item.id}
                    activeOpacity={0.7}
                    style={styles.menuItem}
                    onPress={() => {
                      onClose();
                      onSelect(item.id);
                    }}
                  >
                    <Icon
                      name={item.icon}
                      size={17}
                      color={COLORS.textSecondary}
                    />
                    <Text style={styles.menuLabel}>{item.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.15)',
  },
  menuPopover: {
    position: 'absolute',
    top: 56,
    right: 16,
    width: 200,
    backgroundColor: COLORS.surface,
    borderRadius: LAYOUT.radiusLg,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 6,
    paddingHorizontal: 4,
    ...LAYOUT.modalElevation,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: LAYOUT.radiusSm,
  },
  menuLabel: {
    fontSize: TYPOGRAPHY.labelSize,
    fontWeight: '500',
    color: COLORS.textPrimary,
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.borderLight,
    marginVertical: 4,
    marginHorizontal: 8,
  },
});
