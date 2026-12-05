import {NativeModules} from 'react-native';

const connectionBridge = () => NativeModules.GentleeVictusConnection;
const CHAT_TIMEOUT_MS = 210000;
const STATUS_TIMEOUT_MS = 5000;

function trusted(snapshot) {
  return snapshot?.state === 'connected' && snapshot.paired === true &&
    snapshot.backendOnline === true && !!snapshot.host && Number(snapshot.port) > 0 &&
    !!snapshot.serverId && !!snapshot.fingerprint;
}

function identity(snapshot) {
  return `${snapshot.serverId}|${snapshot.fingerprint}|${snapshot.host}|${snapshot.port}`;
}

export async function currentServer() {
  const bridge = connectionBridge();
  if (!bridge?.getSnapshot) throw new Error('Local server connection is unavailable. Reconnect to Victus.');
  const snapshot = await bridge.getSnapshot();
  if (!trusted(snapshot)) throw new Error('Connect to your trusted Victus server before sending.');
  return {snapshot, base: `http://${snapshot.host}:${snapshot.port}`};
}

async function request(path, options, timeoutMs, outerSignal) {
  const bridge = connectionBridge();
  if (outerSignal?.aborted) throw new Error('Request stopped. Victus may still finish processing.');
  const {snapshot, base} = await currentServer();
  if (outerSignal?.aborted) throw new Error('Request stopped. Victus may still finish processing.');
  const controller = new AbortController();
  const cancel = () => controller.abort();
  outerSignal?.addEventListener('abort', cancel);
  const timer = setTimeout(cancel, timeoutMs);
  try {
    const response = await fetch(base + path, {...options, signal: controller.signal});
    const body = await response.json().catch(() => null);
    const current = await bridge.getSnapshot();
    if (outerSignal?.aborted) throw new Error('Request stopped. Victus may still finish processing.');
    if (!trusted(current) || identity(current) !== identity(snapshot)) {
      throw new Error('The trusted server connection changed. Reconnect and try again.');
    }
    return {response, body};
  } catch (error) {
    if (controller.signal.aborted) {
      throw new Error(outerSignal?.aborted ? 'Request stopped. Victus may still finish processing.' : 'Local AI timed out. Try again.');
    }
    if (error instanceof TypeError) throw new Error('Unable to reach the paired server.');
    throw error;
  } finally {
    clearTimeout(timer);
    outerSignal?.removeEventListener('abort', cancel);
  }
}

export async function fetchIntelligenceStatus(signal) {
  const {response, body} = await request('/v1/intelligence', {method: 'GET'}, STATUS_TIMEOUT_MS, signal);
  if (response.status === 404) throw new Error('Server intelligence status needs a backend update.');
  if (!response.ok || !body || !['ready', 'unavailable', 'unknown', 'busy'].includes(body.status)) {
    throw new Error('Server intelligence status is unknown.');
  }
  return body;
}

const ERRORS = {
  SERVER_BUSY: 'Local AI is busy. Try again shortly.',
  LOW_MEMORY: 'Victus is low on available memory.',
  MODEL_UNAVAILABLE: 'The local AI model is unavailable. Check Ollama on Victus.',
  MODEL_TIMEOUT: 'Local AI timed out. Try again.',
  MESSAGE_TOO_LARGE: 'Message is too long for the local AI.',
  INVALID_MESSAGE: 'Enter a valid text message.',
  MODEL_RESPONSE_ERROR: 'Local AI returned no final answer. Try again.',
};

export async function sendVictusMessage(message, signal) {
  const {response, body} = await request('/v1/chat', {
    method: 'POST', headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({message}),
  }, CHAT_TIMEOUT_MS, signal);
  if (!response.ok) {
    const code = body?.detail?.code || body?.code;
    throw new Error(ERRORS[code] || (response.status === 404 ? 'Victus needs the Phase 3 backend update.' : 'Local AI could not answer. Try again.'));
  }
  if (typeof body?.response !== 'string' || !body.response.trim() || typeof body?.model !== 'string') {
    throw new Error('Local AI returned an invalid answer.');
  }
  return body;
}
