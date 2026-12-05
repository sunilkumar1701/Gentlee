import {NativeModules} from 'react-native';
import {fetchIntelligenceStatus, sendVictusMessage} from './VictusApi';

const connected = {state: 'connected', paired: true, backendOnline: true,
  host: '192.0.2.8', port: 8000, serverId: 'trusted', fingerprint: 'fingerprint'};

beforeEach(() => {
  NativeModules.GentleeVictusConnection = {getSnapshot: jest.fn().mockResolvedValue({...connected})};
  global.fetch = jest.fn();
});

test('chat sends only message text to the verified server', async () => {
  global.fetch.mockResolvedValue({ok: true, status: 200, json: async () => ({response: 'Hello', model: 'server-tag'})});
  expect((await sendVictusMessage('Hello')).response).toBe('Hello');
  expect(global.fetch).toHaveBeenCalledWith('http://192.0.2.8:8000/v1/chat',
    expect.objectContaining({method: 'POST', body: JSON.stringify({message: 'Hello'})}));
});

test('unpaired and changed server identities cannot receive or complete a chat', async () => {
  NativeModules.GentleeVictusConnection.getSnapshot.mockResolvedValueOnce({...connected, paired: false});
  await expect(sendVictusMessage('Hello')).rejects.toThrow('trusted Victus');
  expect(global.fetch).not.toHaveBeenCalled();
  NativeModules.GentleeVictusConnection.getSnapshot.mockReset()
    .mockResolvedValueOnce({...connected}).mockResolvedValueOnce({...connected, fingerprint: 'different'});
  global.fetch.mockResolvedValue({ok: true, json: async () => ({response: 'Wrong server', model: 'tag'})});
  await expect(sendVictusMessage('Hello')).rejects.toThrow('connection changed');
});

test('status is read-only and an older backend reports unknown', async () => {
  global.fetch.mockResolvedValueOnce({ok: true, status: 200, json: async () => ({status: 'ready', model: 'tag'})});
  expect((await fetchIntelligenceStatus()).status).toBe('ready');
  expect(global.fetch.mock.calls[0][0]).toBe('http://192.0.2.8:8000/v1/intelligence');
  expect(global.fetch.mock.calls[0][1].method).toBe('GET');
  global.fetch.mockResolvedValueOnce({ok: false, status: 404, json: async () => null});
  await expect(fetchIntelligenceStatus()).rejects.toThrow('backend update');
});
