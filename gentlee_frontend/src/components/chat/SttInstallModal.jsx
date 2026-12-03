import React from 'react';
import {ActivityIndicator, Modal, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import COLORS from '../../constants/colors';

export default function SttInstallModal({speech}) {
  const {installState, modelStatus, install, dismissInstall} = speech;
  const progress = modelStatus?.progress;
  const busy = installState === 'installing';
  const complete = installState === 'installed';
  const failed = installState === 'failed';
  const filePercent = progress?.totalBytes > 0
    ? Math.floor(100 * progress.bytes / progress.totalBytes) : null;
  return <Modal visible={!!installState} transparent animationType="fade" onRequestClose={dismissInstall}>
    <View style={styles.scrim}>
      <View style={styles.card}>
        <Text style={styles.title}>Install voice recognition</Text>
        <Text style={styles.model}>Moonshine v2 Small Streaming</Text>
        <Text style={styles.description}>Download the voice recognition model once to use speech-to-text offline. The model is stored on your phone.</Text>
        {!busy && !complete && <Text style={styles.note}>Internet is required for the initial download. {modelStatus?.downloadBytes ? `${(modelStatus.downloadBytes / 1048576).toFixed(1)} MiB download.` : 'Download size unavailable.'}</Text>}
        {busy && <View style={styles.progress}>
          <ActivityIndicator color={COLORS.primary} />
          <Text style={styles.description}>{progress ? `File ${progress.fileIndex} of ${progress.fileCount}${filePercent == null ? '' : ` · ${filePercent}%`}` : 'Preparing download…'}</Text>
          {progress?.totalBytes > 0 && <Text style={styles.note}>{(progress.bytes / 1048576).toFixed(1)} / {(progress.totalBytes / 1048576).toFixed(1)} MiB for current file</Text>}
        </View>}
        {complete && <Text style={styles.success}>Installed — ready to use. Tap the microphone again to start.</Text>}
        {failed && <Text style={styles.error}>{modelStatus?.error || 'Download failed. Check your connection and free space, then retry.'}</Text>}
        <View style={styles.actions}>
          <TouchableOpacity onPress={dismissInstall} style={styles.cancel} accessibilityRole="button">
            <Text style={styles.cancelText}>{busy ? 'Continue in app' : complete ? 'Done' : 'Cancel'}</Text>
          </TouchableOpacity>
          {!busy && !complete && <TouchableOpacity onPress={install} style={styles.install} accessibilityRole="button">
            <Text style={styles.installText}>{failed ? 'Retry' : 'Install'}</Text>
          </TouchableOpacity>}
        </View>
      </View>
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  scrim: {flex: 1, backgroundColor: '#0008', justifyContent: 'center', padding: 24},
  card: {backgroundColor: COLORS.surface, borderRadius: 22, padding: 22, gap: 12},
  title: {color: COLORS.textPrimary, fontSize: 21, fontWeight: '700'},
  model: {color: COLORS.primary, fontSize: 16, fontWeight: '700'},
  description: {color: COLORS.textSecondary, fontSize: 14, lineHeight: 20},
  note: {color: COLORS.textMuted, fontSize: 12, lineHeight: 17},
  progress: {gap: 8, alignItems: 'flex-start'},
  success: {color: '#178154', fontSize: 14, fontWeight: '700'},
  error: {color: '#B3261E', fontSize: 13},
  actions: {flexDirection: 'row', justifyContent: 'flex-end', gap: 12, marginTop: 8},
  cancel: {padding: 12},
  cancelText: {color: COLORS.textSecondary, fontWeight: '700'},
  install: {paddingHorizontal: 20, paddingVertical: 12, borderRadius: 14, backgroundColor: COLORS.primary},
  installText: {color: COLORS.white, fontWeight: '700'},
});
