/**
 * overlay.js
 *
 * Centralized constants, tokens, and identifiers for Gentlee Overlays:
 * - GentleeVoiceOverlay (Selector with "Gentlee" text)
 * - VoiceOverlay (Assistant orb experience)
 * - GentleeChatSheet (Agent chat sheet experience)
 */

export const OVERLAY_MODE = {
  NONE: 'none',
  GENTLEE: 'gentlee',
  ASSISTANT: 'assistant',
  AGENT: 'agent',
};

export const OVERLAY_COLORS = {
  blue: '#A9D3FF',
  deep: '#5BA8F5',
  ink: '#16181D',
  glass: '#F4F9FF',
  glow: '#8EC5FF',
  chip: '#EAF1FB',
  ph: '#98A6B8',
  line: '#DCE6F3',
  bot: '#EAF4FF',
  white: '#FFFFFF',
  dimBackdrop: '#0B1730',
  backdropSoft: 'rgba(22, 28, 40, 0.42)',
  textMuted: '#6B7686',
};

export const OVERLAY_LAYOUT = {
  orbSize: 64,
  menuCardWidth: 232,
  menuCardHeight: 5 * 52 + 16, // 276
  composerHeight: 148,
  pillHeight: 168,
  pillCollapsedSize: 56,
  borderRadiusPill: 32,
  borderRadiusCard: 28,
};

export const OVERLAY_ANIMATION = {
  springDamping: 15,
  springStiffness: 180,
  fadeDuration: 200,
  transitionDelay: 150,
};

export default {
  MODE: OVERLAY_MODE,
  COLORS: OVERLAY_COLORS,
  LAYOUT: OVERLAY_LAYOUT,
  ANIMATION: OVERLAY_ANIMATION,
};
