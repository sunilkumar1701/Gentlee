import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DeviceEventEmitter,
  Keyboard,
  NativeModules,
  PermissionsAndroid,
  Platform,
} from 'react-native';
import {
  cancelAnimation,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { createDictationMeter } from './dictationMeter';

const { GentleeVoiceAssistant } = NativeModules;
const idle = { phase: 'idle' };
let nextSessionId = 0;

export default function useOverlayDictation(enabled, onTranscript) {
  const available = Platform.OS === 'android' && !!GentleeVoiceAssistant?.startOverlayDictation;
  const [speech, setSpeech] = useState(idle);
  const [installState, setInstallState] = useState(null);
  const [modelStatus, setModelStatus] = useState(null);
  const active = useRef(null);
  const level = useSharedValue(0);

  const resetLevel = useCallback(() => {
    cancelAnimation(level);
    level.value = 0;
  }, [level]);

  const discard = useCallback(() => {
    const session = active.current;
    active.current = null;
    if (session) GentleeVoiceAssistant?.cancelOverlayDictation?.(session.id);
    resetLevel();
  }, [resetLevel]);

  const cancel = useCallback(() => {
    discard();
    setSpeech(idle);
  }, [discard]);

  useEffect(() => {
    if (!enabled || !available) {
      cancel();
      return;
    }
    const subscription = DeviceEventEmitter.addListener('GentleeOverlayDictation', event => {
      const session = active.current;
      if (!session || session.id !== event.id) return;

      switch (event.state) {
        case 'level': {
          if (session.confirmed) break;
          const amplitude = session.meter(event.rms);
          if (amplitude > 0) {
            // Some speech providers stop reporting RMS during silence.
            level.value = withSequence(
              withTiming(amplitude, { duration: 55 }),
              withDelay(110, withTiming(0, { duration: 150 })),
            );
          } else if (session.lastLevel > 0) {
            level.value = withTiming(0, { duration: 100 });
          }
          session.lastLevel = amplitude;
          break;
        }
        case 'listening':
          setSpeech({ phase: 'listening' });
          break;
        case 'transcribing':
          resetLevel();
          setSpeech({ phase: 'transcribing' });
          break;
        case 'result':
          resetLevel();
          if (session.confirmed) {
            active.current = null;
            onTranscript(event.text);
            setSpeech(idle);
          } else {
            setSpeech({ phase: 'review', transcript: event.text });
          }
          break;
        case 'error':
        case 'interrupted':
          active.current = null;
          resetLevel();
          setSpeech({
            phase: 'idle',
            notice: event.text || 'Dictation stopped. Your draft is still here.',
          });
          break;
      }
    });
    const modelSubscription = DeviceEventEmitter.addListener('GentleeSttStatus', status => {
      setModelStatus(status);
      if (status.state === 'installed') setInstallState(previous => previous ? 'installed' : null);
      if (status.state === 'failed') setInstallState(previous => previous ? 'failed' : null);
    });
    return () => {
      subscription.remove();
      modelSubscription.remove();
      discard();
    };
  }, [available, enabled, cancel, discard, level, onTranscript, resetLevel]);

  const start = async () => {
    if (!enabled || !available || active.current || installState) return;
    const session = {
      id: ++nextSessionId,
      confirmed: false,
      meter: createDictationMeter(),
      lastLevel: 0,
    };
    active.current = session;
    Keyboard.dismiss();
    const permission = PermissionsAndroid.PERMISSIONS.RECORD_AUDIO;

    try {
      const status = await GentleeVoiceAssistant.getSttModelStatus();
      if (active.current !== session) return;
      setModelStatus(status);
      if (!status.installed) {
        active.current = null;
        setInstallState(status.state === 'downloading' ? 'installing' : 'prompt');
        return;
      }
      setSpeech({ phase: 'requesting' });
      const granted = (await PermissionsAndroid.check(permission))
        ? PermissionsAndroid.RESULTS.GRANTED
        : await PermissionsAndroid.request(permission, {
            title: 'Microphone access',
            message: 'Gentlee transcribes your voice on this phone using the English speech pack.',
            buttonPositive: 'Continue',
            buttonNegative: 'Not now',
          });

      if (active.current !== session) return;
      if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
        active.current = null;
        setSpeech({
          phase: 'idle',
          notice: 'Microphone access is off. You can still type your message.',
          settings: granted === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN,
        });
        return;
      }

      setSpeech({ phase: 'starting' });
      await GentleeVoiceAssistant.startOverlayDictation(session.id);
    } catch (error) {
      if (active.current !== session) return;
      active.current = null;
      setSpeech({ phase: 'idle', notice: error?.message || 'The microphone is unavailable.' });
    }
  };

  const install = async () => {
    if (installState !== 'prompt' && installState !== 'failed') return;
    setInstallState('installing');
    try {
      const status = await GentleeVoiceAssistant.installSttModel();
      setModelStatus(status);
      setInstallState('installed');
    } catch (error) {
      setModelStatus(previous => ({...previous, error: error?.message || 'Download failed.'}));
      setInstallState('failed');
    }
  };

  const dismissInstall = () => {
    setInstallState(null);
  };

  const confirm = () => {
    const session = active.current;
    if (!session || session.confirmed) return;
    if (speech.phase === 'review') {
      active.current = null;
      onTranscript(speech.transcript);
      setSpeech(idle);
    } else if (speech.phase === 'listening') {
      session.confirmed = true;
      setSpeech({ phase: 'transcribing' });
      resetLevel();
      GentleeVoiceAssistant.finishOverlayDictation(session.id);
    }
  };

  return { ...speech, available, start, cancel, confirm, level,
    installState, modelStatus, install, dismissInstall };
}
