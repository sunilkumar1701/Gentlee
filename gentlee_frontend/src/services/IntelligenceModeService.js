/**
 * IntelligenceModeService.js
 *
 * Central model-selection service for Intelligence Mode.
 *
 * IMPORTANT — Honest disclosure:
 *   Gentlee does NOT currently have a local LLM inference engine.
 *   All responses are demo/simulated. This service structures the
 *   selection logic, capability checks, and status reporting so that
 *   when a real on-device inference runtime is integrated, the UI
 *   and persistence layer are already in place.
 *
 * The three modes (auto / flash / deepmind) represent *intended*
 * model profiles. Until actual models are downloaded and loaded,
 * each mode resolves to the same simulated backend.
 */

import { INTELLIGENCE_MODES } from '../context/SettingsContext';

// ─── Mode metadata ───────────────────────────────────────────────────────────

const MODE_INFO = {
  [INTELLIGENCE_MODES.AUTO]: {
    id: 'auto',
    title: 'Gentlee Smart (Auto)',
    subtitle: 'Adapts to your device\'s capabilities',
    badge: 'Recommended',
    badgeColor: '#2B6CB0',
  },
  [INTELLIGENCE_MODES.FLASH]: {
    id: 'flash',
    title: 'Gentlee Flash',
    subtitle: 'Faster replies · Lower CPU and RAM usage',
    badge: 'Fast',
    badgeColor: '#0D9488',
  },
  [INTELLIGENCE_MODES.DEEPMIND]: {
    id: 'deepmind',
    title: 'Gentlee DeepMind',
    subtitle: 'Higher-quality replies · More CPU and RAM usage',
    badge: 'High Quality',
    badgeColor: '#7C3AED',
  },
};

/**
 * Returns display metadata for a given intelligence mode.
 * @param {string} modeId
 * @returns {{ id: string, title: string, subtitle: string, badge: string, badgeColor: string }}
 */
export function intelligenceModeInfo(modeId) {
  return MODE_INFO[modeId] || MODE_INFO[INTELLIGENCE_MODES.AUTO];
}

/**
 * Returns all mode entries in display order.
 * @returns {Array<{ id: string, title: string, subtitle: string, badge: string, badgeColor: string }>}
 */
export function allIntelligenceModes() {
  return [
    MODE_INFO[INTELLIGENCE_MODES.AUTO],
    MODE_INFO[INTELLIGENCE_MODES.FLASH],
    MODE_INFO[INTELLIGENCE_MODES.DEEPMIND],
  ];
}

// ─── Availability / Capability checks ────────────────────────────────────────

/**
 * Checks whether a mode's model is actually available on this device.
 *
 * CURRENT STATUS: No local models are bundled or downloadable yet.
 * All modes return { available: false, reason: '…' }.
 *
 * When a real inference runtime is integrated, this function should
 * inspect CPU ABI, free RAM, internal storage, and downloaded model files.
 *
 * @param {string} modeId
 * @returns {{ available: boolean, reason: string | null, resolvedModel: string | null }}
 */
export function checkModeAvailability(modeId) {
  // Honest: no local models exist yet.
  // The UI will still let users select a mode and persist the preference,
  // but the simulated demo backend is used regardless.
  return {
    available: false,
    reason:
      'On-device AI models are not yet installed. ' +
      'All responses currently use the built-in demo engine. ' +
      'Model downloads and local inference will be available in a future update.',
    resolvedModel: null,
  };
}

/**
 * The on-device resource disclaimer text shown below the mode options.
 */
export const DEVICE_RESOURCE_NOTE =
  'On-device AI: These models use your phone\'s CPU and RAM while running ' +
  'and may use internal storage for model files. Higher-quality models can be ' +
  'slower, use more memory, and increase battery consumption or heat. ' +
  'Choose a mode that suits your device.';
