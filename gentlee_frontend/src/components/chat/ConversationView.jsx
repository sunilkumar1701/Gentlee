import React, { useRef, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  Image,
  StyleSheet,
} from 'react-native';
import COLORS from '../../constants/colors';
import LAYOUT from '../../constants/layout';
import TYPOGRAPHY from '../../constants/typography';

const logoImage = require('../../../assets/images/gentlee-transparent.png');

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
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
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
export default function ConversationView({ messages = [], compact = false }) {
  const scrollRef = useRef(null);
  const followTail = useRef(true);

  useEffect(() => {
    if (!compact && scrollRef.current) {
      scrollRef.current.scrollToEnd({ animated: true });
    }
  }, [compact, messages]);

  if (!messages || messages.length === 0) {
    return null;
  }

  return (
    <ScrollView
      ref={scrollRef}
      style={styles.container}
      contentContainerStyle={[styles.contentContainer, compact && styles.compactContent]}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps={compact ? 'handled' : undefined}
      scrollEventThrottle={compact ? 32 : undefined}
      onScroll={compact ? event => {
        const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
        if (layoutMeasurement.height > 0) {
          followTail.current = contentSize.height - contentOffset.y - layoutMeasurement.height < 56;
        }
      } : undefined}
      onContentSizeChange={compact ? () => {
        if (followTail.current) scrollRef.current?.scrollToEnd({ animated: false });
      } : undefined}
    >
      {messages.map(msg => {
        const isUser = msg.role === 'user';

        if (isUser) {
          return (
            <View key={msg.id} style={styles.userRow}>
              <View style={styles.userBubble}>
                <Text style={styles.userText}>{msg.content}</Text>
              </View>
              <View style={styles.userAvatar}>
                <Text style={styles.userAvatarText}>S</Text>
              </View>
            </View>
          );
        }

        return (
          <View key={msg.id} style={styles.assistantRow}>
            <View style={styles.assistantAvatar}>
              <Image
                source={logoImage}
                style={styles.mascotThumb}
                resizeMode="contain"
              />
            </View>
            <View style={styles.assistantBubble}>
              {msg.content ? (
                <FormattedAssistantText content={msg.content} />
              ) : (
                <View style={styles.typingIndicator}>
                  <View style={[styles.typingDot, styles.dot1]} />
                  <View style={[styles.typingDot, styles.dot2]} />
                  <View style={[styles.typingDot, styles.dot3]} />
                </View>
              )}
            </View>
          </View>
        );
      })}
    </ScrollView>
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
  userBubble: {
    maxWidth: '82%',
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
    maxWidth: '85%',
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

