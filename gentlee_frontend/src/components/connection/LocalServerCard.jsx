import React, {useState} from 'react';
import {Alert, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View} from 'react-native';
import Icon from '../common/Icon';
import COLORS from '../../constants/colors';
import LAYOUT from '../../constants/layout';
import {useVictusConnection} from '../../services/connection/VictusConnectionContext';

const LABELS = {
  no_wifi: 'Disconnected',
  discovering: 'Searching',
  resolving: 'Resolving',
  checking_health: 'Checking server',
  pairing_required: 'Pairing required',
  connected: 'Connected',
  reconnecting: 'Reconnecting',
  unreachable: 'Disconnected',
  identity_mismatch: 'Identity mismatch',
  permission_denied: 'Discovery unavailable',
  unavailable: 'Unavailable',
};

function Detail({label, value, good = false}) {
  return <View style={styles.detail}><Text style={styles.detailLabel}>{label}</Text><Text style={[styles.detailValue, good && styles.good]}>{value}</Text></View>;
}

export default function LocalServerCard() {
  const {status, candidates, refresh, manual, pair, forget} = useVictusConnection();
  const [manualOpen, setManualOpen] = useState(false);
  const [chosen, setChosen] = useState(null);
  const [host, setHost] = useState('');
  const [port, setPort] = useState('8000');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const connected = status.state === 'connected';
  const found = status.state === 'pairing_required';
  const visibleCandidates = candidates.length ? candidates : found && status.host && status.fingerprint ? [{host: status.host, port: status.port, source: status.source, serverId: status.serverId, fingerprint: status.fingerprint}] : [];
  const visibleCandidate = found ? (status.host ? status : visibleCandidates[0]) : null;
  const address = (connected ? status.host : visibleCandidate?.host) || (status.lastHost ? `${status.lastHost} (last known)` : 'Not available');
  const displayPort = (connected ? status.port : visibleCandidate?.port) || status.lastPort || 0;
  const connectionSource = connected ? status.source : visibleCandidate?.source;
  const discovery = connected || found
    ? connectionSource === 'manual' ? 'Manual' : connectionSource === 'dns' ? 'Local DNS fallback' : connectionSource === 'last_known' ? 'Verified saved address' : 'Automatic (mDNS)'
    : status.state === 'discovering' ? 'Searching' : 'Unavailable';

  const doManual = async () => {
    setError('');
    if (!/^(?:\d{1,3}\.){3}\d{1,3}$/.test(host.trim()) || !/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535) {
      setError('Enter a local IPv4 address and a port from 1 to 65535.');
      return;
    }
    setBusy(true);
    try {
      await manual(host.trim(), port);
      setManualOpen(false);
    } catch (failure) {
      setError(failure.message || 'The server could not be verified.');
    } finally {setBusy(false);}
  };

  const doPair = async () => {
    if (!chosen) return;
    setBusy(true);
    setError('');
    try {
      await pair(chosen);
      setChosen(null);
    } catch (failure) {setError(failure.message || 'Pairing failed. Check the fingerprint again.');}
    finally {setBusy(false);}
  };

  const confirmForget = () => Alert.alert('Forget trusted server?', 'Gentlee will require a new fingerprint comparison before trusting a server again.', [
    {text: 'Cancel', style: 'cancel'},
    {text: 'Forget server', style: 'destructive', onPress: () => forget().catch(() => setError('Could not forget the server.'))},
  ]);

  return <View style={styles.group}>
    <Text style={styles.groupLabel}>LOCAL AI SERVER</Text>
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.iconBox}><Icon name="link" size={23} color={COLORS.primary} /></View>
        <View style={styles.headerText}><Text style={styles.title}>{status.paired ? 'HP Victus' : 'Local AI Server'}</Text><Text style={styles.subtitle}>Gentlee backend</Text></View>
        <Text style={[styles.state, connected && styles.good, status.state === 'identity_mismatch' && styles.bad]}>{LABELS[status.state] || 'Unknown'}</Text>
      </View>
      <View style={styles.divider} />
      <Detail label="Connection" value={connected || found ? 'Local Wi-Fi' : 'Not connected'} />
      <Detail label="Discovery" value={discovery} />
      <Detail label="Server IP" value={address} />
      <Detail label="Port" value={displayPort ? String(displayPort) : 'Not available'} />
      <Detail label="Backend" value={connected || found ? 'Online' : 'Not verified'} good={connected || found} />
      <Detail label="AI Model" value="Not configured" />
      <Detail label="Pairing" value={connected ? 'Trusted server' : found ? 'Pairing required' : status.paired ? 'Previously paired' : 'Not paired'} good={connected} />
      <Text style={styles.message}>{status.message}</Text>
      {found && !status.paired && visibleCandidates.map(candidate => <Pressable key={`${candidate.host}:${candidate.port}`} style={styles.candidate} onPress={() => {setError(''); setChosen(candidate);}} accessibilityRole="button" accessibilityLabel={`Pair server at ${candidate.host} port ${candidate.port}`}>
        <Text style={styles.candidateText}>Server found at {candidate.host}:{candidate.port}</Text><Icon name="chevron-right" size={17} color={COLORS.primary} />
      </Pressable>)}
      <View style={styles.divider} />
      <View style={styles.actions}>
        <Pressable style={styles.action} onPress={() => refresh().catch(() => setError('Could not refresh discovery.'))} accessibilityRole="button" accessibilityLabel="Refresh local server connection"><Icon name="retry" size={17} color={COLORS.primaryDark} /><Text style={styles.actionText}>Refresh</Text></Pressable>
        <Pressable style={styles.action} onPress={() => {setError(''); setHost(status.lastHost || ''); setManualOpen(true);}} accessibilityRole="button" accessibilityLabel="Enter manual server address"><Text style={styles.actionText}>Manual connection</Text></Pressable>
      </View>
      {status.paired && <Pressable style={styles.forget} onPress={confirmForget} accessibilityRole="button" accessibilityLabel="Forget trusted server"><Text style={styles.forgetText}>Forget server</Text></Pressable>}
      {!!error && !manualOpen && !chosen && <Text style={styles.error}>{error}</Text>}
    </View>
    <Text style={styles.hint}>Verify the full fingerprint on Victus before trusting a server. Connection checks use local Wi-Fi only.</Text>

    <Modal visible={manualOpen} transparent animationType="fade" onRequestClose={() => setManualOpen(false)}>
      <KeyboardAvoidingView style={styles.modalBackdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.modalCard}>
          <Text style={styles.modalTitle}>Manual connection</Text>
          <Text style={styles.modalInfo}>Enter the current Victus Wi-Fi IPv4 and port. This uses the same health and identity checks as automatic discovery.</Text>
          <Text style={styles.inputLabel}>Server IPv4</Text>
          <TextInput style={styles.input} value={host} onChangeText={setHost} autoCapitalize="none" autoCorrect={false} keyboardType="numeric" placeholder="IPv4 address" placeholderTextColor={COLORS.textMuted} accessibilityLabel="Server IPv4 address" />
          <Text style={styles.inputLabel}>Port</Text>
          <TextInput style={styles.input} value={port} onChangeText={setPort} keyboardType="number-pad" accessibilityLabel="Server port" />
          {!!error && <Text style={styles.error}>{error}</Text>}
          <View style={styles.modalActions}><Pressable style={styles.modalButton} onPress={() => setManualOpen(false)}><Text style={styles.actionText}>Cancel</Text></Pressable><Pressable style={styles.modalButton} onPress={doManual} disabled={busy}><Text style={styles.actionText}>{busy ? 'Checking…' : 'Connect'}</Text></Pressable></View>
        </View>
      </KeyboardAvoidingView>
    </Modal>

    <Modal visible={!!chosen} transparent animationType="fade" onRequestClose={() => setChosen(null)}>
      <View style={styles.modalBackdrop}><View style={styles.modalCard}>
        <Text style={styles.modalTitle}>Pair trusted server</Text>
        <Text style={styles.modalInfo}>On Victus, run scripts\show-server-fingerprint.ps1 in its backend folder. Compare the entire fingerprint below before confirming.</Text>
        <Text style={styles.inputLabel}>{chosen?.host}:{chosen?.port}</Text>
        <Text selectable style={styles.fingerprint}>{chosen?.fingerprint?.match(/.{1,4}/g)?.join(' ')}</Text>
        {!!error && <Text style={styles.error}>{error}</Text>}
        <View style={styles.modalActions}><Pressable style={styles.modalButton} onPress={() => setChosen(null)}><Text style={styles.actionText}>Cancel</Text></Pressable><Pressable style={styles.modalButton} onPress={doPair} disabled={busy}><Text style={styles.actionText}>{busy ? 'Verifying…' : 'Fingerprints match — Pair'}</Text></Pressable></View>
      </View></View>
    </Modal>
  </View>;
}

