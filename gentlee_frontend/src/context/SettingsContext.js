/**
 * SettingsContext.js
 *
 * Global context for Gentlee's two independent settings:
 *   1. Companion Mode  — 'gentle' (respond only) | 'agent' (respond + actions)
 *   2. Intelligence Mode — 'auto' | 'flash' | 'deepmind' | temporary 'qwen25_trial'
 *
 * Persists both selections to AsyncStorage and restores them on mount.
 * Provides action-permission helpers consumed by the dispatch layer.
 */

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

// ─── Storage keys ────────────────────────────────────────────────────────────
const COMPANION_MODE_KEY = '@gentlee/companion_mode';
const INTELLIGENCE_MODE_KEY = '@gentlee/intelligence_mode';

// ─── Valid IDs ───────────────────────────────────────────────────────────────
export const COMPANION_MODES = {
  GENTLE: 'gentle',
  AGENT: 'agent',
};

export const INTELLIGENCE_MODES = {
  AUTO: 'auto',
  FLASH: 'flash',
  DEEPMIND: 'deepmind',
  QWEN25_TRIAL: 'qwen25_trial',
};

// ─── Defaults ────────────────────────────────────────────────────────────────
const DEFAULT_COMPANION = COMPANION_MODES.GENTLE;
const DEFAULT_INTELLIGENCE = INTELLIGENCE_MODES.AUTO;

// ─── Context ─────────────────────────────────────────────────────────────────
const SettingsContext = createContext(null);

export function SettingsProvider({ children }) {
  const [companionMode, setCompanionModeState] = useState(DEFAULT_COMPANION);
  const [intelligenceMode, setIntelligenceModeState] = useState(DEFAULT_INTELLIGENCE);
  const [loaded, setLoaded] = useState(false);

  // ── Restore persisted values on mount ────────────────────────────────────
  useEffect(() => {
    (async () => {
      try {
        const [storedCompanion, storedIntelligence] = await Promise.all([
          AsyncStorage.getItem(COMPANION_MODE_KEY),
          AsyncStorage.getItem(INTELLIGENCE_MODE_KEY),
        ]);

        if (
          storedCompanion &&
          Object.values(COMPANION_MODES).includes(storedCompanion)
        ) {
          setCompanionModeState(storedCompanion);
        }

        if (
          storedIntelligence &&
          Object.values(INTELLIGENCE_MODES).includes(storedIntelligence)
        ) {
          setIntelligenceModeState(storedIntelligence);
        }
      } catch (_) {
        // AsyncStorage unavailable — keep defaults
      } finally {
        setLoaded(true);
      }
    })();
  }, []);

  // ── Setters that also persist ────────────────────────────────────────────
  const setCompanionMode = useCallback(async (mode) => {
    if (!Object.values(COMPANION_MODES).includes(mode)) return;
    setCompanionModeState(mode);
    try {
      await AsyncStorage.setItem(COMPANION_MODE_KEY, mode);
    } catch (_) {}
  }, []);

  const setIntelligenceMode = useCallback(async (mode) => {
    if (!Object.values(INTELLIGENCE_MODES).includes(mode)) return;
    setIntelligenceModeState(mode);
    try {
      await AsyncStorage.setItem(INTELLIGENCE_MODE_KEY, mode);
    } catch (_) {}
  }, []);

  // ── Action-permission helper ─────────────────────────────────────────────
  // Returns true only when companionMode === 'agent'.
  // This is the single gate that every action/tool dispatch MUST check.
  const isActionAllowed = useMemo(
    () => companionMode === COMPANION_MODES.AGENT,
    [companionMode],
  );

  const value = useMemo(
    () => ({
      companionMode,
      setCompanionMode,
      intelligenceMode,
      setIntelligenceMode,
      isActionAllowed,
      loaded,
    }),
    [
      companionMode,
      setCompanionMode,
      intelligenceMode,
      setIntelligenceMode,
      isActionAllowed,
      loaded,
    ],
  );

  return (
    <SettingsContext.Provider value={value}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) {
    throw new Error('useSettings must be used within a SettingsProvider');
  }
  return ctx;
}
