import React, { useRef, useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  Image,
  StyleSheet,
  Pressable,
  NativeModules,
} from 'react-native';
import { AnchoredMessageMenu, AudioRunner, MessageNotice, ResponseActions } from './MessageActions';
import COLORS from '../../constants/colors';
import LAYOUT from '../../constants/layout';
import TYPOGRAPHY from '../../constants/typography';

const logoImage = require('../../../assets/images/gentlee-transparent.png');
const { GentleeVoiceAssistant } = NativeModules;

/**
 * Formats multi-paragraph assistant messages with support for bold headers and list items.
 */
function FormattedAssistantText({ content }) {
  if (!content) return null;

  const blocks = content.split('\n\n');

  return (
    <View style={styles.assistantBlocks}>
      {blocks.map((block, bIdx) => {
        const lines = block.split('\n');

        // Check if block has multiple lines (e.g. list items)
        const isList = lines.length > 1 && lines.every(l => /^\d+\.\s/.test(l.trim()));
        if (isList) {
          return (
            <View key={bIdx} style={styles.listBlock}>
              {lines.map((line, lIdx) => {
                const match = line.match(/^(\d+\.)\s*(.*)/);
                const num = match ? match[1] : '•';
                const text = match ? match[2] : line;
                return (
                  <View key={lIdx} style={styles.listItem}>
                    <Text style={styles.listBullet}>{num}</Text>
                    <Text style={styles.listText}>
                      {renderInlineFormatted(text)}
                    </Text>
                  </View>
                );
              })}
            </View>
          );
        }

        // Check if first line is a header ending with ':'
        if (lines.length > 1 && lines[0].endsWith(':')) {
          const header = lines[0];
          const remaining = lines.slice(1);
          return (
            <View key={bIdx} style={styles.sectionBlock}>
              <Text style={styles.sectionHeader}>{header}</Text>
              {remaining.map((line, lIdx) => (
                <Text key={lIdx} style={styles.sectionItem}>
                  {renderInlineFormatted(line)}
                </Text>
              ))}
            </View>
          );
        }

        return (
          <Text key={bIdx} style={styles.paragraph}>
            {renderInlineFormatted(block)}
          </Text>
        );
      })}
    </View>
  );
}

/**
 * Parses bold markdown fragments like "**text**" into bold Text elements.
 */
function renderInlineFormatted(text) {
  // Display-only fallback for common inline math; stored model text is untouched.
  const readable = text.replace(/\\(?:times|cdot)\b/g, '×')
    .replace(/\\div\b/g, '÷')
    .replace(/\\%/g, '%')
    .replace(/\\frac\{([0-9]+)\}\{([0-9]+)\}/g, '$1/$2')
    .replace(/\\\(/g, '').replace(/\\\)/g, '')
    .replace(/\\\[/g, '').replace(/\\\]/g, '');
  const parts = readable.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <Text key={index} style={styles.boldText}>
          {part.slice(2, -2)}
        </Text>
      );
    }
    return part;
  });
}

/**
 * Conversation View stream.
 * Renders user and assistant bubbles matching Runable Companion's layout,
 * adapted to Gentlee's calm sky-blue and soft off-white design language.
 */
