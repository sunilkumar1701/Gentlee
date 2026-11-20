import React, { useState, useCallback, useEffect } from 'react';
import { DeviceEventEmitter, NativeModules } from 'react-native';
import SplashScreen from '../screens/Splash/SplashScreen';
import LoginScreen from '../screens/Auth/LoginScreen';
import MainScreen from '../screens/Main/MainScreen';
import { VoiceProvider } from '../context/VoiceContext';
import { SettingsProvider } from '../context/SettingsContext';
import {
  clearConversationHandoff,
  loadConversationHandoff,
} from '../services/FloatingConversationStorage';

const { GentleeVoiceAssistant } = NativeModules;

/**
 * RootNavigator — Controls root application flow:
 * 1. SplashScreen (Preserving exact 5-phase animation, terms checkboxes, Continue button)
 * 2. MainScreen (Gentlee Companion workspace: Header, HistoryDrawer, Welcome/QuickActions, ConversationView, ChatComposer, Subpages)
 * 3. LoginScreen (Gentlee Auth flow)
 *
 * SettingsProvider wraps everything so Companion Mode & Intelligence Mode
 * are available globally and persist across restarts.
 */
function RootNavigator() {
  const [screen, setScreen] = useState('Splash');
  const [handoff, setHandoff] = useState(null);

  useEffect(() => {
    if (!GentleeVoiceAssistant?.consumePendingConversation) return;
    let mounted = true;
    let latest = 0;

    const receive = async () => {
      try {
        const id = await GentleeVoiceAssistant.consumePendingConversation();
        if (!id || !mounted) return;
        const version = ++latest;
        const conversation = await loadConversationHandoff(id);
        if (conversation?.id === id && mounted && version === latest) {
          setHandoff(conversation);
          setScreen('Main');
        }
      } catch (error) {
        console.warn('Gentlee could not open the floating conversation.', error);
      }
    };

    const subscription = DeviceEventEmitter.addListener('GentleeConversationHandoff', receive);
    receive();
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);

  const handleHandoffConsumed = useCallback(id => {
    setHandoff(current => current?.id === id ? null : current);
    clearConversationHandoff(id).catch(() => {});
  }, []);

  const handleActivationNavigate = useCallback(() => {
    setScreen('Main');
  }, []);

  return (
    <SettingsProvider>
      <VoiceProvider onActivationNavigate={handleActivationNavigate}>
        {screen === 'Splash' && (
          <SplashScreen onContinue={() => setScreen('Main')} />
        )}
        {screen === 'Login' && (
          <LoginScreen
            onLogin={() => setScreen('Main')}
            onGuestContinue={() => setScreen('Main')}
          />
        )}
        {screen === 'Main' && (
          <MainScreen
            handoff={handoff}
            onHandoffConsumed={handleHandoffConsumed}
            onSignOut={() => setScreen('Login')}
          />
        )}
      </VoiceProvider>
    </SettingsProvider>
  );
}

export default RootNavigator;
