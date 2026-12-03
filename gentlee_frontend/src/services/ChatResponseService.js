import { DeviceEventEmitter, NativeModules } from 'react-native';
import { loadFloatingConversation, saveFloatingConversation } from './FloatingConversationStorage';

export const localAI = NativeModules.GentleeLocalAI;
export const makeId = prefix => prefix + '_' + Date.now() + '_' + Math.random().toString(36).slice(2);
let pending = null;

export async function readMessages(chat) {
  return JSON.parse(await localAI.messages(chat));
}

export async function readHistory() {
  return localAI ? JSON.parse(await localAI.history()) : [];
}

export function stopChat(chat) {
  if (pending?.chat === chat) localAI.cancel(pending.turn);
}

export function requestChatReply(chat, text, settings, previous, render) {
  if (pending || !localAI) throw Error(pending ? 'Finish the active reply first.' : 'Local AI requires the Android app.');
  const turn = makeId('turn');
  const timestamp = Date.now();
  const user = { id: turn + '_user', role: 'user', content: text, timestamp };
  const assistant = { id: turn + '_assistant', role: 'assistant', status: 'running', content: '', timestamp };
  const update = content => render([...previous, user, { ...assistant, content }]);
  pending = { chat, turn };
  const subscription = DeviceEventEmitter.addListener('GentleeLocalTokens', raw => {
    const event = JSON.parse(raw);
    if (event.chat === chat && event.turn === turn) update(event.text);
  });
  update('');
  localAI.setSurfaceMode(settings.surface, settings.companionMode);
  const launchRequest = settings.surface === 'main' && settings.companionMode === 'agent' &&
    /^(?:please\s+)?(?:open|launch|start)\s+[\w .&'-]+[.!]?$/i.test(text.trim());
  let priorFloating = null;
  const stage = launchRequest ? loadFloatingConversation().then(draft => {
    priorFloating = draft;
    return saveFloatingConversation({
      id: chat, title: text.slice(0, 34), timestamp, messages: [...previous, user],
    });
  }) : Promise.resolve();
  return stage.then(() => localAI.send(chat, turn, text, settings.companionMode, settings.intelligenceMode, settings.surface))
    .then(async raw => {
      const rows = JSON.parse(raw);
      const result = rows.find(message => message.id === assistant.id)?.toolResult;
      if (launchRequest && (result?.status !== 'requested' || result?.bubbleAvailable !== true)) {
        await saveFloatingConversation(priorFloating);
      }
      render(rows);
    })
    .catch(async error => {
      if (launchRequest) await saveFloatingConversation(priorFloating).catch(() => {});
      render(previous);
      throw error;
    })
    .finally(() => {
      subscription.remove();
      pending = null;
      DeviceEventEmitter.emit('GentleeHistoryChanged');
    });
}