export default function ConversationView({ messages = [], compact = false, onEditRequest }) {
  const scrollRef = useRef(null);
  const bubbleRefs = useRef({});
  const followTail = useRef(true);
  const [ratings, setRatings] = useState({});
  const [activeAudio, setActiveAudio] = useState(null);
  const [audioPaused, setAudioPaused] = useState(false);
  const [menu, setMenu] = useState(null);
  const [notice, setNotice] = useState('');
  useEffect(() => {
    if (!notice) return undefined;
    const timeout = setTimeout(() => setNotice(''), 3000);
    return () => clearTimeout(timeout);
  }, [notice]);
  const rate = (id, value) => {
    const next = ratings[id] === value ? null : value;
    setRatings(current => ({ ...current, [id]: next }));
    setNotice(next ? 'Thank you for your feedback!' : '');
  };
  const speak = message => {
    setActiveAudio(message);
    setAudioPaused(false);
  };
  const openRequestMenu = message => {
    if (menu?.type === 'request' && menu.message.id === message.id) return;
    bubbleRefs.current[message.id]?.measureInWindow((x, y, width, height) => {
      if (!width || !height) return;
      // Optional for older installed binaries; view haptics need no VIBRATE permission.
      try {
        Promise.resolve(GentleeVoiceAssistant?.performChatHaptic?.()).catch(() => {});
      } catch (_) { /* Haptics are optional; the menu still opens. */ }
      setMenu({ type: 'request', message, anchor: { x, y, width, height } });
    });
  };
  const openResponseMenu = (message, anchor) => {
    if (!anchor.width || !anchor.height) return;
    setMenu({ type: 'response', message, anchor });
  };
  const handleScroll = event => {
    if (menu) setMenu(null);
    if (compact) {
      const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
      if (layoutMeasurement.height > 0) {
        followTail.current = contentSize.height - contentOffset.y - layoutMeasurement.height < 56;
      }
    }
  };

  useEffect(() => {
    if (menu && !messages.some(message => message.id === menu.message.id)) setMenu(null);
  }, [menu, messages]);

  useEffect(() => {
    if (!compact && scrollRef.current) {
      scrollRef.current.scrollToEnd({ animated: true });
    }
  }, [compact, messages]);

  if (!messages || messages.length === 0) {
    return null;
  }

  return (
    <View style={styles.container}>
    <ScrollView
      ref={scrollRef}
      style={styles.container}
      contentContainerStyle={[styles.contentContainer, compact && styles.compactContent]}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps={compact ? 'handled' : undefined}
      scrollEventThrottle={compact ? 32 : undefined}
      onScroll={handleScroll}
      onContentSizeChange={compact ? () => {
        if (followTail.current) scrollRef.current?.scrollToEnd({ animated: false });
      } : undefined}
    >
      {messages.map(msg => {
        const isUser = msg.role === 'user';

        if (isUser) {
          return (
            <View key={msg.id} style={styles.userRow}>
              <View style={styles.userColumn}>
              <Pressable ref={node => { bubbleRefs.current[msg.id] = node; }} style={styles.userBubble} onLongPress={() => openRequestMenu(msg)} accessibilityRole="button" accessibilityLabel="Message. Long press for actions" accessibilityActions={[{ name: 'activate', label: 'Message actions' }]} onAccessibilityAction={() => openRequestMenu(msg)}>
                <Text style={styles.userText}>{msg.content}</Text>
              </Pressable>
              </View>
              <View style={styles.userAvatar}>
                <Text style={styles.userAvatarText}>S</Text>
              </View>
            </View>
          );
        }

        const visibleContent = msg.content || (msg.status && msg.status !== 'running'
          ? msg.notice || 'Reply ' + msg.status + '. You can retry your message.' : '');
        const actionMessage = visibleContent === msg.content ? msg : { ...msg, content: visibleContent };
        return (
          <View key={msg.id} style={styles.assistantRow}>
            <View style={styles.assistantAvatar}>
              <Image
                source={logoImage}
                style={styles.mascotThumb}
                resizeMode="contain"
              />
            </View>
            <View style={styles.assistantColumn}>
            <View style={styles.assistantBubble}>
              {msg.content ? (
                <FormattedAssistantText content={msg.content} />
              ) : msg.status && msg.status !== 'running' ? (
                <Text style={styles.paragraph}>{visibleContent}</Text>
              ) : (
                <View style={styles.typingIndicator}>
                  <View style={[styles.typingDot, styles.dot1]} />
                  <View style={[styles.typingDot, styles.dot2]} />
                  <View style={[styles.typingDot, styles.dot3]} />
                </View>
              )}
              {msg.content && msg.status && msg.status !== 'complete' && msg.status !== 'running' ? <Text>{msg.notice || msg.status}</Text> : null}
            </View>
            {msg.role === 'assistant' && !!visibleContent && msg.status !== 'running' && <ResponseActions message={actionMessage} rating={ratings[msg.id]} onRate={rate} onSpeak={speak} onNotice={setNotice} onOpenMenu={openResponseMenu} />}
            </View>
          </View>
        );
      })}
    </ScrollView>
    <AudioRunner message={activeAudio} paused={audioPaused} onToggle={setAudioPaused} onClose={() => setActiveAudio(null)} />
    <MessageNotice text={notice} onClose={() => setNotice('')} />
    <AnchoredMessageMenu menu={menu} onClose={() => setMenu(null)} onEdit={onEditRequest || (() => setNotice('Edit is unavailable here'))} onNotice={setNotice} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  contentContainer: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 24,
    gap: 16,
  },
  compactContent: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    gap: 8,
  },
  userRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'flex-start',
    gap: 8,
  },
  userColumn: { maxWidth: '82%', alignItems: 'flex-end' },
  userBubble: {
    maxWidth: '100%',
    backgroundColor: COLORS.surfaceSoft,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: LAYOUT.radiusLg,
    borderTopRightRadius: 4,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  userText: {
    fontSize: TYPOGRAPHY.chatBubbleSize,
    lineHeight: TYPOGRAPHY.chatBubbleLineHeight,
    color: COLORS.textPrimary,
  },
  userAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#8FA3B8',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  userAvatarText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.white,
  },
  assistantRow: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
    alignItems: 'flex-start',
    gap: 8,
  },
  assistantColumn: { maxWidth: '85%', alignItems: 'flex-start' },
  assistantAvatar: {
    width: 28,
    height: 28,
    borderRadius: LAYOUT.radiusSm,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  mascotThumb: {
    width: 20,
    height: 20,
  },
  assistantBubble: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: LAYOUT.radiusLg,
    borderTopLeftRadius: 4,
    paddingVertical: 12,
    paddingHorizontal: 14,
    ...LAYOUT.cardElevation,
  },
  assistantBlocks: {
    gap: 10,
  },
  paragraph: {
    fontSize: TYPOGRAPHY.chatBubbleSize,
    lineHeight: TYPOGRAPHY.chatBubbleLineHeight,
    color: COLORS.textPrimary,
  },
  boldText: {
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  listBlock: {
    gap: 6,
    marginVertical: 4,
  },
  listItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
  },
  listBullet: {
    fontSize: TYPOGRAPHY.chatBubbleSize,
    lineHeight: TYPOGRAPHY.chatBubbleLineHeight,
    fontWeight: '600',
    color: COLORS.primary,
  },
  listText: {
    flex: 1,
    fontSize: TYPOGRAPHY.chatBubbleSize,
    lineHeight: TYPOGRAPHY.chatBubbleLineHeight,
    color: COLORS.textPrimary,
  },
  sectionBlock: {
    gap: 4,
    marginVertical: 4,
  },
  sectionHeader: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginBottom: 2,
  },
  sectionItem: {
    fontSize: TYPOGRAPHY.chatBubbleSize,
    lineHeight: TYPOGRAPHY.chatBubbleLineHeight,
    color: COLORS.textSecondary,
    paddingLeft: 4,
  },
  typingIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  typingDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.primary,
    opacity: 0.7,
  },
  dot1: { opacity: 0.4 },
  dot2: { opacity: 0.7 },
  dot3: { opacity: 1 },
});

