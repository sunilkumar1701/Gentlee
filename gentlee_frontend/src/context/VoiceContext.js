/**
 * VoiceContext.js
 *
 * Centralized state and event manager for Gentlee Voice Assistant.
 * Coordinates the two final assistant launch methods:
 *   1. Quick Settings Tile ("Gentlee Assistant")
 *   2. Launcher App Shortcut ("Open Voice Assistant")
 *
 * Provides single source of truth across all screens and handles:
 * - Single-use launcher shortcut consumption
 * - Modal visibility, source tracking, and mic permissions
 */

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
} from 'react';
import {
  NativeModules,
  DeviceEventEmitter,
  PermissionsAndroid,
  Platform,
  Alert,
} from 'react-native';
import { OVERLAY_MODE } from '../constants';

const VoiceContext = createContext(null);

const { GentleeVoiceAssistant } = NativeModules;
const nativeBridge =
  Platform.OS === 'android' && GentleeVoiceAssistant
    ? GentleeVoiceAssistant
    : null;

export function VoiceProvider({
  children,
  onActivationNavigate,
  initialOverlay = OVERLAY_MODE.NONE,
  listenForNativeActivation = true,
}) {
  const [activeOverlay, setActiveOverlayState] = useState(initialOverlay);
  const [voiceVisible, setVoiceVisible] = useState(
    initialOverlay !== OVERLAY_MODE.NONE,
  );
  const [activationSource, setActivationSource] = useState(null);
  const [micPermission, setMicPermission] = useState('unknown');

  const onNavigateRef = useRef(onActivationNavigate);
  useEffect(() => {
    onNavigateRef.current = onActivationNavigate;
  }, [onActivationNavigate]);

  const setActiveOverlay = useCallback((overlay) => {
    setActiveOverlayState(overlay);
    setVoiceVisible(overlay !== OVERLAY_MODE.NONE);
  }, []);

  // -------------------------------------------------------------------------
  // 1. The launcher shortcut is an explicit, one-time in-app action.
  // -------------------------------------------------------------------------
  useEffect(() => {
    if (!listenForNativeActivation || !nativeBridge?.consumeAssistantShortcut) return;
    let mounted = true;
    let launchVersion = 0;
    const receiveShortcut = async () => {
      const version = launchVersion;
      const requested = await nativeBridge.consumeAssistantShortcut().catch(() => false);
      if (!requested || !mounted || version !== launchVersion) return;
      setActivationSource('shortcut');
      setActiveOverlayState(OVERLAY_MODE.ASSISTANT);
      setVoiceVisible(true);
      onNavigateRef.current?.('shortcut');
    };

    const subscription = DeviceEventEmitter.addListener('GentleeAssistantShortcut', receiveShortcut);
    const mainLaunch = DeviceEventEmitter.addListener('GentleeMainAppOpened', () => {
      launchVersion += 1;
      setActivationSource(null);
      setActiveOverlay(OVERLAY_MODE.NONE);
    });
    receiveShortcut();
    return () => {
      mounted = false;
      subscription.remove();
      mainLaunch.remove();
    };
  }, [listenForNativeActivation, setActiveOverlay]);

  // -------------------------------------------------------------------------
  // 2. Microphone permission handling
  // -------------------------------------------------------------------------
  const ensureMicPermission = useCallback(async () => {
    if (Platform.OS !== 'android') return true;

    try {
      const alreadyGranted = await PermissionsAndroid.check(
        PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
      );
      if (alreadyGranted) {
        setMicPermission('granted');
        return true;
      }

      const granted = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
        {
          title: 'Microphone Permission',
          message:
            'Gentlee needs microphone access to listen to your voice and assist you.',
          buttonPositive: 'Allow',
          buttonNegative: 'Not now',
        },
      );

      if (granted === PermissionsAndroid.RESULTS.GRANTED) {
        setMicPermission('granted');
        return true;
      } else if (granted === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN) {
        setMicPermission('blocked');
        Alert.alert(
          'Microphone Permission Required',
          'Please enable microphone access for Gentlee in Settings to talk with your assistant.',
          [
            {
              text: 'Settings',
              onPress: () => nativeBridge?.openPermissionSettings?.(),
            },
            { text: 'Cancel', style: 'cancel' },
          ],
        );
        return false;
      } else {
        setMicPermission('denied');
        return false;
      }
    } catch {
      return false;
    }
  }, []);

  const shouldRequestMic = listenForNativeActivation
    ? voiceVisible
    : activeOverlay === OVERLAY_MODE.ASSISTANT;

  useEffect(() => {
    if (shouldRequestMic) {
      ensureMicPermission();
    }
  }, [shouldRequestMic, ensureMicPermission]);

  // -------------------------------------------------------------------------
  // 3. Request adding Quick Settings Tile (Android 13+ / API 33+)
  // -------------------------------------------------------------------------
  const requestAddTile = useCallback(async () => {
    if (!nativeBridge) return { supported: false, status: 'unsupported' };
    try {
      return await nativeBridge.requestAddQuickSettingsTile();
    } catch (e) {
      return { supported: false, status: 'error', reason: e.message };
    }
  }, []);

  // -------------------------------------------------------------------------
  // 4. Open / Close controls
  // -------------------------------------------------------------------------
  const openVoice = useCallback((source = 'in_app') => {
    setActivationSource(source);
    setActiveOverlayState(OVERLAY_MODE.GENTLEE);
    setVoiceVisible(true);
  }, []);

  const openAssistant = useCallback(() => {
    setActiveOverlayState(OVERLAY_MODE.ASSISTANT);
    setVoiceVisible(true);
  }, []);

  const openAgent = useCallback(() => {
    setActiveOverlayState(OVERLAY_MODE.AGENT);
    setVoiceVisible(true);
  }, []);

  const closeVoice = useCallback(() => {
    setActiveOverlayState(OVERLAY_MODE.NONE);
    setVoiceVisible(false);
    setActivationSource(null);
  }, []);

  const value = {
    voiceVisible,
    activeOverlay,
    setActiveOverlay,
    activationSource,
    micPermission,
    openVoice,
    openAssistant,
    openAgent,
    closeVoice,
    requestAddTile,
    ensureMicPermission,
  };

  return (
    <VoiceContext.Provider value={value}>
      {children}
    </VoiceContext.Provider>
  );
}

export function useVoiceContext() {
  const context = useContext(VoiceContext);
  if (!context) {
    throw new Error('useVoiceContext must be used within a VoiceProvider');
  }
  return context;
}

