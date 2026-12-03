import React, {useEffect, useState} from 'react';
import {Alert, DeviceEventEmitter, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import Icon from '../common/Icon';
import COLORS from '../../constants/colors';
import {modelOptions} from '../../data/companionData';
import {DEVICE_RESOURCE_NOTE} from '../../services/IntelligenceModeService';
import {localAI} from '../../services/ChatResponseService';

const DETAILS = {
  flash: {subtitle: 'Fast · lower RAM', icon: 'zap', color: '#07977C', background: '#DDF4EC'},
  deepmind: {subtitle: 'High quality · more RAM', icon: 'sparkle', color: '#7044D5', background: '#EEE6FB'},
  qwen25_trial: {subtitle: 'Trial · import local GGUF', icon: 'sparkle', color: '#32679D', background: '#E1ECF6'},
};

export default function ModelPacks({intelligenceMode, onSelectMode}) {
  const [packs, setPacks] = useState({});
  const [progress, setProgress] = useState({});
  const [notice, setNotice] = useState('');
  useEffect(() => {
    let mounted = true;
    const refresh = () => localAI?.status().then(raw => {
      if (mounted) setPacks(JSON.parse(raw).packs);
    }).catch(error => { if (mounted) setNotice(error.message); });
    refresh();
    const status = DeviceEventEmitter.addListener('GentleePacksChanged', refresh);
    const sub = DeviceEventEmitter.addListener('GentleePackProgress', raw => {
      const event = JSON.parse(raw);
      setProgress(prev => ({...prev, [event.id]: Math.floor(100 * event.bytes / event.total)}));
    });
    return () => { mounted = false; status.remove(); sub.remove(); };
  }, []);
  const run = (id, remove) => {
    setNotice('');
    setProgress(prev => ({...prev, [id]: 0}));
    (remove ? localAI.removePack(id) : id === 'qwen25_trial' ? localAI.importQwenTrial() : localAI.download(id))
      .catch(error => { if (error?.code !== 'IMPORT_CANCELLED') setNotice(error.message); })
      .finally(() => {
        setProgress(prev => { const next = {...prev}; delete next[id]; return next; });
        DeviceEventEmitter.emit('GentleePacksChanged');
      });
  };
  const auto = modelOptions.find(option => option.id === 'auto');

  return <View style={styles.content}>
    <Text style={styles.heading}>Select Intelligence Model</Text>
    <TouchableOpacity style={[styles.autoCard, intelligenceMode === 'auto' ? styles.selectedCard : styles.autoNeutral]}
      onPress={() => onSelectMode('auto')} accessibilityRole="button" accessibilityLabel={auto.label}
      accessibilityState={{selected: intelligenceMode === 'auto'}}>
      <View style={styles.autoText}>
        <Text style={styles.title}>{auto.label}</Text>
        <Text style={styles.subtitle}>Adapts to your device · <Text style={styles.recommended}>Recommended</Text></Text>
      </View>
      {intelligenceMode === 'auto' && <Icon name="check" size={22} color={COLORS.primary} strokeWidth={2.8} />}
    </TouchableOpacity>

    {['flash', 'deepmind', 'qwen25_trial'].map(id => {
      const pack = packs[id];
      if (!pack) return null;
      const detail = DETAILS[id];
      const label = modelOptions.find(option => option.id === id).label;
      const selected = intelligenceMode === id;
      const removing = pack.installed && progress[id] != null;
      const busy = progress[id] != null || pack.downloading;
      const action = removing ? 'Removing…' : busy ? (id === 'qwen25_trial' ? `Import ${progress[id] || 0}%` : `Pause ${progress[id] || 0}%`) : pack.installed ? 'Remove' : id === 'qwen25_trial' ? 'Import' : 'Download';
      return <View key={id} style={[styles.assetRow, selected && styles.selectedCard]}>
        <View style={[styles.iconTile, {backgroundColor: detail.background}]}>
          <Icon name={detail.icon} size={22} color={detail.color} strokeWidth={2.3} />
        </View>
        <TouchableOpacity style={styles.assetInfo} onPress={() => onSelectMode(id)}
          accessibilityRole="button" accessibilityLabel={`Select ${label}`} accessibilityState={{selected}}>
          <View style={styles.titleLine}>
            <Text style={styles.title}>{label}</Text>
            {pack.installed && <Text style={styles.installed}>✓ Installed</Text>}
            {selected && <Icon name="check" size={16} color={COLORS.primary} strokeWidth={2.7} />}
          </View>
          <Text style={styles.subtitle}>{detail.subtitle} · {Math.ceil(pack.bytes / 1000000)} MB</Text>
          {pack.installed && pack.reason ? <Text style={styles.reason}>{pack.reason}</Text> : null}
        </TouchableOpacity>
        <TouchableOpacity style={[styles.action, pack.installed && !busy ? styles.removeAction : styles.downloadAction, removing && styles.disabledAction]}
          onPress={() => busy ? (removing || id === 'qwen25_trial' ? null : localAI.pausePack(id)) : pack.installed ?
            Alert.alert('Remove ' + label + '?', id === 'qwen25_trial' ? 'You can import the verified file again.' : 'You can download it again.', [{text: 'Cancel'}, {text: 'Remove', onPress: () => run(id, true)}]) : run(id, false)}
          disabled={removing} accessibilityRole="button" accessibilityLabel={`${action} ${label}`}>
          {!removing && <Icon name={pack.installed && !busy ? 'trash' : 'download'} size={17}
            color={pack.installed && !busy ? '#B3261E' : COLORS.white} strokeWidth={2.3} />}
          <Text style={[styles.actionText, pack.installed && !busy && styles.removeText]}>{action}</Text>
        </TouchableOpacity>
      </View>;
    })}
    {notice ? <Text accessibilityLiveRegion="polite" style={styles.error}>{notice}</Text> : null}
    <View style={styles.resourceNote}>
      <Icon name="sparkle" size={17} color={COLORS.textSecondary} />
      <Text style={styles.resourceText}>{DEVICE_RESOURCE_NOTE}</Text>
    </View>
    <Text style={styles.attribution}>Qwen3.5 by Qwen · GGUF by bartowski · Qwen2.5 trial by Qwen · Apache 2.0</Text>
  </View>;
}

const styles = StyleSheet.create({
  content: {paddingHorizontal: 16, paddingTop: 20, paddingBottom: 64, gap: 8},
  heading: {fontFamily: 'Roboto', fontSize: 20, fontWeight: '700', color: COLORS.textPrimary, marginBottom: 4},
  autoCard: {minHeight: 72, borderRadius: 18, backgroundColor: '#E5F0FC', borderWidth: 1, borderColor: '#C9DEF5', paddingHorizontal: 16, paddingVertical: 13, flexDirection: 'row', alignItems: 'center', gap: 8},
  autoNeutral: {backgroundColor: COLORS.surface, borderColor: COLORS.border},
  selectedCard: {backgroundColor: '#E5F0FC', borderColor: '#A9CDF2', borderWidth: 1.5},
  autoText: {flex: 1, gap: 2},
  assetRow: {minHeight: 76, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface},
  iconTile: {width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center'},
  assetInfo: {flex: 1, minWidth: 0, justifyContent: 'center', gap: 2, paddingVertical: 4},
  titleLine: {flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 5},
  title: {fontFamily: 'Roboto', fontSize: 15.5, fontWeight: '700', color: COLORS.textPrimary},
  subtitle: {fontFamily: 'Roboto', fontSize: 12, lineHeight: 17, color: COLORS.textSecondary},
  recommended: {fontFamily: 'Roboto', color: COLORS.primary, fontWeight: '700'},
  installed: {fontFamily: 'Roboto', fontSize: 11, fontWeight: '700', color: '#178154', backgroundColor: '#E4F5EB', borderRadius: 12, overflow: 'hidden', paddingHorizontal: 6, paddingVertical: 2, alignSelf: 'flex-start'},
  reason: {fontFamily: 'Roboto', fontSize: 11, color: COLORS.textSecondary},
  action: {minWidth: 98, minHeight: 44, paddingHorizontal: 10, borderRadius: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5},
  downloadAction: {backgroundColor: COLORS.primary},
  removeAction: {backgroundColor: '#FCEBEB'},
  disabledAction: {opacity: 0.6},
  actionText: {fontFamily: 'Roboto', fontSize: 13, fontWeight: '700', color: COLORS.white},
  removeText: {color: '#B3261E'},
  resourceNote: {flexDirection: 'row', alignItems: 'flex-start', gap: 9, borderRadius: 18, backgroundColor: '#E8F1FB', padding: 14, marginTop: 1},
  resourceText: {fontFamily: 'Roboto', flex: 1, color: COLORS.textSecondary, fontSize: 12.5, lineHeight: 18},
  attribution: {fontFamily: 'Roboto', color: COLORS.textSecondary, fontSize: 10.5, lineHeight: 14, paddingHorizontal: 4},
  error: {fontFamily: 'Roboto', fontSize: 12, color: '#B3261E', paddingHorizontal: 4},
});
