import React, { useState, useCallback, useEffect, useRef } from 'react';
import {
  View,
  ScrollView,
  StyleSheet,
  Keyboard,
  Animated,
  Platform,
  StatusBar,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Header from '../../components/navigation/Header';
import MoreOptionsMenu from '../../components/navigation/MoreOptionsMenu';
import HistoryDrawer from '../../components/history/HistoryDrawer';
import WelcomeSection from '../../components/chat/WelcomeSection';
import ConversationView from '../../components/chat/ConversationView';
import ChatComposer from '../../components/chat/ChatComposer';
import GentleeOverlayHost from '../../components/voice/GentleeOverlayHost';
import useVoiceAssistant from '../../hooks/useVoiceAssistant';

import PluginsScreen from '../Plugins/PluginsScreen';
import SettingsScreen from '../Settings/SettingsScreen';
import AccountScreen from '../Account/AccountScreen';

import COLORS from '../../constants/colors';
import { sampleChatHistory } from '../../data/companionData';
import { useSettings } from '../../context/SettingsContext';
import { requestChatReply } from '../../services/ChatResponseService';

/**
 * MainScreen — Central workspace for Gentlee Companion.
 * Recreates Runable Companion's screen composition, navigation patterns,
 * typography, and card hierarchy, adapted to Gentlee's light-blue/off-white identity.
 */
export default function MainScreen({ onSignOut, handoff, onHandoffConsumed }) {
  const insets = useSafeAreaInsets();

  // Global settings
  const {
    companionMode,
    intelligenceMode,
    setCompanionMode,
    setIntelligenceMode,
    loaded: settingsLoaded,
  } = useSettings();

  // Navigation & overlay state
  const [activePage, setActivePage] = useState('home'); // 'home' | 'artifacts' | 'scheduled-tasks' | 'plugins' | 'settings' | 'account'
  const [historyOpen, setHistoryOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  // Voice assistant & overlay state (Selector -> Assistant / Agent)
  const {
    activeOverlay,
    openVoice,
    openAssistant,
    openAgent,
    closeVoice,
  } = useVoiceAssistant();

  // Active chat session & messages state
  const [chatHistory, setChatHistory] = useState(sampleChatHistory);
  const [incomingDraft, setIncomingDraft] = useState(null);
  const clearIncomingDraft = useCallback(() => setIncomingDraft(null), []);
  const [activeChatId, setActiveChatId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [placeholder, setPlaceholder] = useState('Ask Gentlee anything...');

  // Replace this conversation by ID so a retried handoff cannot duplicate its turns.
  useEffect(() => {
    if (!handoff || !settingsLoaded) return;
    const { draftText, ...snapshot } = handoff;
    const conversation = { ...snapshot, dateGroup: 'Today' };
    if (typeof draftText === 'string') setIncomingDraft(draftText);
    if (conversation.messages.length > 0) {
      setChatHistory(history => [
        conversation,
        ...history.filter(chat => chat.id !== conversation.id),
      ]);
    }
    setActiveChatId(conversation.id);
    setMessages(conversation.messages);
    setPlaceholder('Ask Gentlee anything...');
    setActivePage('home');
    setHistoryOpen(false);
    setMenuOpen(false);
    setCompanionMode(conversation.companionMode);
    setIntelligenceMode(conversation.intelligenceMode);
    closeVoice();
    onHandoffConsumed(conversation.id);
  }, [
    handoff, settingsLoaded, setCompanionMode, setIntelligenceMode,
    closeVoice, onHandoffConsumed,
  ]);

  // Start new chat session
  const handleNewChat = useCallback(() => {
    setActiveChatId(null);
    setMessages([]);
    setPlaceholder('Ask Gentlee anything...');
    setActivePage('home');
    setHistoryOpen(false);
    setMenuOpen(false);
  }, []);

  // Select a historical chat from the drawer
  const handleSelectChat = useCallback(chat => {
    setActiveChatId(chat.id);
    setMessages(chat.messages || []);
    setActivePage('home');
    setHistoryOpen(false);
    setMenuOpen(false);
  }, []);

  // Delete a chat from history
  const handleDeleteChat = useCallback(
    chatId => {
      setChatHistory(prev => prev.filter(c => c.id !== chatId));
      if (activeChatId === chatId) {
        setActiveChatId(null);
        setMessages([]);
      }
    },
    [activeChatId]
  );

  // Handle menu actions from the more-options floating popover
  const handleMenuAction = useCallback(
    actionId => {
      setMenuOpen(false);
      if (actionId === 'new-chat') {
        handleNewChat();
      } else {
        setActivePage(actionId);
      }
    },
    [handleNewChat]
  );

  // Send message handler (adds user message + generates gentle response)
  const handleSendMessage = useCallback(
    userText => {
      const trimmed = (userText || '').trim();
      if (!trimmed) return;

      const userMsgId = `user_${Date.now()}`;
      const userMessage = {
        id: userMsgId,
        role: 'user',
        content: trimmed,
        timestamp: Date.now(),
      };

      const currentChatId = activeChatId || `chat_${Date.now()}`;
      if (!activeChatId) {
        setActiveChatId(currentChatId);
      }

      const assistantMsgId = `assistant_${Date.now()}`;
      const placeholderAssistant = {
        id: assistantMsgId,
        role: 'assistant',
        content: '',
        timestamp: Date.now(),
      };

      // Add user message + assistant placeholder immediately
      const updatedMessages = [...messages, userMessage, placeholderAssistant];
      setMessages(updatedMessages);

      const finishReply = reply => {

        const finalAssistantMsg = {
          id: assistantMsgId,
          role: 'assistant',
          content: reply,
          timestamp: Date.now(),
        };

        setMessages(prev =>
          prev.map(m => (m.id === assistantMsgId ? finalAssistantMsg : m))
        );

        // Update chatHistory
        setChatHistory(prevHistory => {
          const exists = prevHistory.find(c => c.id === currentChatId);
          if (exists) {
            return prevHistory.map(c =>
              c.id === currentChatId
                ? {
                    ...c,
                    messages: [...messages, userMessage, finalAssistantMsg],
                    timestamp: Date.now(),
                  }
                : c
            );
          } else {
            const title = trimmed.slice(0, 34) || 'Mindful Conversation';
            return [
              {
                id: currentChatId,
                title,
                dateGroup: 'Today',
                timestamp: Date.now(),
                messages: [userMessage, finalAssistantMsg],
              },
              ...prevHistory,
            ];
          }
        });
      };
      requestChatReply(trimmed, { companionMode, intelligenceMode }).then(
        finishReply,
        () => finishReply('Gentlee couldn’t finish this reply. You can try again.'),
      );
    },
    [activeChatId, messages, companionMode, intelligenceMode]
  );

  // Keyboard avoidance animation (pushes chatbox above keyboard like Claude)
  const keyboardHeight = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, e => {
      Animated.timing(keyboardHeight, {
        toValue: e.endCoordinates.height,
        duration: Platform.OS === 'ios' ? e.duration : 160,
        useNativeDriver: false,
      }).start();
    });

    const hideSub = Keyboard.addListener(hideEvent, () => {
      Animated.timing(keyboardHeight, {
        toValue: 0,
        duration: Platform.OS === 'ios' ? 200 : 160,
        useNativeDriver: false,
      }).start();
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [keyboardHeight]);

  const hasMessages = messages.length > 0;

  return (
    <View style={[styles.container, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <StatusBar
        barStyle="dark-content"
        backgroundColor={COLORS.panelBg}
        translucent
      />

      {/* Top Header (Visible on Home view) */}
      {activePage === 'home' && (
        <Header
          onToggleHistory={() => {
            setHistoryOpen(prev => !prev);
            setMenuOpen(false);
          }}
          historyOpen={historyOpen}
          onToggleMenu={() => {
            setMenuOpen(prev => !prev);
            setHistoryOpen(false);
          }}
          menuOpen={menuOpen}
        />
      )}

      {/* More Options Menu Floating Popover */}
      <MoreOptionsMenu
        visible={menuOpen}
        topOffset={insets.top + 54}
        onClose={() => setMenuOpen(false)}
        onSelect={handleMenuAction}
      />

      {/* Left Slide-out History Drawer */}
      <HistoryDrawer
        visible={historyOpen}
        topInset={insets.top}
        onClose={() => setHistoryOpen(false)}
        chatHistory={chatHistory}
        activeChatId={activeChatId}
        onSelectChat={handleSelectChat}
        onNewChat={handleNewChat}
        onDeleteChat={handleDeleteChat}
      />

      {/* =====================================================================
          SUBPAGES ROUTING
          ===================================================================== */}
      {activePage === 'plugins' && (
        <PluginsScreen onBack={() => setActivePage('home')} />
      )}

      {activePage === 'settings' && (
        <SettingsScreen onBack={() => setActivePage('home')} />
      )}

      {activePage === 'account' && (
        <AccountScreen
          onBack={() => setActivePage('home')}
          onSignOut={() => {
            setActivePage('home');
            if (onSignOut) onSignOut();
          }}
        />
      )}

      {/* =====================================================================
          MAIN HOME & CHAT VIEW
          ===================================================================== */}
      {activePage === 'home' && (
        <View style={styles.keyboardContainer}>
          <View style={styles.contentBody}>
            {hasMessages ? (
              /* Active Conversation Stream */
              <ConversationView messages={messages} />
            ) : (
              /* Welcome Section */
              <ScrollView
                style={styles.welcomeScroll}
                contentContainerStyle={styles.welcomeScrollContent}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
              >
                <WelcomeSection />
              </ScrollView>
            )}
          </View>

          {/* Bottom Chat Composer: smoothly animates above keyboard */}
          <Animated.View style={{ paddingBottom: keyboardHeight }}>
            <ChatComposer
              incomingDraft={incomingDraft}
              onIncomingDraftApplied={clearIncomingDraft}
              onSendMessage={handleSendMessage}
              placeholder={placeholder}
              onVoicePress={() => openVoice('in_app')}
            />
          </Animated.View>
        </View>
      )}

      {/* =====================================================================
          GENTLEE OVERLAYS (Selector -> Assistant / Agent)
          All experiences remain strictly overlaid on the current screen without navigating.
          ===================================================================== */}
      <GentleeOverlayHost
        activeOverlay={activeOverlay}
        onClose={closeVoice}
        onSelectAssistant={openAssistant}
        onSelectAgent={openAgent}
        onSend={handleSendMessage}
        messages={messages}
        bottomInset={insets.bottom}
        topInset={insets.top}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.panelBg,
  },
  keyboardContainer: {
    flex: 1,
  },
  contentBody: {
    flex: 1,
  },
  welcomeScroll: {
    flex: 1,
  },
  welcomeScrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingBottom: 8,
  },
});
