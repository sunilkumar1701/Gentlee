import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BackHandler,
  DeviceEventEmitter,
  Keyboard,
  NativeModules,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import ChatComposer from './ChatComposer';
import ConversationView from './ConversationView';
import WelcomeSection from './WelcomeSection';
import CloudMascot from '../illustrations/CloudMascot';
import { OVERLAY_COLORS as C } from '../../constants/overlay';
import { useSettings } from '../../context/SettingsContext';
import { localAI, readMessages, requestChatReply, stopChat } from '../../services/ChatResponseService';
import {
  clearConversationHandoff,
  loadFloatingConversation,
  saveConversationHandoff,
  saveFloatingConversation,
  trackFloatingReply,
} from '../../services/FloatingConversationStorage';

const { GentleeVoiceAssistant } = NativeModules;
const PRESENTATION = {
  COMPACT: 'compact',
  MEDIUM: 'medium',
  BUBBLE: 'bubble',
  HANDOFF: 'handoff',
};

export default function GentleeChatSheet({ floating, ...props }) {
  return floating ? <FloatingChat {...props} /> : <InAppChat {...props} />;
}

function FloatingChat({ onClose, transcript, onTranscriptConsumed, startInBubble = false }) {
  const [presentation, setPresentation] = useState(startInBubble ? PRESENTATION.BUBBLE : PRESENTATION.COMPACT);
  const [conversation, setConversation] = useState(null);
  const [loadingDraft, setLoadingDraft] = useState(true);
  const [draftRestoreFailed, setDraftRestoreFailed] = useState(false);
  const [responding, setResponding] = useState(false);
  const [notice, setNotice] = useState('');
  const [retryDraft, setRetryDraft] = useState(null);
  const [editRequest, setEditRequest] = useState(null);
  const [editedRequests, setEditedRequests] = useState({});
  const clearRetryDraft = useCallback(() => setRetryDraft(null), []);
  const current = useRef(null);
  const composerDraft = useRef('');
  const pendingReply = useRef(null);
  const handoffInProgress = useRef(false);
  const handoffStarted = useRef(false);
  const closing = useRef(false);
  const mounted = useRef(false);
  const { companionMode, intelligenceMode, loaded: settingsLoaded } = useSettings();

  useEffect(() => {
    mounted.current = true;
    loadFloatingConversation()
      .then(async draft => draft ? { ...draft, messages: await readMessages(draft.id) } : null)
      .then(draft => {
        if (!mounted.current || closing.current) return;
        current.current = draft;
        setConversation(draft);
      })
      .catch(() => {
        if (mounted.current) {
          setDraftRestoreFailed(true);
          setNotice('Couldn’t restore the previous floating chat.');
        }
      })
      .finally(() => {
        if (mounted.current) setLoadingDraft(false);
      });

    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (presentation !== PRESENTATION.HANDOFF) {
      GentleeVoiceAssistant?.setFloatingChatPresentation?.(presentation);
    }
  }, [presentation]);

  const updateConversation = useCallback(next => {
    current.current = next;
    if (mounted.current && !closing.current) setConversation(next);
    saveFloatingConversation(next).catch(() => {
      if (mounted.current && !closing.current) {
        setNotice('Couldn’t save this floating chat on the device.');
      }
    });
  }, []);

  useEffect(() => { localAI?.setSurfaceMode('floating', companionMode); }, [companionMode]);

  const send = useCallback(text => {
    if (loadingDraft || !settingsLoaded || pendingReply.current ||
        handoffInProgress.current || closing.current) return false;

    Keyboard.dismiss();
    setNotice('');
    const timestamp = Date.now();
    const existing = current.current;
    const id = existing?.id || `floating_${timestamp}_${Math.random().toString(36).slice(2)}`;
    const chat = { id, title: existing?.title || text.slice(0, 34), timestamp };
    try {
      // The draft stores only the active conversation ID. SQLite owns the messages.
      updateConversation({ ...chat, messages: existing?.messages || [] });
      pendingReply.current = requestChatReply(id, text,
        { companionMode, intelligenceMode, surface: 'floating' }, existing?.messages || [],
        messages => {
          const next = { ...chat, messages };
          current.current = next;
          if (mounted.current && !closing.current) setConversation(next);
        }).catch(error => {
          if (mounted.current && !closing.current) { setNotice(error.message); setRetryDraft(text); }
        }).finally(() => {
          pendingReply.current = null;
          if (mounted.current && !closing.current) setResponding(false);
        });
      setResponding(true);
    } catch (error) {
      setNotice(error.message);
      return false;
    }
    trackFloatingReply(pendingReply.current);
    return true;
  }, [loadingDraft, settingsLoaded, updateConversation, companionMode, intelligenceMode]);

  const submitted = useRef(false);
  useEffect(() => {
    if (!transcript || submitted.current || loadingDraft || !settingsLoaded) return;
    submitted.current = true;
    setRetryDraft([composerDraft.current.trim(), transcript.trim()].filter(Boolean).join(' '));
    onTranscriptConsumed();
  }, [transcript, loadingDraft, settingsLoaded, onTranscriptConsumed]);

  const minimise = useCallback(() => {
    if (closing.current || handoffInProgress.current) return;
    Keyboard.dismiss();
    setPresentation(PRESENTATION.BUBBLE);
  }, []);

  const restore = useCallback(() => {
    if (!closing.current) setPresentation(PRESENTATION.COMPACT);
  }, []);

  const stop = useCallback(() => {
    if (closing.current || handoffInProgress.current) return;
    closing.current = true;
    stopChat(current.current?.id);
    Keyboard.dismiss();
    onClose();
  }, [onClose]);

  const handoff = useCallback(() => {
    if (handoffInProgress.current || closing.current) return;
    handoffInProgress.current = true;
    Keyboard.dismiss();
    setPresentation(PRESENTATION.HANDOFF);
  }, []);

  useEffect(() => {
    if (presentation !== PRESENTATION.HANDOFF || loadingDraft || !settingsLoaded ||
        handoffStarted.current) return;
    handoffStarted.current = true;
    const openChat = async () => {
      let id;
      try {
        await pendingReply.current;
        if (!mounted.current) return;
        if (draftRestoreFailed && !current.current) throw new Error('Floating chat unavailable');
        const timestamp = Date.now();
        const chat = current.current || {
          id: `floating_${timestamp}_${Math.random().toString(36).slice(2)}`,
          title: 'New chat',
          timestamp,
          messages: [],
        };
        const snapshot = { ...chat, companionMode, intelligenceMode, draftText: composerDraft.current };
        id = snapshot.id;
        await saveConversationHandoff(snapshot);
        const opened = mounted.current && await GentleeVoiceAssistant?.openConversation?.(id);
        if (!opened) throw new Error('Gentlee could not open the main app.');
        saveFloatingConversation(null).catch(() => {});
      } catch (_) {
        if (id) clearConversationHandoff(id).catch(() => {});
        handoffInProgress.current = false;
        handoffStarted.current = false;
        if (mounted.current) {
          setNotice('Couldn’t open this chat in Gentlee.');
          setPresentation(PRESENTATION.MEDIUM);
        }
      }
    };
    openChat();
  }, [presentation, companionMode, intelligenceMode, loadingDraft, settingsLoaded, draftRestoreFailed]);

  useEffect(() => {
    const outside = DeviceEventEmitter.addListener('GentleeFloatingChatOutside', minimise);
    const reopen = DeviceEventEmitter.addListener('GentleeFloatingChatRestore', restore);
    const snap = DeviceEventEmitter.addListener('GentleeFloatingChatSnap', event => {
      if (closing.current || handoffInProgress.current) return;
      if (event.presentation === PRESENTATION.HANDOFF) {
        handoff();
      } else {
        setPresentation(event.presentation);
      }
    });
    return () => {
      outside.remove();
      reopen.remove();
      snap.remove();
    };
  }, [handoff, minimise, restore]);

  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (presentation === PRESENTATION.MEDIUM) {
        setPresentation(PRESENTATION.COMPACT);
      } else {
        stop();
      }
      return true;
    });
    return () => back.remove();
  }, [presentation, stop]);

  const minimized = presentation === PRESENTATION.BUBBLE;
  const opening = presentation === PRESENTATION.HANDOFF;
  const showWelcome = !loadingDraft && !draftRestoreFailed && !conversation?.messages.length;
  const changeSize = () => setPresentation(value =>
    value === PRESENTATION.MEDIUM ? PRESENTATION.COMPACT : PRESENTATION.MEDIUM,
  );

  return (
    <View style={styles.window}>
      <Animated.View
        entering={FadeIn.duration(140)}
        style={[styles.sheet, minimized && styles.hidden]}
        accessibilityElementsHidden={minimized}
        importantForAccessibility={minimized ? 'no-hide-descendants' : 'auto'}
      >
        <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.conversation}>
          <SheetHandle
            expanded={presentation === PRESENTATION.MEDIUM}
            onResize={changeSize}
            onContinue={handoff}
            disabled={opening}
          />
          <View style={styles.conversation}>
            {showWelcome ? (
              <ScrollView
                contentContainerStyle={styles.welcomeContent}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
              >
                <Animated.View entering={FadeIn.duration(140)}>
                  <WelcomeSection />
                </Animated.View>
              </ScrollView>
            ) : (
              <ConversationView messages={conversation?.messages?.map(message => editedRequests[message.id] === undefined ? message : { ...message, content: editedRequests[message.id] })} compact onEditRequest={setEditRequest} />
            )}
          </View>
          {notice ? <Text accessibilityLiveRegion="polite" style={styles.notice}>{notice}</Text> : null}
          <ChatComposer
            compact
            draftRef={composerDraft}
            incomingDraft={retryDraft}
            onIncomingDraftApplied={clearRetryDraft}
            onStop={!editRequest && responding ? () => stopChat(current.current?.id) : undefined}
            editRequest={editRequest}
            onEditSave={(id, content) => { setEditedRequests(current => ({ ...current, [id]: content })); setEditRequest(null); return true; }}
            onEditCancel={() => setEditRequest(null)}
            overlayDictation
            dictationActive={!minimized && !opening}
            sendDisabled={loadingDraft || !settingsLoaded || responding || opening}
            onSendMessage={send}
          />
        </SafeAreaView>
      </Animated.View>

      {minimized && (
        <Animated.View entering={FadeIn.duration(150)} style={styles.bubbleRow}>
          <Pressable
            style={styles.bubble}
            onPress={restore}
            accessibilityRole="button"
            accessibilityLabel="Restore Gentlee chat"
            accessibilityHint="Drag to move. Touch and hold before dragging to show the removal target."
            accessibilityActions={[{ name: 'dismiss', label: 'Remove floating button' }]}
            onAccessibilityAction={event => {
              if (event.nativeEvent.actionName === 'dismiss') stop();
            }}
          >
            <CloudMascot size={42} />
          </Pressable>
        </Animated.View>
      )}
    </View>
  );
}

