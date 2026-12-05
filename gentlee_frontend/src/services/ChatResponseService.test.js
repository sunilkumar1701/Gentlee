jest.mock('@react-native-async-storage/async-storage', () => {
  const data = new Map();
  return {__esModule: true, default: {
    getItem: async key => data.get(key) ?? null,
    setItem: async (key, value) => {data.set(key, value);},
    removeItem: async key => {data.delete(key);},
    clear: async () => {data.clear();},
  }};
});
jest.mock('./connection/VictusApi', () => ({sendVictusMessage: jest.fn()}));

import AsyncStorage from '@react-native-async-storage/async-storage';
import {sendVictusMessage} from './connection/VictusApi';
import {readMessages, requestChatReply} from './ChatResponseService';

beforeEach(async () => {
  await AsyncStorage.clear();
  sendVictusMessage.mockReset();
});

test('stale model preference cannot select native inference or alter request body', async () => {
  const render = jest.fn();
  sendVictusMessage.mockResolvedValue({response: 'Real server text', model: 'configured-server-tag', finish_reason: 'stop'});
  await requestChatReply('chat_test', 'Hello',
    {companionMode: 'gentle', intelligenceMode: 'deepmind', surface: 'main'}, [], render);
  expect(sendVictusMessage).toHaveBeenCalledWith('Hello', expect.anything());
  const rows = await readMessages('chat_test');
  expect(rows).toHaveLength(2);
  expect(rows[1].content).toBe('Real server text');
  expect(rows[1].model).toBe('configured-server-tag');
});

test('explicit retry keeps the original user message once', async () => {
  const render = jest.fn();
  sendVictusMessage.mockRejectedValueOnce(new Error('Unable to reach the paired server.'));
  await expect(requestChatReply('chat_retry', 'Hello', {companionMode: 'gentle'}, [], render)).rejects.toThrow();
  const failed = await readMessages('chat_retry');
  expect(failed[1].status).toBe('error');
  sendVictusMessage.mockResolvedValueOnce({response: 'Hello again', model: 'server-tag', finish_reason: 'stop'});
  await requestChatReply('chat_retry', 'Hello', {companionMode: 'gentle'}, failed, render);
  const rows = await readMessages('chat_retry');
  expect(rows.filter(row => row.role === 'user')).toHaveLength(1);
  expect(rows[1].content).toBe('Hello again');
});

test('agent action requests remain paused', () => {
  expect(() => requestChatReply('chat_action', 'Open WhatsApp',
    {companionMode: 'agent'}, [], jest.fn())).toThrow('Agent actions are paused');
  expect(sendVictusMessage).not.toHaveBeenCalled();
});
