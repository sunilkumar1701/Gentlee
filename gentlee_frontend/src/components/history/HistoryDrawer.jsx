import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  ScrollView,
  Modal,
  StyleSheet,
  Dimensions,
} from 'react-native';
import Icon from '../common/Icon';
import COLORS from '../../constants/colors';
import LAYOUT from '../../constants/layout';

const SCREEN_WIDTH = Dimensions.get('window').width;
const DRAWER_WIDTH = Math.min(SCREEN_WIDTH * 0.82, 320);

/**
 * Slide-out History Drawer for Gentlee Companion.
 * Allows searching previous sessions, selecting a chat, starting a new chat,
 * or deleting a chat session.
 */
export default function HistoryDrawer({
  visible,
  topInset = 0,
  onClose,
  chatHistory = [],
  activeChatId,
  onSelectChat,
  onNewChat,
  onDeleteChat,
}) {
  const [searchQuery, setSearchQuery] = useState('');

  // Filter chats by search query
  const filteredChats = useMemo(() => {
    if (!searchQuery.trim()) return chatHistory;
    const q = searchQuery.toLowerCase().trim();
    return chatHistory.filter(c =>
      c.title ? c.title.toLowerCase().includes(q) : false
    );
  }, [chatHistory, searchQuery]);

  // Group chats by dateGroup
  const groupedChats = useMemo(() => {
    const groups = {};
    for (const chat of filteredChats) {
      const g = chat.dateGroup || 'Recent';
      if (!groups[g]) groups[g] = [];
      groups[g].push(chat);
    }
    return groups;
  }, [filteredChats]);

  if (!visible) return null;

  return (
    <Modal
      transparent
      visible={visible}
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.modalRoot}>
        {/* Semi-transparent backdrop */}
        <TouchableWithoutFeedback onPress={onClose}>
          <View style={styles.backdrop} />
        </TouchableWithoutFeedback>

        {/* Slide-out Drawer Panel */}
        <View style={[styles.drawerPanel, { paddingTop: topInset }]}>
          {/* Header */}
          <View style={styles.drawerHeader}>
            <View style={styles.headerLeft}>
              <View style={styles.headerLogoTile}>
                <Text style={styles.logoLetter}>G</Text>
              </View>
              <Text style={styles.headerTitle}>Chat history</Text>
            </View>

            <View style={styles.headerActions}>
              <TouchableOpacity
                activeOpacity={0.7}
                style={styles.newChatBtn}
                onPress={() => {
                  onClose();
                  onNewChat();
                }}
              >
                <Icon name="plus" size={13} color={COLORS.textPrimary} strokeWidth={2.4} />
                <Text style={styles.newChatText}>New</Text>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.7}
                style={styles.closeBtn}
                onPress={onClose}
              >
                <Icon name="close" size={16} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>
          </View>

          {/* Search Bar */}
          <View style={styles.searchSection}>
            <View style={styles.searchBar}>
              <Icon name="search" size={15} color={COLORS.textMuted} />
              <TextInput
                style={styles.searchInput}
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Search chats..."
                placeholderTextColor={COLORS.textMuted}
                autoCorrect={false}
              />
              {searchQuery.length > 0 && (
                <TouchableOpacity onPress={() => setSearchQuery('')}>
                  <Icon name="close" size={14} color={COLORS.textMuted} />
                </TouchableOpacity>
              )}
            </View>
          </View>

          {/* Chat List */}
          <ScrollView
            style={styles.chatList}
            contentContainerStyle={styles.chatListContent}
            showsVerticalScrollIndicator={false}
          >
            {Object.keys(groupedChats).length > 0 ? (
              Object.entries(groupedChats).map(([groupTitle, chats]) => (
                <View key={groupTitle} style={styles.groupContainer}>
                  <Text style={styles.groupLabel}>{groupTitle}</Text>
                  {chats.map(chat => {
                    const isActive = activeChatId === chat.id;
                    return (
                      <View
                        key={chat.id}
                        style={[
                          styles.chatRow,
                          isActive && styles.chatRowActive,
                        ]}
                      >
                        <TouchableOpacity
                          activeOpacity={0.7}
                          style={styles.chatRowTouch}
                          onPress={() => {
                            onSelectChat(chat);
                            onClose();
                          }}
                        >
                          <Icon
                            name="message-square"
                            size={14}
                            color={isActive ? COLORS.primary : COLORS.textSecondary}
                          />
                          <Text
                            style={[
                              styles.chatTitle,
                              isActive && styles.chatTitleActive,
                            ]}
                            numberOfLines={1}
                          >
                            {chat.title}
                          </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          activeOpacity={0.7}
                          style={styles.deleteBtn}
                          onPress={() => onDeleteChat(chat.id)}
                          accessibilityLabel="Delete chat"
                        >
                          <Icon name="trash" size={13} color={COLORS.textMuted} />
                        </TouchableOpacity>
                      </View>
                    );
                  })}
                </View>
              ))
            ) : (
              <View style={styles.emptyState}>
                <Icon name="search" size={24} color={COLORS.textMuted} />
                <Text style={styles.emptyText}>No chats found</Text>
              </View>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalRoot: {
    flex: 1,
    flexDirection: 'row',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: COLORS.backdrop,
  },
  drawerPanel: {
    width: DRAWER_WIDTH,
    height: '100%',
    backgroundColor: COLORS.surface,
    borderRightWidth: 1,
    borderRightColor: COLORS.border,
    ...LAYOUT.modalElevation,
  },
  drawerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
    backgroundColor: COLORS.panelBg,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerLogoTile: {
    width: 26,
    height: 26,
    borderRadius: LAYOUT.radiusSm,
    backgroundColor: COLORS.surfaceSoft,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoLetter: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.primary,
  },
  headerTitle: {
    fontSize: 14.5,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  newChatBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: LAYOUT.radiusFull,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  newChatText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: LAYOUT.radiusFull,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchSection: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.surfaceSoft,
    borderRadius: LAYOUT.radiusMd,
    paddingHorizontal: 10,
    height: 36,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
  searchInput: {
    flex: 1,
    fontSize: 12.5,
    color: COLORS.textPrimary,
    paddingVertical: 0,
  },
  chatList: {
    flex: 1,
  },
  chatListContent: {
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  groupContainer: {
    marginBottom: 16,
  },
  groupLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textMuted,
    paddingHorizontal: 8,
    marginBottom: 6,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  chatRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: LAYOUT.radiusMd,
    marginBottom: 2,
  },
  chatRowActive: {
    backgroundColor: COLORS.surfaceSoft,
  },
  chatRowTouch: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginRight: 6,
  },
  chatTitle: {
    flex: 1,
    fontSize: 12.5,
    color: COLORS.textSecondary,
    fontWeight: '400',
  },
  chatTitleActive: {
    color: COLORS.textPrimary,
    fontWeight: '600',
  },
  deleteBtn: {
    padding: 4,
    borderRadius: LAYOUT.radiusSm,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
    gap: 8,
  },
  emptyText: {
    fontSize: 12.5,
    color: COLORS.textMuted,
  },
});
