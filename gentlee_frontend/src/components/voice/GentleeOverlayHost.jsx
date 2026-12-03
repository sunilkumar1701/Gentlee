/**
 * GentleeOverlayHost.jsx
 *
 * Central overlay coordinator managing the three overlay experiences:
 * 1. GentleeVoiceOverlay (Selector with "Gentlee" text at the bottom)
 * 2. GentleeBottomOverlay (Assistant orb experience from GentleeBottomOverlay.js)
 * 3. GentleeChatSheet (Agent chat sheet experience)
 *
 * Enforces single active-overlay state ('none' | 'gentlee' | 'assistant' | 'agent'),
 * ensuring that all overlays are presented at the bottom like Google Assistant,
 * outside touches pass through directly to background apps, and closing reveals
 * the underlying screen.
 */

import React, { useEffect, useCallback, useState } from 'react';
import { View, StyleSheet, NativeModules, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import GentleeVoiceOverlay from './GentleeVoiceOverlay';
import GentleeBottomOverlay from './GentleeBottomOverlay';
import GentleeChatSheet from '../chat/GentleeChatSheet';
import { OVERLAY_MODE } from '../../constants/overlay';
import useVoiceAssistant from '../../hooks/useVoiceAssistant';

const { GentleeVoiceAssistant } = NativeModules;

export default function GentleeOverlayHost({
  activeOverlay: activeOverlayProp,
  onClose: onCloseProp,
  onSelectAssistant: onSelectAssistantProp,
  onSelectAgent: onSelectAgentProp,
  onPick,
  onMuteChange,
  onSend,
  onStop,
  messages,
  floating = false,
  startInBubble = false,
  bottomInset: customBottomInset,
  topInset: customTopInset,
}) {
  const insets = useSafeAreaInsets();
  const voice = useVoiceAssistant();
  const [transcript, setTranscript] = useState(null);
  const clearTranscript = useCallback(() => setTranscript(null), []);

  // Use props if provided, otherwise fallback to VoiceContext
  const currentOverlay =
    activeOverlayProp !== undefined ? activeOverlayProp : voice?.activeOverlay || OVERLAY_MODE.NONE;

  // Sync window height with native Assistant Overlay Activity
  useEffect(() => {
    if (!floating || Platform.OS !== 'android' || !GentleeVoiceAssistant?.setOverlayHeight) return;
    if (currentOverlay === OVERLAY_MODE.GENTLEE) {
      GentleeVoiceAssistant.setOverlayHeight(230);
    } else if (currentOverlay === OVERLAY_MODE.ASSISTANT) {
      GentleeVoiceAssistant.setOverlayHeight(140);
    }
  }, [currentOverlay, floating]);

  const handleClose = useCallback(() => {
    if (onCloseProp) {
      onCloseProp();
    } else if (voice?.closeVoice) {
      voice.closeVoice();
    }
  }, [onCloseProp, voice]);

  const handleSelectAssistant = useCallback(() => {
    if (onSelectAssistantProp) {
      onSelectAssistantProp();
    } else if (voice?.openAssistant) {
      voice.openAssistant();
    } else if (voice?.setActiveOverlay) {
      voice.setActiveOverlay(OVERLAY_MODE.ASSISTANT);
    }
  }, [onSelectAssistantProp, voice]);

  const handleSelectAgent = useCallback(() => {
    if (onSelectAgentProp) {
      onSelectAgentProp();
    } else if (voice?.openAgent) {
      voice.openAgent();
    } else if (voice?.setActiveOverlay) {
      voice.setActiveOverlay(OVERLAY_MODE.AGENT);
    }
  }, [onSelectAgentProp, voice]);

  const handlePick = useCallback(
    (id) => {
      if (onPick) {
        onPick(id);
      }
      if (id === 'text') {
        handleSelectAgent();
      }
    },
    [onPick, handleSelectAgent]
  );

  if (currentOverlay === OVERLAY_MODE.NONE) {
    return null;
  }

  const bottomInset = customBottomInset !== undefined ? customBottomInset : insets.bottom || 12;
  const topInset = customTopInset !== undefined ? customTopInset : insets.top || 40;

  return (
    <View pointerEvents="box-none" style={styles.hostRoot}>
      {/* 1. Selector Overlay: "Gentlee" text at the bottom */}
      {currentOverlay === OVERLAY_MODE.GENTLEE && (
        <GentleeVoiceOverlay
          visible={true}
          onClose={handleClose}
          onSelectAssistant={handleSelectAssistant}
          onSelectAgent={handleSelectAgent}
        />
      )}

      {/* 2. Assistant Voice Overlay: GentleeBottomOverlay */}
      {currentOverlay === OVERLAY_MODE.ASSISTANT && (
        <GentleeBottomOverlay
          visible={true}
          floating={floating}
          onClose={handleClose}
          onPick={handlePick}
          onMuteChange={onMuteChange}
          onTranscript={text => {
            setTranscript(text);
            handleSelectAgent();
          }}
        />
      )}

      {/* 3. Agent Chat Sheet Overlay */}
      {currentOverlay === OVERLAY_MODE.AGENT && (
        <GentleeChatSheet
          floating={floating}
          startInBubble={startInBubble}
          transcript={transcript}
          onTranscriptConsumed={clearTranscript}
          onClose={handleClose}
          onSend={onSend}
          onStop={onStop}
          messages={messages}
          bottomInset={bottomInset}
          topInset={topInset}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  hostRoot: {
    width: '100%',
    height: '100%',
    justifyContent: 'flex-end',
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 1000,
    elevation: 20,
  },
});
