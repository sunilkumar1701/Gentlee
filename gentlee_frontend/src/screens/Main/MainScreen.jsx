import React, { useState, useCallback, useEffect, useRef } from 'react';
import {
  View,
  ScrollView,
  StyleSheet,
  Keyboard,
  Animated,
  Platform,
  StatusBar,
  Alert,
  DeviceEventEmitter,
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
import PerformanceScreen from '../Performance/PerformanceScreen';

import COLORS from '../../constants/colors';
import { useSettings } from '../../context/SettingsContext';
import { localAI, makeId, readHistory, readMessages, requestChatReply, stopChat } from '../../services/ChatResponseService';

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
  const [chatHistory, setChatHistory] = useState([]);
  const [incomingDraft, setIncomingDraft] = useState(null);
  const clearIncomingDraft = useCallback(() => setIncomingDraft(null), []);
  const [activeChatId, setActiveChatId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [editedRequests, setEditedRequests] = useState({});
  const [editRequest, setEditRequest] = useState(null);
  const [placeholder, setPlaceholder] = useState('Ask Gentlee anything...');

  const selected = useRef(null);
  const [busyChat, setBusyChat] = useState(null);
  useEffect(() => {
    let mounted = true;
    let version = 0;
    const refresh = () => {
      const current = ++version;
      readHistory().then(rows => {
        if (mounted && current === version) setChatHistory(rows);
      }).catch(() => { if (mounted) Alert.alert('History unavailable', 'Could not read saved conversations.'); });
    };
    refresh();
    const sub = DeviceEventEmitter.addListener('GentleeHistoryChanged', refresh);
    return () => { mounted = false; sub.remove(); };
  }, [historyOpen]);
  useEffect(() => { localAI?.setSurfaceMode('main', companionMode); }, [companionMode]);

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
    selected.current = conversation.id;
    setActiveChatId(conversation.id);
    setMessages(conversation.messages);
    setEditedRequests({});
    setEditRequest(null);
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
    selected.current = null;
    setActiveChatId(null);
    setMessages([]);
    setEditedRequests({});
    setEditRequest(null);
    setPlaceholder('Ask Gentlee anything...');
    setActivePage('home');
    setHistoryOpen(false);
    setMenuOpen(false);
  }, []);

  // Select a historical chat from the drawer
  const handleSelectChat = useCallback(async chat => {
    selected.current = chat.id;
    let saved;
    try { saved = await readMessages(chat.id); } catch { Alert.alert('Could not read this chat'); return; }
    if (selected.current !== chat.id) return;
    setActiveChatId(chat.id);
    setMessages(saved);
    setEditedRequests({});
    setEditRequest(null);
    setActivePage('home');
    setHistoryOpen(false);
    setMenuOpen(false);
  }, []);

  // Delete a chat from history
  const handleDeleteChat = useCallback(
    async chatId => {
      try { await localAI.deleteChat(chatId); } catch { Alert.alert('Could not delete this chat'); return; }
      setChatHistory(prev => prev.filter(c => c.id !== chatId));
      if (selected.current === chatId) {
        selected.current = null;
        setActiveChatId(null);
        setMessages([]);
        setEditedRequests({});
        setEditRequest(null);
      }
    },
    []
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

  const handleSendMessage = useCallback(input => {
    const text = input.trim();
    if (!text || !settingsLoaded) return false;
    const chat = selected.current || makeId('chat');
    selected.current = chat;
    setActiveChatId(chat);
    try {
      const reply = requestChatReply(chat, text, { companionMode, intelligenceMode, surface: 'main' }, messages,
        rows => { if (selected.current === chat) setMessages(rows); });
      setBusyChat(chat);
      reply.catch(error => {
        if (selected.current === chat) setIncomingDraft(text);
        Alert.alert('Could not send', error.message);
      }).finally(() => setBusyChat(null));
      return true;
    } catch (error) {
      Alert.alert('Could not send', error.message);
      return false;
    }
  }, [companionMode, intelligenceMode, messages, settingsLoaded]);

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
  const visibleMessages = messages.map(message => editedRequests[message.id] === undefined
    ? message : { ...message, content: editedRequests[message.id] });
  const saveRequestEdit = (id, content) => {
    setEditedRequests(current => ({ ...current, [id]: content }));
    setEditRequest(null);
    return true;
  };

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

      {activePage === 'performance' && (
        <PerformanceScreen onBack={() => setActivePage('home')} />
      )}

      {/* =====================================================================
          MAIN HOME & CHAT VIEW
          ===================================================================== */}
      {activePage === 'home' && (
        <View style={styles.keyboardContainer}>
          <View style={styles.contentBody}>
            {hasMessages ? (
              /* Active Conversation Stream */
              <ConversationView messages={visibleMessages} onEditRequest={setEditRequest} />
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
              onStop={!editRequest && busyChat === activeChatId && busyChat ? () => stopChat(activeChatId) : undefined}
              editRequest={editRequest}
              onEditSave={saveRequestEdit}
              onEditCancel={() => setEditRequest(null)}
              placeholder={placeholder}
              inAppDictation={Platform.OS === 'android'}
              onVoicePress={Platform.OS === 'android' ? undefined : () => openVoice('in_app')}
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
        onStop={busyChat ? () => stopChat(busyChat) : undefined}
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
