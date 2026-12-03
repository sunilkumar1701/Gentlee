/**
 * AssistantOverlayApp.jsx
 *
 * Dedicated root component for GentleeAssistantOverlayActivity.
 * Registered in AppRegistry as "GentleeAssistantOverlay".
 *
 * Runs as a transparent assistant overlay directly above the user's previous app
 * (e.g. Chrome, WhatsApp, or Home launcher), without launching Gentlee's normal
 * home screen or splash screen.
 */

import React, { useCallback, useEffect } from 'react';
import {
  View,
  StyleSheet,
  NativeModules,
  BackHandler,
  StatusBar,
} from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import GentleeOverlayHost from './GentleeOverlayHost';
import { VoiceProvider, useVoiceContext } from '../../context/VoiceContext';
import { SettingsProvider } from '../../context/SettingsContext';
import { OVERLAY_MODE } from '../../constants/overlay';

const { GentleeVoiceAssistant } = NativeModules;

export default function AssistantOverlayApp({ startInBubble = false, startInChat = false }) {
  return (
    <SafeAreaProvider>
      <SettingsProvider>
        <VoiceProvider
          initialOverlay={startInBubble || startInChat ? OVERLAY_MODE.AGENT : OVERLAY_MODE.GENTLEE}
          listenForNativeActivation={false}
        >
          <AssistantOverlay startInBubble={startInBubble} />
        </VoiceProvider>
      </SettingsProvider>
    </SafeAreaProvider>
  );
}

function AssistantOverlay({ startInBubble }) {
  const { closeVoice } = useVoiceContext();

  const handleClose = useCallback(() => {
    closeVoice();
    // Allow the exit animation to complete before finishing native activity
    setTimeout(() => {
      GentleeVoiceAssistant?.dismissOverlay?.();
    }, 240);
  }, [closeVoice]);

  useEffect(() => {
    const backSub = BackHandler.addEventListener('hardwareBackPress', () => {
      handleClose();
      return true;
    });
    return () => backSub.remove();
  }, [handleClose]);

  return (
    <View style={styles.container}>
      <StatusBar
        translucent
        backgroundColor="transparent"
        barStyle="dark-content"
      />
      <GentleeOverlayHost floating startInBubble={startInBubble} onClose={handleClose} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    width: '100%',
    height: '100%',
    justifyContent: 'flex-end',
    backgroundColor: 'transparent',
  },
});

