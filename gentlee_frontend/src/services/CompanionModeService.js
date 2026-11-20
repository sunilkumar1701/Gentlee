/**
 * CompanionModeService.js
 *
 * Central action-permission gate for Companion Mode.
 *
 * Usage:
 *   import { canExecuteAction, blockedActionMessage } from '…/services/CompanionModeService';
 *   if (!canExecuteAction(companionMode)) {
 *     showMessage(blockedActionMessage());
 *     return;
 *   }
 *
 * This module enforces the Gentle / Agent policy at the real dispatch boundary.
 * It is intentionally decoupled from UI to prevent accidental bypasses.
 */

import { COMPANION_MODES } from '../context/SettingsContext';

/**
 * Returns true only when the companion mode permits executing actions
 * (tools, device integrations, external API calls, etc.).
 *
 * @param {string} currentMode  — the active companion mode ID
 * @returns {boolean}
 */
export function canExecuteAction(currentMode) {
  return currentMode === COMPANION_MODES.AGENT;
}

/**
 * Returns a user-friendly explanation when an action is blocked in Gentle mode.
 *
 * @param {string} [actionLabel]  — optional human-readable action name
 * @returns {string}
 */
export function blockedActionMessage(actionLabel) {
  const what = actionLabel ? `"${actionLabel}" ` : '';
  return (
    `The ${what}action is not available in Gentle mode, ` +
    'which is set to answers and guidance only. ' +
    'You can switch to Agent mode to enable actions with your approval.'
  );
}

/**
 * Returns the display metadata for a companion mode.
 *
 * @param {string} modeId
 * @returns {{ title: string, subtitle: string }}
 */
export function companionModeInfo(modeId) {
  switch (modeId) {
    case COMPANION_MODES.GENTLE:
      return {
        title: 'Gentle',
        subtitle: 'Answers and guidance only — no actions',
      };
    case COMPANION_MODES.AGENT:
      return {
        title: 'Agent',
        subtitle: 'Answers, plans, and actions with your approval',
      };
    default:
      return { title: modeId, subtitle: '' };
  }
}
