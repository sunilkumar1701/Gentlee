import React, { useEffect, useRef, useState } from 'react';
import { Clipboard, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Icon from '../common/Icon';
import COLORS from '../../constants/colors';
import { formatMessageTimestamp } from './messageTimestamp';

export function copyMessage(content) {
  // The raw message retains Markdown, indentation, code fences, and line breaks.
  Clipboard.setString(content || '');
}

function Action({ name, label, onPress, selected }) {
  return <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: !!selected }} style={styles.action}>
    <Icon name={name} size={19} color={selected ? COLORS.primary : COLORS.textSecondary} style={selected ? { fill: COLORS.primary } : undefined} />
  </Pressable>;
}

export function ResponseActions({ message, rating, onRate, onSpeak, onNotice, onOpenMenu }) {
  const moreRef = useRef(null);
  return <View style={styles.actionsWrap}>
    <View style={styles.actions}>
      <Action name="copy" label="Copy response" onPress={() => { copyMessage(message.content); onNotice('Copied to clipboard'); }} />
      <Action name="thumbs-up" label="Good response" selected={rating === 'up'} onPress={() => onRate(message.id, 'up')} />
      <Action name="thumbs-down" label="Poor response" selected={rating === 'down'} onPress={() => onRate(message.id, 'down')} />
      <Action name="speaker" label="Open audio player" onPress={() => onSpeak(message)} />
      <Pressable ref={moreRef} onPress={() => moreRef.current?.measureInWindow((x, y, width, height) => onOpenMenu(message, { x, y, width, height }))} accessibilityRole="button" accessibilityLabel="Response options" style={styles.action}>
        <Icon name="more-vertical" size={19} color={COLORS.textSecondary} />
      </Pressable>
    </View>
  </View>;
}

function MenuItem({ icon, label, onPress }) {
  return <Pressable onPress={onPress} accessibilityRole="button" style={styles.menuItem}>
    <Icon name={icon} size={18} color={COLORS.textPrimary} />
    <Text style={styles.menuText}>{label}</Text>
  </Pressable>;
}

export function RequestActions({ message, onEdit, onClose, onNotice }) {
  return <View>
    <Text style={styles.time}>{formatMessageTimestamp(message.timestamp)}</Text>
    <MenuItem icon="copy" label="Copy" onPress={() => { copyMessage(message.content); onNotice('Copied to clipboard'); onClose(); }} />
    <MenuItem icon="edit" label="Edit" onPress={() => { onClose(); onEdit(message); }} />
  </View>;
}

function ResponseMenu({ message, onClose, onNotice }) {
  return <View>
    <Text style={styles.time}>{formatMessageTimestamp(message.timestamp)}</Text>
    <MenuItem icon="branch" label="Branch in new chat" onPress={() => { onClose(); onNotice('Branch in new chat is coming soon'); }} />
    <MenuItem icon="retry" label="Retry" onPress={() => { onClose(); onNotice('Retry is coming soon'); }} />
  </View>;
}

// Measure both the anchor and the modal in window coordinates, then convert to
// modal-local coordinates. The menu never contributes to ScrollView layout.
export function AnchoredMessageMenu({ menu, onClose, onEdit, onNotice }) {
  const backdropRef = useRef(null);
  const [viewport, setViewport] = useState(null);
  useEffect(() => { if (!menu) setViewport(null); }, [menu]);
  const measureViewport = () => requestAnimationFrame(() => backdropRef.current?.measureInWindow(
    (x, y, width, height) => setViewport({ x, y, width, height }),
  ));
  const width = menu?.type === 'request' ? 186 : 226;
  const height = menu?.type === 'request' ? 132 : 148;
  const anchor = menu?.anchor;
  const left = viewport && anchor ? Math.max(12, Math.min(anchor.x + anchor.width - viewport.x - width, viewport.width - width - 12)) : 12;
  const below = viewport && anchor ? anchor.y + anchor.height - viewport.y + 6 : 12;
  const above = viewport && anchor ? anchor.y - viewport.y - height - 6 : 12;
  const top = viewport ? Math.max(12, Math.min(below + height <= viewport.height - 12 ? below : above, viewport.height - height - 12)) : 12;
  return <Modal visible={!!menu} transparent statusBarTranslucent animationType="none" onRequestClose={onClose}>
    <View ref={backdropRef} onLayout={measureViewport} style={styles.overlay}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close message options" />
      {menu && viewport && <View style={[styles.menu, { width, left, top }]}>
        {menu.type === 'request'
          ? <RequestActions message={menu.message} onEdit={onEdit} onClose={onClose} onNotice={onNotice} />
          : <ResponseMenu message={menu.message} onClose={onClose} onNotice={onNotice} />}
      </View>}
    </View>
  </Modal>;
}

