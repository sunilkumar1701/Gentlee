import React, { useCallback, useLayoutEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  Modal,
  ScrollView,
  StyleSheet,
  Platform,
  Linking,
  useWindowDimensions,
} from 'react-native';
import ModelPacks from './ModelPacks';
import Icon from '../common/Icon';
import DictationComposer from './DictationComposer';
import SttInstallModal from './SttInstallModal';
import COLORS from '../../constants/colors';
import LAYOUT from '../../constants/layout';
import {
  companionOptions,
  modelOptions,
  initialProjects,
  samplePlugins,
} from '../../data/companionData';
import { useSettings } from '../../context/SettingsContext';
import useOverlayDictation from '../../hooks/useOverlayDictation';

/**
 * Chat Composer anchored to the bottom of the screen.
 * Faithfully replicates Runable Companion's composer visuals:
 * - Rounded composer card with input
 * - Toolbar: (+) attachment, Companion Mode pill, Intelligence Model pill, Mic and Send/Stop buttons
 * - Sub-toolbar below: "Plugins" pill
 * - Modal sheets for attachments, companion mode, model selection, and plugins.
 *
 * Both Companion Mode and Intelligence Mode are wired to global SettingsContext
 * and persist across restarts via AsyncStorage.
 */
export default function ChatComposer({
  onSendMessage,
  onVoicePress,
  onStop,
  placeholder = 'Ask Gentlee anything...',
  compact = false,
  sendDisabled = false,
  overlayDictation = false,
  inAppDictation = false,
  dictationActive = true,
  draftRef,
  incomingDraft,
  mergeIncomingDraft = false,
  onIncomingDraftApplied,
  editRequest,
  onEditSave,
  onEditCancel,
}) {
  const [text, setText] = useState('');
  const inputRef = React.useRef(null);
  const draftBeforeEdit = React.useRef(null);
  const {height: windowHeight, width: windowWidth, fontScale} = useWindowDimensions();
  const constrainedModelSheet = windowHeight < 760 || windowWidth > windowHeight || fontScale > 1.15;
  useLayoutEffect(() => {
    if (draftRef) draftRef.current = text;
  }, [draftRef, text]);
  useLayoutEffect(() => {
    if (typeof incomingDraft === 'string') {
      setText(current => mergeIncomingDraft ? [current.trim(), incomingDraft.trim()].filter(Boolean).join(' ') : incomingDraft);
      onIncomingDraftApplied?.();
    }
  }, [incomingDraft, mergeIncomingDraft, onIncomingDraftApplied]);
  useLayoutEffect(() => {
    if (editRequest) {
      if (draftBeforeEdit.current === null) draftBeforeEdit.current = text;
      setText(editRequest.content);
    } else if (draftBeforeEdit.current !== null) {
      setText(draftBeforeEdit.current);
      draftBeforeEdit.current = null;
    }
  }, [editRequest]);
  const draftText = React.useRef(text);
  draftText.current = text;
  const appendDictation = useCallback(transcript => {
    const query = [draftText.current.trim(), transcript].filter(Boolean).join(' ');
    setText(query);
  }, []);
  const speech = useOverlayDictation((overlayDictation || inAppDictation) && dictationActive, appendDictation);
  const editId = editRequest?.id;
  useLayoutEffect(() => {
    if (!editId || speech.phase !== 'idle') return undefined;
    let nextFrame;
    const frame = requestAnimationFrame(() => {
      nextFrame = requestAnimationFrame(() => {
        inputRef.current?.focus();
        const end = editRequest.content.length;
        inputRef.current?.setNativeProps({ selection: { start: end, end } });
      });
    });
    return () => {
      cancelAnimationFrame(frame);
      if (nextFrame) cancelAnimationFrame(nextFrame);
    };
  }, [editId, speech.phase]);
  const {
    companionMode,
    setCompanionMode,
    intelligenceMode,
    setIntelligenceMode,
  } = useSettings();

  // Modals state
  const [activeModal, setActiveModal] = useState(null); // 'attach' | 'agent' | 'model' | 'project' | 'plugins' | null

  const handleSend = () => {
    const trimmed = text.trim();
    if (!trimmed || (sendDisabled && !editRequest)) return;
    if (editRequest) {
      if (onEditSave?.(editRequest.id, text) === false) return;
      setText(draftBeforeEdit.current || '');
      draftBeforeEdit.current = null;
      return;
    }
    if (onSendMessage) {
      if (onSendMessage(trimmed) === false) return;
    }
    setText('');
  };

  const currentCompanion = companionOptions.find(a => a.id === companionMode) || companionOptions[0];
  const currentModel = modelOptions.find(m => m.id === intelligenceMode) || modelOptions[0];

  return (
    <View style={compact ? styles.compactWrapper : styles.wrapper}>
      {/* Main Composer Box */}
      <View style={[styles.composerCard, compact && styles.compactCard]}>
        {editRequest && <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 8 }}>
          <Text style={{ color: COLORS.textSecondary, fontSize: 13 }}>Editing message</Text>
          <TouchableOpacity onPress={() => { setText(draftBeforeEdit.current || ''); draftBeforeEdit.current = null; onEditCancel?.(); }} accessibilityRole="button" accessibilityLabel="Cancel editing">
            <Icon name="close" size={18} color={COLORS.textSecondary} />
          </TouchableOpacity>
        </View>}
        {speech.phase !== 'idle' ? (
          <DictationComposer speech={speech} />
        ) : (
          <>
            {/* Multiline Text Input */}
            <TextInput
              ref={inputRef}
              style={[styles.input, compact && styles.compactInput]}
              value={text}
              onChangeText={setText}
              placeholder={placeholder}
              placeholderTextColor={COLORS.textMuted}
              multiline
              showSoftInputOnFocus
              maxLength={editRequest ? undefined : 1000}
            />

            {/* Inner Toolbar */}
            <View style={styles.toolbar}>
              {/* Plus / Attach Button */}
              {!compact && (
                <TouchableOpacity
                  activeOpacity={0.7}
                  style={styles.circleBtn}
                  onPress={() => setActiveModal('attach')}
                  accessibilityLabel="Add attachment"
                >
                  <Icon name="plus" size={16} color={COLORS.textSecondary} strokeWidth={2.4} />
                </TouchableOpacity>
              )}

              {/* Companion Mode Pill */}
              <TouchableOpacity
                activeOpacity={0.7}
                style={[styles.pillBtn, compact && styles.compactPill]}
                onPress={() => setActiveModal('agent')}
                accessibilityLabel={currentCompanion.label}
              >
                <Text style={[styles.pillText, compact && styles.compactPillText]} numberOfLines={compact ? 1 : undefined}>
                  {currentCompanion.label}
                </Text>
                <Icon name="chevron-down" size={13} color={COLORS.textSecondary} />
              </TouchableOpacity>

              {/* Model Pill */}
              <TouchableOpacity
                activeOpacity={0.7}
                style={[styles.pillBtn, compact && styles.compactPill]}
                onPress={() => setActiveModal('model')}
                accessibilityLabel={currentModel.label}
              >
                <Text style={[styles.pillText, compact && styles.compactPillText]} numberOfLines={compact ? 1 : undefined}>
                  {currentModel.label.split(' ')[1] || 'Auto'}
                </Text>
                <Icon name="chevron-down" size={13} color={COLORS.textSecondary} />
              </TouchableOpacity>

              <View style={styles.spacer} />

              {/* Voice input stays separate from send and stop. */}
              <TouchableOpacity
                activeOpacity={0.7}
                style={styles.circleBtn}
                onPress={() => {
                  if (onVoicePress) {
                    onVoicePress();
                  } else {
                    speech.start();
                  }
                }}
                disabled={!dictationActive && (overlayDictation || inAppDictation)}
                accessibilityRole="button"
                accessibilityLabel="Dictate message"
                accessibilityHint="Uses offline voice recognition to add text to the draft"
              >
                <Icon name="mic" size={17} color={COLORS.textSecondary} />
              </TouchableOpacity>

              {/* The right button sends a draft or stops an active response. */}
              {onStop ? (
                <TouchableOpacity
                  activeOpacity={0.8}
                  style={[styles.circleBtn, styles.sendBtn]}
                  onPress={onStop}
                  accessibilityRole="button"
                  accessibilityLabel="Stop response"
                >
                  <View style={styles.stopIcon} />
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  activeOpacity={0.8}
                  style={[
                    styles.circleBtn,
                    text.trim() && (!sendDisabled || editRequest) && styles.sendBtn,
                  ]}
                  onPress={handleSend}
                  disabled={!text.trim() || (sendDisabled && !editRequest)}
                  accessibilityLabel={editRequest ? 'Save edited message' : 'Send message'}
                >
                  <Icon name="send" size={15} color={text.trim() && (!sendDisabled || editRequest) ? COLORS.white : COLORS.textSecondary} strokeWidth={2.2} />
                </TouchableOpacity>
              )}
            </View>
          </>
        )}
      </View>

      {speech.notice && dictationActive && (
        <View style={styles.speechNotice}>
          <Text accessibilityLiveRegion="polite" style={styles.speechNoticeText}>
            {speech.notice}
          </Text>
          {speech.settings && (
            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => Linking.openSettings().catch(() => {})}
            >
              <Text style={styles.speechSettings}>Open settings</Text>
            </TouchableOpacity>
          )}
        </View>
      )}

      {/* Sub-toolbar below: "Plugins" pill */}
      {!compact && (
        <View style={styles.subToolbar}>
          <TouchableOpacity
            activeOpacity={0.7}
            style={styles.subPill}
            onPress={() => setActiveModal('plugins')}
          >
            <Icon name="link" size={13} color={COLORS.textSecondary} />
            <Text style={styles.subPillText}>Plugins</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* =========================================================================
          POPOVER MODALS (Attachments, Companion Mode, Intelligence Model, Plugins)
          ========================================================================= */}
      <Modal
        transparent
        visible={activeModal !== null}
        animationType="fade"
        onRequestClose={() => setActiveModal(null)}
      >
        <TouchableWithoutFeedback onPress={() => setActiveModal(null)}>
          <View style={styles.modalBackdrop}>
            <TouchableWithoutFeedback>
              <View style={[styles.modalSheet, activeModal === 'model' && styles.modelSheet]}>
                {/* 1. Attachment Menu */}
                {activeModal === 'attach' && (
                  <View style={styles.modalContent}>
                    <Text style={styles.modalHeaderTitle}>Add Attachment</Text>
                    <TouchableOpacity
                      style={styles.modalRow}
                      onPress={() => {
                        setText(prev => prev + (prev ? ' ' : '') + '[Document Attached]');
                        setActiveModal(null);
                      }}
                    >
                      <Icon name="file-text" size={16} color={COLORS.primary} />
                      <Text style={styles.modalRowText}>Attach Document</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.modalRow}
                      onPress={() => {
                        setText(prev => prev + (prev ? ' ' : '') + '[Image Attached]');
                        setActiveModal(null);
                      }}
                    >
                      <Icon name="sparkle" size={16} color={COLORS.accentPurple} />
                      <Text style={styles.modalRowText}>Attach Photo / Screenshot</Text>
                    </TouchableOpacity>
                  </View>
                )}

                {/* 2. Companion Mode Selection — Gentle / Agent */}
                {activeModal === 'agent' && (
                  <View style={styles.modalContent}>
                    <Text style={styles.modalHeaderTitle}>Select Companion Mode</Text>
                    {companionOptions.map(opt => (
                      <TouchableOpacity
                        key={opt.id}
                        style={[
                          styles.modalRow,
                          companionMode === opt.id && styles.modalRowSelected,
                        ]}
                        onPress={() => {
                          setCompanionMode(opt.id);
                          setActiveModal(null);
                        }}
                      >
                        <View style={styles.modalRowInfo}>
                          <Text style={styles.modalRowText}>{opt.label}</Text>
                          <Text style={styles.modalRowSub}>{opt.description}</Text>
                        </View>
                        {companionMode === opt.id && (
                          <Icon name="check" size={16} color={COLORS.primary} />
                        )}
                      </TouchableOpacity>
                    ))}
                  </View>
                )}

                {/* 3. Intelligence Model Selection — catalog entries */}
                {activeModal === 'model' && (constrainedModelSheet ? (
                  <ScrollView
                    style={styles.modalScrollView}
                    contentContainerStyle={styles.modalScrollContent}
                    showsVerticalScrollIndicator={false}
                    bounces={false}
                  >
                    <ModelPacks
                      intelligenceMode={intelligenceMode}
                      onSelectMode={mode => {
                        setIntelligenceMode(mode);
                        setActiveModal(null);
                      }}
                    />
                  </ScrollView>
                ) : <ModelPacks
                  intelligenceMode={intelligenceMode}
                  onSelectMode={mode => {
                    setIntelligenceMode(mode);
                    setActiveModal(null);
                  }}
                />)}

                {/* 4. Project Selection */}
                {activeModal === 'project' && (
                  <View style={styles.modalContent}>
                    <Text style={styles.modalHeaderTitle}>Choose Project Workspace</Text>
                    <TouchableOpacity
                      style={[styles.modalRow]}
                      onPress={() => {
                        setActiveModal(null);
                      }}
                    >
                      <Text style={styles.modalRowText}>None (General)</Text>
                    </TouchableOpacity>
                    {initialProjects.map(proj => (
                      <TouchableOpacity
                        key={proj.id}
                        style={[styles.modalRow]}
                        onPress={() => {
                          setActiveModal(null);
                        }}
                      >
                        <Text style={styles.modalRowText}>{proj.name}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}

                {/* 5. Plugins Quick Picker */}
                {activeModal === 'plugins' && (
                  <View style={styles.modalContent}>
                    <Text style={styles.modalHeaderTitle}>Active Plugins</Text>
                    {samplePlugins.map(plug => (
                      <View key={plug.id} style={styles.pluginQuickRow}>
                        <View style={styles.modalRowInfo}>
                          <Text style={styles.modalRowText}>{plug.name}</Text>
                          <Text style={styles.modalRowSub} numberOfLines={1}>
                            {plug.description}
                          </Text>
                        </View>
                        <Text style={plug.enabled ? styles.activeStatus : styles.inactiveStatus}>
                          {plug.enabled ? 'Enabled' : 'Off'}
                        </Text>
                      </View>
                    ))}
                  </View>
                )}
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>
      <SttInstallModal speech={speech} />
    </View>
  );
}

const styles = StyleSheet.create({
  speechNotice: { paddingHorizontal: 6, paddingTop: 5 },
  speechNoticeText: { fontSize: 13, color: COLORS.textSecondary },
  speechSettings: { fontSize: 13, color: COLORS.primary, paddingVertical: 5 },
  compactWrapper: {
    paddingHorizontal: 10,
    paddingBottom: 8,
  },
  compactCard: {
    borderRadius: 20,
  },
  compactInput: {
    minHeight: 42,
    maxHeight: 76,
  },
  compactPill: {
    flexShrink: 1,
  },
  compactPillText: {
    flexShrink: 1,
  },
  wrapper: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: Platform.OS === 'ios' ? 24 : 14,
    backgroundColor: COLORS.panelBg,
  },
  composerCard: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 24,
    paddingTop: 12,
    paddingBottom: 10,
    paddingHorizontal: 12,
    minHeight: 92,
    justifyContent: 'space-between',
    ...LAYOUT.cardElevation,
  },
  input: {
    fontSize: 16.5,
    color: COLORS.textPrimary,
    minHeight: 48,
    maxHeight: 130,
    paddingHorizontal: 8,
    paddingTop: 4,
    paddingBottom: 6,
    textAlignVertical: 'top',
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 2,
    paddingTop: 4,
  },
  circleBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.surfaceSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtn: {
    backgroundColor: COLORS.accentDark,
  },
  stopIcon: {
    width: 13,
    height: 13,
    borderRadius: 2,
    backgroundColor: COLORS.white,
  },
  pillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: LAYOUT.radiusFull,
    backgroundColor: COLORS.surfaceSoft,
  },
  pillText: {
    fontSize: 13,
    fontWeight: '500',
    color: COLORS.textPrimary,
  },
  spacer: {
    flex: 1,
  },
  subToolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 8,
    paddingHorizontal: 4,
  },
  subPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
    paddingHorizontal: 12,
    borderRadius: LAYOUT.radiusFull,
    backgroundColor: 'transparent',
  },
  subPillActive: {
    backgroundColor: COLORS.surfaceSoft,
  },
  subPillText: {
    fontSize: 12,
    fontWeight: '500',
    color: COLORS.textSecondary,
    maxWidth: 140,
  },

  // Modal styles
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.35)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: 16,
    paddingBottom: 30,
    paddingHorizontal: 18,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    maxHeight: '70%',
    ...LAYOUT.modalElevation,
  },
  modelSheet: {
    backgroundColor: COLORS.panelBg,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    overflow: 'hidden',
    paddingTop: 0,
    paddingBottom: 0,
    paddingHorizontal: 0,
    maxHeight: '90%',
  },
  modalScrollView: {
    flexGrow: 0,
    flexShrink: 1,
  },
  modalScrollContent: {
    paddingBottom: 4,
  },
  modalContent: {
    gap: 8,
  },
  modalHeaderTitle: {
    fontSize: 14.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginBottom: 8,
  },
  modalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: LAYOUT.radiusMd,
    backgroundColor: COLORS.panelBg,
  },
  modalRowSelected: {
    backgroundColor: COLORS.surfaceSoft,
    borderColor: COLORS.border,
    borderWidth: 1,
  },
  modalRowInfo: {
    flex: 1,
    gap: 2,
    marginRight: 8,
  },
  modalRowText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  modalRowSub: {
    fontSize: 11.5,
    color: COLORS.textSecondary,
  },
  modalBadgeText: {
    fontSize: 10.5,
    fontWeight: '600',
    color: COLORS.primary,
    marginTop: 1,
  },
  pluginQuickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  activeStatus: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.success,
  },
  inactiveStatus: {
    fontSize: 11,
    fontWeight: '500',
    color: COLORS.textMuted,
  },

});
