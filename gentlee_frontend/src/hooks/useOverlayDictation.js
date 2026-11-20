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
    return () => {
      subscription.remove();
      discard();
    };
  }, [available, enabled, cancel, discard, level, onTranscript, resetLevel]);

  const start = async () => {
    if (!enabled || !available || active.current) return;
    const session = {
      id: ++nextSessionId,
      confirmed: false,
      meter: createDictationMeter(),
      lastLevel: 0,
    };
    active.current = session;
    Keyboard.dismiss();
    setSpeech({ phase: 'requesting' });
    const permission = PermissionsAndroid.PERMISSIONS.RECORD_AUDIO;

    try {
      const granted = (await PermissionsAndroid.check(permission))
        ? PermissionsAndroid.RESULTS.GRANTED
        : await PermissionsAndroid.request(permission, {
            title: 'Microphone access',
            message: 'Gentlee uses Android’s speech service to turn speech into a draft. The service may need an internet connection.',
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

  return { ...speech, available, start, cancel, confirm, level };
}
