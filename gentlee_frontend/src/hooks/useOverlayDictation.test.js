import React from 'react';
import Renderer, {act} from 'react-test-renderer';
import {DeviceEventEmitter, NativeModules, PermissionsAndroid, Platform} from 'react-native';

const native = {
  getSttModelStatus: jest.fn(),
  installSttModel: jest.fn(),
  startOverlayDictation: jest.fn(),
  finishOverlayDictation: jest.fn(),
  cancelOverlayDictation: jest.fn(),
};
NativeModules.GentleeVoiceAssistant = native;
Platform.OS = 'android';
const useOverlayDictation = require('./useOverlayDictation').default;

let speech;
let transcript;
const captureTranscript = value => { transcript = value; };
function Harness() {
  speech = useOverlayDictation(true, captureTranscript);
  return null;
}

beforeEach(() => {
  jest.clearAllMocks();
  transcript = null;
  native.getSttModelStatus.mockResolvedValue({installed: false, state: 'not_installed'});
  native.installSttModel.mockResolvedValue({installed: true, state: 'installed'});
  native.startOverlayDictation.mockResolvedValue(null);
  jest.spyOn(PermissionsAndroid, 'check').mockResolvedValue(true);
});
afterEach(() => jest.restoreAllMocks());

test('first mic tap requests consent without microphone permission or download', async () => {
  let tree;
  await act(async () => { tree = Renderer.create(<Harness />); });
  await act(async () => { await speech.start(); });
  expect(speech.installState).toBe('prompt');
  expect(PermissionsAndroid.check).not.toHaveBeenCalled();
  expect(native.installSttModel).not.toHaveBeenCalled();
  await act(async () => { speech.dismissInstall(); });
  expect(speech.installState).toBeNull();
  await act(async () => { tree.unmount(); });
});

test('incomplete local pack still requires explicit install consent', async () => {
  native.getSttModelStatus.mockResolvedValue({installed: false, state: 'incomplete'});
  let tree;
  await act(async () => { tree = Renderer.create(<Harness />); });
  await act(async () => { await speech.start(); });
  expect(speech.installState).toBe('prompt');
  expect(native.installSttModel).not.toHaveBeenCalled();
  expect(native.startOverlayDictation).not.toHaveBeenCalled();
  await act(async () => { tree.unmount(); });
});

test('explicit installation updates status and does not start the microphone', async () => {
  let tree;
  await act(async () => { tree = Renderer.create(<Harness />); });
  await act(async () => { await speech.start(); });
  await act(async () => { await speech.install(); });
  expect(native.installSttModel).toHaveBeenCalledTimes(1);
  expect(native.startOverlayDictation).not.toHaveBeenCalled();
  expect(speech.installState).toBe('installed');
  await act(async () => { tree.unmount(); });
});

test('progress and failure remain visible for an explicit retry', async () => {
  let fail = () => {};
  native.installSttModel.mockImplementationOnce(() => new Promise((_resolve, reject) => { fail = reject; }));
  let tree;
  await act(async () => { tree = Renderer.create(<Harness />); });
  await act(async () => { await speech.start(); });
  let installPromise;
  await act(async () => { installPromise = speech.install(); });
  await act(async () => { DeviceEventEmitter.emit('GentleeSttStatus', {
    state: 'downloading', progress: {fileIndex: 1, fileCount: 3, bytes: 100, totalBytes: 200},
  }); });
  expect(speech.modelStatus.progress.bytes).toBe(100);
  await act(async () => { fail(new Error('Network interrupted')); await installPromise; });
  expect(speech.installState).toBe('failed');
  expect(speech.modelStatus.error).toBe('Network interrupted');
  await act(async () => { await speech.install(); });
  expect(native.installSttModel).toHaveBeenCalledTimes(2);
  expect(speech.installState).toBe('installed');
  await act(async () => { tree.unmount(); });
});

test('installed model starts one session and transcript waits for confirm', async () => {
  native.getSttModelStatus.mockResolvedValue({installed: true, state: 'installed'});
  let tree;
  await act(async () => { tree = Renderer.create(<Harness />); });
  await act(async () => { await speech.start(); await speech.start(); });
  expect(native.startOverlayDictation).toHaveBeenCalledTimes(1);
  const id = native.startOverlayDictation.mock.calls[0][0];
  await act(async () => { DeviceEventEmitter.emit('GentleeOverlayDictation', {id, state: 'result', text: 'hello world'}); });
  expect(transcript).toBeNull();
  expect(speech.phase).toBe('review');
  await act(async () => { speech.confirm(); });
  expect(transcript).toBe('hello world');
  await act(async () => { tree.unmount(); });
});
