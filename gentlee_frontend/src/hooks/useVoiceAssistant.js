/**
 * useVoiceAssistant.js
 *
 * Exposes Gentlee Voice Assistant state and controls to components.
 * Consumes the central VoiceContext.
 */

import { useVoiceContext } from '../context/VoiceContext';

export default function useVoiceAssistant() {
  return useVoiceContext();
}
