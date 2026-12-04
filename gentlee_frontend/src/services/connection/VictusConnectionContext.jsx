import React, {createContext, useCallback, useContext, useEffect, useMemo, useState} from 'react';
import {DeviceEventEmitter, NativeModules, Platform} from 'react-native';

const bridge = NativeModules.GentleeVictusConnection;
const Context = createContext(null);
const initial = {state: 'discovering', message: 'Searching for a local server', paired: false, backendOnline: false};

export function VictusConnectionProvider({children}) {
  const [status, setStatus] = useState(initial);
  const [candidates, setCandidates] = useState([]);

  useEffect(() => {
    if (Platform.OS !== 'android' || !bridge) {
      setStatus({...initial, state: 'unavailable', message: 'Local connection is available on Android'});
      return undefined;
    }
    let active = true;
    const listener = DeviceEventEmitter.addListener('GentleeConnection', update => {
      if (!active) return;
      setStatus(update);
      if (update?.candidate) {
        const next = update.candidate;
        setCandidates(items => [...items.filter(item => `${item.host}:${item.port}` !== `${next.host}:${next.port}`), next]);
      }
      if (update?.state === 'connected') setCandidates([]);
    });
    bridge.getSnapshot().then(value => {if (active) setStatus(value);}).catch(() => {});
    bridge.startDiscovery().catch(() => {
      if (active) setStatus({...initial, state: 'unreachable', message: 'Could not start local discovery'});
    });
    return () => {active = false; listener.remove(); bridge.stopDiscovery().catch(() => {});};
  }, []);

  const refresh = useCallback(async () => {
    setCandidates([]);
    if (!bridge) return;
    const result = await bridge.startDiscovery();
    setStatus(result);
  }, []);
  const manual = useCallback(async (host, port) => {
    if (!bridge) throw Error('Android connection bridge is unavailable');
    const result = await bridge.verifyEndpoint(host, Number(port), 'manual');
    setStatus(result);
    return result;
  }, []);
  const pair = useCallback(async candidate => {
    if (!bridge) throw Error('Android connection bridge is unavailable');
    const result = await bridge.confirmPairing(candidate.host, candidate.port, candidate.serverId, candidate.fingerprint, candidate.source);
    setStatus(result);
    setCandidates([]);
    return result;
  }, []);
  const forget = useCallback(async () => {
    if (!bridge) return;
    const result = await bridge.forgetServer();
    setStatus(result);
    setCandidates([]);
  }, []);

  const value = useMemo(() => ({status, candidates, refresh, manual, pair, forget}), [status, candidates, refresh, manual, pair, forget]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useVictusConnection() {
  const value = useContext(Context);
  if (!value) throw Error('VictusConnectionProvider is missing');
  return value;
}
