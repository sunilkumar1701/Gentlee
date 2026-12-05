import React, {useCallback, useEffect, useRef, useState} from 'react';
import {StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import Icon from '../common/Icon';
import COLORS from '../../constants/colors';
import {useVictusConnection} from '../../services/connection/VictusConnectionContext';
import {fetchIntelligenceStatus} from '../../services/connection/VictusApi';

function Detail({label, value}) {
  return <View style={styles.detail}><Text style={styles.detailLabel}>{label}</Text><Text style={styles.detailValue}>{value}</Text></View>;
}

// Existing bottom-sheet entry point, now read-only server-managed intelligence.
export default function ModelPacks({onConnectionSettings}) {
  const {status, refresh: refreshConnection} = useVictusConnection();
  const connected = status.state === 'connected' && status.paired && status.backendOnline;
  const serverKey = connected ? `${status.serverId}|${status.fingerprint}|${status.host}|${status.port}` : '';
  const [model, setModel] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const request = useRef(null);
  const sequence = useRef(0);

  const load = useCallback(() => {
    request.current?.abort();
    const revision = ++sequence.current;
    setModel(null);
    setNotice('');
    if (!serverKey) {setBusy(false); return;}
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    fetchIntelligenceStatus(controller.signal)
      .then(value => {if (sequence.current === revision) setModel(value);})
      .catch(error => {if (sequence.current === revision && !controller.signal.aborted) setNotice(error.message);})
      .finally(() => {if (sequence.current === revision) setBusy(false);});
  }, [serverKey]);

  useEffect(() => {
    load();
    return () => {sequence.current += 1; request.current?.abort();};
  }, [load]);

  const modelStatus = !connected ? 'Unknown' : busy ? 'Checking' :
    model?.status === 'ready' ? 'Ready' : model?.status === 'busy' ? 'Busy' :
    model?.status === 'unavailable' ? 'Unavailable' : 'Unknown';
  const connectionLabel = connected ? 'Connected' : status.state === 'pairing_required' ? 'Not paired' : 'Disconnected';

  return <View style={styles.content}>
    <Text style={styles.heading}>Gentlee Intelligence</Text>
    <Text style={styles.subtitle}>Powered by your local AI server</Text>

    <View style={styles.serverCard}>
      <Icon name="link" size={24} color={COLORS.primary} />
      <View style={styles.serverText}>
        <Text style={styles.title}>{connected ? 'HP Victus' : 'Local AI server'}</Text>
        <Text style={[styles.subtitle, connected && styles.good]}>{connectionLabel}{connected ? ' · Trusted server' : ''}</Text>
      </View>
    </View>

    <View style={styles.modelCard}>
      <View style={styles.modelHeader}>
        <Icon name="sparkle" size={24} color="#7044D5" />
        <View style={styles.serverText}>
          <Text style={styles.title}>{model?.display_name || 'Server-managed model'}</Text>
          <Text style={styles.subtitle}>{model?.quantization ? `${model.quantization} · ` : ''}Server-managed model</Text>
        </View>
        <Text style={[styles.badge, modelStatus === 'Ready' && styles.ready]}>{modelStatus}</Text>
      </View>
      <View style={styles.divider} />
      <Detail label="Inference engine" value={model?.engine === 'ollama' ? 'Ollama' : 'Unknown'} />
      <Detail label="Execution" value={model?.execution === 'local_server' ? 'Local AI server' : 'Unknown'} />
      <Detail label="Model management" value="Server-managed" />
      <Detail label="Context window" value={Number.isInteger(model?.context_window) ? `${model.context_window.toLocaleString()} tokens` : 'Unknown'} />
    </View>

    <View style={styles.infoCard}>
      <Text style={styles.infoTitle}>Local-network intelligence</Text>
      <Text style={styles.infoText}>AI processing takes place on your paired computer. No reasoning model download is required on your phone.</Text>
    </View>
    {notice ? <Text accessibilityLiveRegion="polite" style={styles.notice}>{notice}</Text> : null}
    {!connected && onConnectionSettings ? <TouchableOpacity onPress={onConnectionSettings} accessibilityRole="button"><Text style={styles.action}>Connection settings</Text></TouchableOpacity> : null}
    <TouchableOpacity onPress={() => connected ? load() : refreshConnection().catch(() => setNotice('Could not reconnect to Victus.'))} accessibilityRole="button" accessibilityLabel={connected ? 'Refresh server status' : 'Reconnect to server'}>
      <Text style={styles.action}>{connected ? 'Refresh server status' : 'Reconnect to server'}</Text>
    </TouchableOpacity>
  </View>;
}

const styles = StyleSheet.create({
  content: {paddingHorizontal: 16, paddingTop: 20, paddingBottom: 42, gap: 12},
  heading: {fontFamily: 'Roboto', fontSize: 20, fontWeight: '700', color: COLORS.textPrimary},
  subtitle: {fontFamily: 'Roboto', fontSize: 13, color: COLORS.textSecondary, lineHeight: 19},
  serverCard: {flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 18, backgroundColor: '#E5F0FC', borderWidth: 1, borderColor: '#A9CDF2', padding: 16},
  serverText: {flex: 1, gap: 3},
  title: {fontFamily: 'Roboto', fontSize: 16, fontWeight: '700', color: COLORS.textPrimary},
  good: {color: '#178154'},
  modelCard: {borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface, padding: 16, gap: 10},
  modelHeader: {flexDirection: 'row', alignItems: 'center', gap: 12},
  badge: {fontFamily: 'Roboto', color: COLORS.textSecondary, backgroundColor: '#EDF1F5', borderRadius: 12, overflow: 'hidden', paddingHorizontal: 9, paddingVertical: 4},
  ready: {color: '#0B8753', backgroundColor: '#D9F3E5'},
  divider: {height: 1, backgroundColor: COLORS.border, marginVertical: 4},
  detail: {flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 3},
  detailLabel: {fontFamily: 'Roboto', fontSize: 13, color: COLORS.textSecondary},
  detailValue: {fontFamily: 'Roboto', fontSize: 13, color: COLORS.textPrimary, textAlign: 'right'},
  infoCard: {borderRadius: 18, backgroundColor: '#E8F1FB', padding: 15, gap: 6},
  infoTitle: {fontFamily: 'Roboto', fontSize: 14, fontWeight: '700', color: COLORS.textPrimary},
  infoText: {fontFamily: 'Roboto', fontSize: 13, color: COLORS.textSecondary, lineHeight: 19},
  notice: {fontFamily: 'Roboto', fontSize: 12, color: '#B3261E'},
  action: {fontFamily: 'Roboto', fontSize: 14, color: COLORS.primary, fontWeight: '700', textAlign: 'center', paddingVertical: 10},
});
