/**
 * SettingsContext.js
 *
 * Global context for Gentlee's companion setting:
 *   1. Companion Mode  — 'gentle' (respond only) | 'agent' (respond + actions)
 *
 * The obsolete reasoning-model preference is removed idempotently on mount.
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

// ─── Context ─────────────────────────────────────────────────────────────────
const SettingsContext = createContext(null);

export function SettingsProvider({ children }) {
  const [companionMode, setCompanionModeState] = useState(DEFAULT_COMPANION);
  const [loaded, setLoaded] = useState(false);

  // ── Restore persisted values on mount ────────────────────────────────────
  useEffect(() => {
    (async () => {
      try {
        const storedCompanion = await AsyncStorage.getItem(COMPANION_MODE_KEY);

        if (
          storedCompanion &&
          Object.values(COMPANION_MODES).includes(storedCompanion)
        ) {
          setCompanionModeState(storedCompanion);
        }

        await AsyncStorage.removeItem(INTELLIGENCE_MODE_KEY);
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
      isActionAllowed,
      loaded,
    }),
    [
      companionMode,
      setCompanionMode,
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
