import React from 'react';
import Renderer, {act} from 'react-test-renderer';
import {DeviceEventEmitter, NativeModules, Platform, Text} from 'react-native';

jest.mock('../../hooks/useVoiceAssistant', () => () => ({requestAddTile: jest.fn()}));
Platform.OS = 'android';
NativeModules.GentleeVictusConnection = {
  getSnapshot: jest.fn().mockResolvedValue({state: 'discovering', message: 'Searching', paired: false}),
  startDiscovery: jest.fn().mockResolvedValue({state: 'discovering', message: 'Searching', paired: false}),
  stopDiscovery: jest.fn().mockResolvedValue({state: 'reconnecting', message: 'Paused', paired: false}),
};
const SettingsScreen = require('./SettingsScreen').default;
const {VictusConnectionProvider} = require('../../services/connection/VictusConnectionContext');

test('Settings reflects the authoritative native STT status event', async () => {
  NativeModules.GentleeVoiceAssistant = {
    getSttModelStatus: jest.fn().mockResolvedValue({state: 'not_installed', installed: false}),
  };
  let tree;
  await act(async () => { tree = Renderer.create(<VictusConnectionProvider><SettingsScreen onBack={() => {}} /></VictusConnectionProvider>); });
  const labels = () => tree.root.findAllByType(Text).map(node => node.props.children).flat(Infinity).join(' ');
  expect(labels()).toContain('Tap the microphone to install.');
  await act(async () => {
    DeviceEventEmitter.emit('GentleeSttStatus', {
      state: 'installed', installed: true, version: 'quantized_26_11_02', installedBytes: 142465862,
    });
  });
  expect(labels()).toContain('Installed · Offline ready');
  expect(labels()).toContain('quantized_26_11_02');
  await act(async () => { tree.unmount(); });
});
