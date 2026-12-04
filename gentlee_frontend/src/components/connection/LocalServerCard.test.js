import React from 'react';
import Renderer, {act} from 'react-test-renderer';
import {Text} from 'react-native';

jest.mock('../common/Icon', () => () => null);
jest.mock('../../services/connection/VictusConnectionContext', () => ({useVictusConnection: jest.fn()}));

const {useVictusConnection} = require('../../services/connection/VictusConnectionContext');
const LocalServerCard = require('./LocalServerCard').default;

const actions = {refresh: jest.fn(), manual: jest.fn(), pair: jest.fn(), forget: jest.fn()};

function renderStatus(status, candidates = []) {
  useVictusConnection.mockReturnValue({status, candidates, ...actions});
  let tree;
  act(() => { tree = Renderer.create(<LocalServerCard />); });
  const labels = tree.root.findAllByType(Text).map(node => node.props.children).flat(Infinity).filter(Boolean).join(' ');
  act(() => tree.unmount());
  return labels;
}

test('a verified unpaired candidate shows its current IP and port without claiming connection', () => {
  const labels = renderStatus({state: 'pairing_required', message: 'Compare fingerprint', paired: false, host: '192.0.2.8', port: 8000, source: 'dns', fingerprint: 'A'.repeat(64), serverId: 'test'});
  expect(labels).toContain('192.0.2.8');
  expect(labels).toContain('8000');
  expect(labels).toContain('Local DNS fallback');
  expect(labels).toContain('Pairing required');
  expect(labels).not.toContain('Trusted server');
});

test('disconnected state labels a stored address as last known', () => {
  const labels = renderStatus({state: 'unreachable', message: 'Backend is unreachable', paired: true, lastHost: '192.0.2.8', lastPort: 8000});
  expect(labels).toContain('192.0.2.8 (last known)');
  expect(labels).toContain('Disconnected');
  expect(labels).toContain('Not verified');
});

test('verified DNS fallback is labeled distinctly from mDNS', () => {
  const labels = renderStatus({state: 'connected', message: 'Verified', paired: true, host: '192.0.2.9', port: 8000, source: 'dns'});
  expect(labels).toContain('Local DNS fallback');
  expect(labels).toContain('Trusted server');
  expect(labels).not.toContain('Automatic (mDNS)');
});
