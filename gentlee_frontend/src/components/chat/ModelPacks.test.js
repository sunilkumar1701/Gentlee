import React from 'react';
import Renderer, {act} from 'react-test-renderer';
import {Text} from 'react-native';

jest.mock('../common/Icon', () => () => null);
jest.mock('../../services/connection/VictusConnectionContext', () => ({useVictusConnection: jest.fn()}));
jest.mock('../../services/connection/VictusApi', () => ({fetchIntelligenceStatus: jest.fn()}));

const {useVictusConnection} = require('../../services/connection/VictusConnectionContext');
const {fetchIntelligenceStatus} = require('../../services/connection/VictusApi');
const ModelPacks = require('./ModelPacks').default;

const labels = tree => tree.root.findAllByType(Text).map(node => node.props.children).flat(Infinity).filter(Boolean).join(' ');

test('disconnected sheet shows no ready claim or old phone model actions', async () => {
  useVictusConnection.mockReturnValue({status: {state: 'unreachable', paired: true, backendOnline: false}, refresh: jest.fn()});
  let tree;
  await act(async () => {tree = Renderer.create(<ModelPacks />);});
  const text = labels(tree);
  expect(text).toContain('Disconnected');
  expect(text).toContain('Unknown');
  expect(text).not.toContain('DeepMind');
  expect(text).not.toContain('Download');
  expect(fetchIntelligenceStatus).not.toHaveBeenCalled();
  act(() => tree.unmount());
});

test('ready sheet uses server metadata rather than a selected phone mode', async () => {
  useVictusConnection.mockReturnValue({status: {state: 'connected', paired: true, backendOnline: true,
    serverId: 'trusted', fingerprint: 'fp', host: '192.0.2.8', port: 8000}, refresh: jest.fn()});
  fetchIntelligenceStatus.mockResolvedValue({status: 'ready', display_name: 'Qwen3.5-2B', quantization: 'Q4_K_M',
    engine: 'ollama', execution: 'local_server', context_window: 2048});
  let tree;
  await act(async () => {tree = Renderer.create(<ModelPacks />);});
  const text = labels(tree);
  expect(text).toContain('Qwen3.5-2B');
  expect(text).toContain('Ready');
  expect(text).toContain('2,048 tokens');
  expect(text).toContain('Trusted server');
  act(() => tree.unmount());
});