function InAppChat({ messages, onSend, onStop, onClose, bottomInset, transcript, onTranscriptConsumed }) {
  const [expanded, setExpanded] = useState(false);
  const [editRequest, setEditRequest] = useState(null);
  const [editedRequests, setEditedRequests] = useState({});
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (expanded) setExpanded(false);
      else onClose();
      return true;
    });
    return () => back.remove();
  }, [expanded, onClose]);

  return (
    <View style={styles.inAppWindow} pointerEvents="box-none">
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="Close chat sheet"
      />
      <Animated.View
        entering={FadeIn.duration(140)}
        style={[styles.inAppSheet, expanded && styles.inAppExpanded, { paddingBottom: bottomInset }]}
      >
        <SheetHandle expanded={expanded} onPress={() => setExpanded(value => !value)} />
        <View style={styles.conversation}>
          <ConversationView messages={messages?.map(message => editedRequests[message.id] === undefined ? message : { ...message, content: editedRequests[message.id] })} compact onEditRequest={setEditRequest} />
        </View>
        <ChatComposer
          compact
          incomingDraft={transcript}
          mergeIncomingDraft
          onIncomingDraftApplied={onTranscriptConsumed}
          onStop={editRequest ? undefined : onStop}
          editRequest={editRequest}
          onEditSave={(id, content) => { setEditedRequests(current => ({ ...current, [id]: content })); setEditRequest(null); return true; }}
          onEditCancel={() => setEditRequest(null)}
          overlayDictation
          onSendMessage={text => {
            Keyboard.dismiss();
            return onSend?.(text);
          }}
        />
      </Animated.View>
    </View>
  );
}