export function AudioRunner({ message, paused, onToggle, onClose }) {
  const [elapsedMs, setElapsedMs] = useState(0);
  const content = message?.content || '';
  const durationMs = Math.min(120000, Math.max(6000, content.trim().split(/\s+/).length * 420));
  const bars = React.useMemo(() => {
    const characters = Array.from(content);
    return Array.from({ length: 44 }, (_, index) => {
      const code = characters.length ? characters[(index * 7) % characters.length].codePointAt(0) : 0;
      return 5 + ((code * (index + 3) + index * 11) % 24);
    });
  }, [content]);
  useEffect(() => { setElapsedMs(0); }, [message?.id, content]);
  const finished = elapsedMs >= durationMs;
  useEffect(() => {
    if (!message || paused || finished) return undefined;
    const interval = setInterval(() => setElapsedMs(value => Math.min(durationMs, value + 160)), 160);
    return () => clearInterval(interval);
  }, [message?.id, paused, finished, durationMs]);
  if (!message) return null;
  const play = () => {
    if (finished) {
      setElapsedMs(0);
      onToggle(false);
    } else {
      onToggle(!paused);
    }
  };
  const seconds = Math.floor(elapsedMs / 1000);
  const time = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  const progress = elapsedMs / durationMs;
  return <View style={styles.runner}>
    <Pressable onPress={play} accessibilityRole="button" accessibilityLabel={paused || finished ? 'Play preview' : 'Pause preview'} style={[styles.runnerButton, styles.playButton]}>
      <Icon name={paused || finished ? 'play' : 'pause'} size={19} color={COLORS.white} />
    </Pressable>
    <Text style={styles.runnerTime}>{time}</Text>
    <View style={styles.waveform} accessibilityLabel={`Response preview, ${paused ? 'paused' : finished ? 'finished' : 'playing'}`}>
      {bars.map((baseHeight, index) => {
        const reached = index / bars.length <= progress;
        const pulse = !paused && !finished && reached ? Math.sin(elapsedMs / 180 + index * 0.7) * 3 : 0;
        return <View key={index} style={[styles.waveBar, {
          height: Math.max(4, baseHeight + pulse),
          backgroundColor: reached ? COLORS.primary : COLORS.borderDark,
        }]} />;
      })}
    </View>
    <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close audio player" style={styles.runnerButton}>
      <Icon name="close" size={20} color={COLORS.textSecondary} />
    </Pressable>
  </View>;
}

export function MessageNotice({ text, onClose }) {
  if (!text) return null;
  return <View style={styles.notice} accessibilityLiveRegion="polite">
    <Text style={styles.noticeText}>{text}</Text>
    <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Dismiss notification"><Icon name="close" size={17} color={COLORS.textSecondary} /></Pressable>
  </View>;
}

const styles = StyleSheet.create({
  actionsWrap: { alignSelf: 'flex-start', marginTop: 3 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  action: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  overlay: { flex: 1 },
  menu: { position: 'absolute', backgroundColor: COLORS.surface, borderColor: COLORS.border, borderWidth: 1, borderRadius: 16, padding: 8, elevation: 5 },
  time: { color: COLORS.textMuted, fontSize: 12, paddingHorizontal: 10, paddingVertical: 9 },
  menuItem: { minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 10 },
  menuText: { color: COLORS.textPrimary, fontSize: 14 },
  runner: { position: 'absolute', top: 8, left: 12, right: 12, zIndex: 20, flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, backgroundColor: COLORS.surfaceSoft, borderColor: COLORS.border, borderWidth: 1, borderRadius: 18, elevation: 8 },
  runnerButton: { width: 34, height: 38, alignItems: 'center', justifyContent: 'center' },
  playButton: { backgroundColor: COLORS.primary, borderRadius: 19 },
  runnerTime: { color: COLORS.textPrimary, fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
  waveform: { flex: 1, height: 38, flexDirection: 'row', alignItems: 'center', gap: 1, overflow: 'hidden' },
  waveBar: { flex: 1, minWidth: 1, borderRadius: 2 },
  notice: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginHorizontal: 16, marginBottom: 6, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: COLORS.surfaceSoft, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border },
  noticeText: { flex: 1, color: COLORS.textPrimary, fontSize: 13 },
});