const styles = StyleSheet.create({
  group: {gap: 7}, groupLabel: {fontSize: 11, fontWeight: '600', color: COLORS.textMuted, paddingHorizontal: 4, letterSpacing: 0.5},
  card: {backgroundColor: COLORS.surface, borderRadius: LAYOUT.radiusLg, borderWidth: 1, borderColor: COLORS.border, padding: 16, gap: 6, ...LAYOUT.cardElevation},
  header: {flexDirection: 'row', alignItems: 'center', minHeight: 66, gap: 12}, iconBox: {width: 48, height: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.primarySoft},
  headerText: {flex: 1}, title: {fontSize: 17, fontWeight: '700', color: COLORS.textPrimary}, subtitle: {fontSize: 12, color: COLORS.textSecondary, marginTop: 2},
  state: {fontSize: 12, fontWeight: '700', color: COLORS.textSecondary, maxWidth: 105, textAlign: 'right'}, good: {color: COLORS.success}, bad: {color: COLORS.error},
  divider: {height: 1, backgroundColor: COLORS.borderLight, marginVertical: 7}, detail: {minHeight: 34, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 14},
  detailLabel: {color: COLORS.textSecondary, fontSize: 13}, detailValue: {color: COLORS.textPrimary, fontSize: 13, fontWeight: '600', flex: 1, textAlign: 'right'},
  message: {color: COLORS.textSecondary, fontSize: 12, marginTop: 6, lineHeight: 17}, hint: {color: COLORS.textSecondary, fontSize: 11, paddingHorizontal: 5, lineHeight: 16},
  actions: {flexDirection: 'row', gap: 8}, action: {minHeight: 48, flex: 1, borderRadius: 12, backgroundColor: COLORS.surfaceSoft, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8}, actionText: {color: COLORS.primaryDark, fontWeight: '600', fontSize: 13, textAlign: 'center'},
  forget: {minHeight: 44, alignItems: 'center', justifyContent: 'center'}, forgetText: {color: COLORS.error, fontSize: 13}, candidate: {minHeight: 45, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: COLORS.primarySoft, borderRadius: 10, paddingHorizontal: 12}, candidateText: {color: COLORS.primaryDark, fontSize: 12, fontWeight: '600'},
  modalBackdrop: {flex: 1, backgroundColor: COLORS.backdrop, alignItems: 'center', justifyContent: 'center', padding: 20}, modalCard: {width: '100%', maxWidth: 430, borderRadius: 18, padding: 20, backgroundColor: COLORS.surface, gap: 10},
  modalTitle: {fontSize: 18, fontWeight: '700', color: COLORS.textPrimary}, modalInfo: {fontSize: 12, lineHeight: 18, color: COLORS.textSecondary}, inputLabel: {fontSize: 12, fontWeight: '600', color: COLORS.textPrimary},
  input: {minHeight: 46, borderRadius: 10, borderWidth: 1, borderColor: COLORS.border, paddingHorizontal: 12, color: COLORS.textPrimary, backgroundColor: COLORS.surface},
  modalActions: {flexDirection: 'row', gap: 8, marginTop: 6}, modalButton: {minHeight: 48, flex: 1, backgroundColor: COLORS.surfaceSoft, borderRadius: 10, justifyContent: 'center', paddingHorizontal: 7},
  fingerprint: {fontSize: 13, lineHeight: 22, color: COLORS.textPrimary, fontWeight: '700', letterSpacing: 1}, error: {fontSize: 12, color: COLORS.error},
});
