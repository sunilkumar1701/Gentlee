import {DeviceEventEmitter, NativeModules} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {sendVictusMessage} from './connection/VictusApi';

// The old native module remains available for historical chat and unrelated surfaces.
// No Phase 3 text send calls its local inference or reasoning-pack methods.
export const localAI = NativeModules.GentleeLocalAI;
export const makeId = prefix => prefix + '_' + Date.now() + '_' + Math.random().toString(36).slice(2);
const INDEX_KEY = '@gentlee/server_chat_index';
const chatKey = chat => '@gentlee/server_chat/' + chat;
let pending = null;

async function serverHistory() {
  const raw = await AsyncStorage.getItem(INDEX_KEY);
  return raw ? JSON.parse(raw) : [];
}

async function saveServerChat(chat, messages) {
  const timestamp = Date.now();
  await AsyncStorage.setItem(chatKey(chat), JSON.stringify(messages));
  const prior = await serverHistory();
  const title = messages.find(row => row.role === 'user')?.content?.slice(0, 34) || 'New chat';
  await AsyncStorage.setItem(INDEX_KEY, JSON.stringify([
    {id: chat, title, timestamp, dateGroup: 'Recent'},
    ...prior.filter(row => row.id !== chat),
  ]));
  DeviceEventEmitter.emit('GentleeHistoryChanged');
}

export async function readMessages(chat) {
  const saved = await AsyncStorage.getItem(chatKey(chat));
  if (saved) return JSON.parse(saved);
  return localAI ? JSON.parse(await localAI.messages(chat)) : [];
}

export async function readHistory() {
  const [server, native] = await Promise.all([
    serverHistory(),
    localAI ? localAI.history().then(JSON.parse) : Promise.resolve([]),
  ]);
  return [...server, ...native.filter(row => !server.some(item => item.id === row.id))]
    .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
}

export async function deleteChat(chat) {
  const stored = await AsyncStorage.getItem(chatKey(chat));
  if (stored) {
    await AsyncStorage.removeItem(chatKey(chat));
    await AsyncStorage.setItem(INDEX_KEY, JSON.stringify((await serverHistory()).filter(row => row.id !== chat)));
  } else if (localAI) {
    await localAI.deleteChat(chat);
  }
  DeviceEventEmitter.emit('GentleeHistoryChanged');
}

export function stopChat(chat) {
  if (pending?.chat === chat) pending.controller.abort();
}

export function requestChatReply(chat, text, settings, previous, render) {
  if (pending) throw Error('Finish the active reply first.');
  const message = text.trim();
  if (!message) throw Error('Enter a message.');
  if (settings.companionMode === 'agent' && /^(?:please\s+)?(?:open|launch|start)\s+[\w .&'-]+[.!]?$/i.test(message)) {
    throw Error('Agent actions are paused. Switch to Gentle for text chat.');
  }
  const retry = previous.length >= 2 && previous[previous.length - 1].role === 'assistant' &&
    previous[previous.length - 1].status === 'error' &&
    previous[previous.length - 2].role === 'user' && previous[previous.length - 2].content === message;
  const turn = retry ? previous[previous.length - 2].id.replace(/_user$/, '') : makeId('turn');
  const timestamp = Date.now();
  const user = retry ? previous[previous.length - 2] : {id: turn + '_user', role: 'user', content: message, timestamp};
  const assistant = {id: turn + '_assistant', role: 'assistant', status: 'running', content: '', timestamp};
  const base = retry ? previous.slice(0, -2) : previous;
  const rows = [...base, user, assistant];
  const controller = new AbortController();
  pending = {chat, controller};
  render(rows);
  return saveServerChat(chat, rows).then(() => sendVictusMessage(message, controller.signal))
    .then(async reply => {
      const truncated = reply.finish_reason === 'length';
      const completed = [...base, user, {...assistant, status: truncated ? 'truncated' : 'complete',
        notice: truncated ? 'Response may be incomplete.' : undefined,
        content: reply.response, model: reply.model}];
      render(completed);
      await saveServerChat(chat, completed);
    })
    .catch(async error => {
      const failed = [...base, user, {...assistant, status: 'error', notice: error.message}];
      render(failed);
      await saveServerChat(chat, failed).catch(() => {});
      throw error;
    })
    .finally(() => {if (pending?.controller === controller) pending = null;});
}
