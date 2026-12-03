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
  [INTELLIGENCE_MODES.QWEN25_TRIAL]: {
    id: 'qwen25_trial',
    title: 'Qwen2.5 Trial',
    subtitle: 'Temporary local model evaluation',
    badge: 'Trial',
    badgeColor: '#2B6CB0',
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
    MODE_INFO[INTELLIGENCE_MODES.QWEN25_TRIAL],
  ];
}

export const DEVICE_RESOURCE_NOTE =
  'On-device AI: These models use your phone\'s CPU and RAM while running ' +
  'and may use internal storage for model files. Higher-quality models can be ' +
  'slower, use more memory, and increase battery consumption or heat. ' +
  'Choose a mode that suits your device.';