function SheetHandle({ expanded, onPress, onResize, onContinue, disabled }) {
  const actions = [];
  if (onResize) {
    actions.push({ name: 'activate', label: expanded ? 'Collapse sheet' : 'Expand sheet' });
  }
  if (onContinue) actions.push({ name: 'continue', label: 'Continue in Gentlee' });

  return (
    <Pressable
      style={styles.handle}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={expanded ? 'Collapse response sheet' : 'Expand response sheet'}
      accessibilityHint="Drag upward to expand"
      accessibilityActions={actions}
      onAccessibilityAction={event => {
        if (disabled) return;
        if (event.nativeEvent.actionName === 'activate') onResize?.();
        if (event.nativeEvent.actionName === 'continue') onContinue?.();
      }}
    >
      <View style={styles.handleBar} />
    </Pressable>
  );
}

const sheetSurface = {
  backgroundColor: C.glass,
  borderTopLeftRadius: 26,
  borderTopRightRadius: 26,
  overflow: 'hidden',
};

const styles = StyleSheet.create({
  window: { flex: 1 },
  sheet: { ...sheetSurface, flex: 1 },
  conversation: { flex: 1 },
  welcomeContent: { flexGrow: 1, justifyContent: 'center' },
  hidden: { display: 'none' },
  inAppWindow: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(11, 23, 48, 0.16)',
  },
  inAppSheet: { ...sheetSurface, height: '46%' },
  inAppExpanded: { height: '78%' },
  handle: { height: 32, alignItems: 'center', justifyContent: 'center' },
  handleBar: { width: 42, height: 4, borderRadius: 2, backgroundColor: '#A5BCD2' },
  notice: { color: C.ink, paddingHorizontal: 14, paddingBottom: 4, fontSize: 13 },
  bubbleRow: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bubble: {
    width: 58,
    height: 58,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: C.glass,
    borderColor: C.blue,
    borderWidth: 1,
  },
});
