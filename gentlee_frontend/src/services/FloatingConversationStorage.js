import AsyncStorage from '@react-native-async-storage/async-storage';

const DRAFT_KEY = '@gentlee/floating_conversation';
const handoffKey = id => `@gentlee/conversation_handoff/${id}`;

// Serialize draft writes so an earlier save cannot replace a later reply or close.
let draftWrite = Promise.resolve();
let inFlightReply = null;

export function trackFloatingReply(reply) {
  inFlightReply = reply;
  const done = () => {
    if (inFlightReply === reply) inFlightReply = null;
  };
  reply.then(done, done);
}

export async function loadFloatingConversation() {
  await inFlightReply?.catch(() => {});
  await draftWrite.catch(() => {});
  const value = await AsyncStorage.getItem(DRAFT_KEY);
  if (!value) return null;
  const conversation = JSON.parse(value);
  if (!conversation?.id || !Array.isArray(conversation.messages)) return null;
  return {
    ...conversation,
    messages: conversation.messages.map(message =>
      message.role === 'assistant' && !message.content
        ? { ...message, content: 'The previous reply was interrupted. You can send your message again.' }
        : message,
    ),
  };
}

export function saveFloatingConversation(conversation) {
  draftWrite = draftWrite.catch(() => {}).then(() =>
    conversation
      ? AsyncStorage.setItem(DRAFT_KEY, JSON.stringify(conversation))
      : AsyncStorage.removeItem(DRAFT_KEY),
  );
  return draftWrite;
}

export function saveConversationHandoff(conversation) {
  return AsyncStorage.setItem(handoffKey(conversation.id), JSON.stringify(conversation));
}

export async function loadConversationHandoff(id) {
  const value = await AsyncStorage.getItem(handoffKey(id));
  return value ? JSON.parse(value) : null;
}

export function clearConversationHandoff(id) {
  return AsyncStorage.removeItem(handoffKey(id));
}
