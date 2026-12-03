import React, {useCallback, useEffect, useState} from 'react';
import {AppState, ScrollView, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions} from 'react-native';
import Svg, {Polyline} from 'react-native-svg';
import Icon from '../../components/common/Icon';
import COLORS from '../../constants/colors';
import {useSettings} from '../../context/SettingsContext';
import {localAI} from '../../services/ChatResponseService';

const mib = bytes => bytes == null ? '—' : `${(bytes / 1048576).toFixed(0)} MB`;
const value = metric => metric?.available ? metric.value : null;
const thermalName = code => ({0: 'Normal', 1: 'Light', 2: 'Moderate', 3: 'Severe', 4: 'Critical', 5: 'Emergency', 6: 'Shutdown'})[code] || 'Unavailable';

export default function PerformanceScreen({onBack}) {
  const {companionMode, intelligenceMode} = useSettings();
  const {width} = useWindowDimensions();
  const [snapshot, setSnapshot] = useState(null);
  const [history, setHistory] = useState([]);
  const [error, setError] = useState('');
  const [graphWidth, setGraphWidth] = useState(280);
  const refresh = useCallback(async () => {
    try {
      const next = JSON.parse(await localAI.performance());
      if (typeof next.timestamp !== 'number' || !next.cpu) throw Error('Invalid telemetry sample');
      setSnapshot(next);
      setError('');
      if (next.cpu.available && Number.isFinite(next.cpu.value)) {
        setHistory(previous => [...previous, {time: next.timestamp, cpu: next.cpu.value}]
          .filter(point => point.time >= next.timestamp - 60000).slice(-60));
      }
    } catch (cause) { setError(cause.message || 'Performance data unavailable'); }
  }, []);
  useEffect(() => {
    let timer;
    const start = () => {
      if (timer) return;
      refresh();
      timer = setInterval(refresh, 2000);
    };
    const stop = () => { if (timer) clearInterval(timer); timer = undefined; };
    if (AppState.currentState === 'active') start();
    const listener = AppState.addEventListener('change', state => state === 'active' ? start() : stop());
    return () => { stop(); listener.remove(); };
  }, [refresh]);

  const cpu = value(snapshot?.cpu);
  const appPss = value(snapshot?.appPss);
  const totalRam = value(snapshot?.totalRam);
  const availableRam = value(snapshot?.availableRam);
  const battery = value(snapshot?.batteryLevel);
  const temperature = value(snapshot?.batteryTemp);
  const charging = value(snapshot?.charging);
  const thermal = value(snapshot?.thermal);
  const inference = snapshot?.lastInference;
  const lastRun = inference?.model === 'flash' ? 'Flash' : inference?.model === 'deepmind' ? 'DeepMind' : inference?.model === 'qwen25_trial' ? 'Qwen2.5 Trial' : 'Model';
  const graphMax = Math.max(100, Math.ceil(Math.max(...history.map(point => point.cpu), 0) / 100) * 100);
  const graphHeight = 76;
  const firstTime = history[0]?.time || 0;
  const points = history.map(point => `${((point.time - firstTime) / 60000 * graphWidth).toFixed(1)},${(graphHeight - Math.min(point.cpu / graphMax, 1) * graphHeight).toFixed(1)}`).join(' ');
  const usedFraction = totalRam && availableRam != null ? Math.max(0, Math.min(1, (totalRam - availableRam) / totalRam)) : 0;
  const twoColumns = width < 440;
  const tile = (label, main, sub) => <View style={[styles.tile, {width: twoColumns ? '48%' : '23.5%'}]} key={label}>
    <Text style={styles.caption}>{label}</Text><Text style={styles.number}>{main}</Text><Text style={styles.small}>{sub}</Text>
  </View>;
  const suitability = (id, label) => {
    const item = snapshot?.suitability?.[id];
    return <View style={styles.suitability} key={id}><Text style={styles.bold}>{label}</Text>
      <Text style={styles.small}>{item ? item.eligible ? 'Eligible on current device' : item.reason : 'Checking…'}</Text>
      <Text style={styles.small}>{item?.installed ? 'Downloaded' : 'Not downloaded'}</Text></View>;
  };

  return <View style={styles.root}>
    <View style={styles.header}><TouchableOpacity onPress={onBack} accessibilityRole="button" accessibilityLabel="Back to chat" style={styles.back}>
      <Icon name="arrow-left" size={22} color={COLORS.textPrimary} /></TouchableOpacity><Text style={styles.heading}>Performance</Text></View>
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={styles.strip}><Text style={styles.chip}>{companionMode === 'agent' ? 'Agent' : 'Gentle'} mode</Text>
        <Text style={styles.chip}>{intelligenceMode === 'auto' ? 'Smart (Auto)' : intelligenceMode === 'deepmind' ? 'DeepMind' : intelligenceMode === 'qwen25_trial' ? 'Qwen2.5 Trial' : 'Flash'}</Text>
        <Text style={styles.chip}>{snapshot?.loadedModel ? `Loaded: ${snapshot.loadedModel}` : 'No model loaded'}</Text>
        <Text style={styles.state}>{snapshot?.runtimeStatus || 'Checking…'}</Text></View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {snapshot?.lastRuntimeError ? <Text style={styles.error}>Last local model error: {snapshot.lastRuntimeError}</Text> : null}
      <View style={styles.grid}>
        {tile('Gentlee CPU', cpu == null ? '—' : `${cpu.toFixed(1)}%`, 'of one core · live')}
        {tile('Gentlee RAM', mib(appPss), inference?.peakPssBytes == null ? (totalRam == null ? 'Checking…' : `Device ${mib(totalRam)}`) : `Last run peak ${mib(inference.peakPssBytes)} PSS · rise ${mib(Math.max(0, inference.peakPssBytes - inference.baselinePssBytes))}`)}
        {tile('Speed', inference?.tokensPerSecond == null ? '—' : `${inference.tokensPerSecond.toFixed(1)}`, inference?.tokensPerSecond == null ? 'No generation yet' : `tokens/s · last ${lastRun} run`)}
        {tile('First token', inference?.firstTokenMs == null ? '—' : `${(inference.firstTokenMs / 1000).toFixed(1)}s`, inference?.firstTokenMs == null ? 'No generation yet' : `content ${(inference.firstContentMs / 1000).toFixed(1)}s · load ${(inference.loadMs / 1000).toFixed(1)}s · context ${(inference.contextMs / 1000).toFixed(1)}s · tokenize ${(inference.tokenizeMs / 1000).toFixed(1)}s · prompt ${(inference.promptEvalMs / 1000).toFixed(1)}s · tokens ${inference.reusedPromptTokens ?? 0} reused / ${inference.evaluatedPromptTokens ?? inference.promptTokens ?? 0} evaluated · total ${(inference.elapsedMs / 1000).toFixed(1)}s`)}
      </View>
      <View style={styles.card}><View style={styles.row}><Text style={styles.bold}>CPU over time</Text><Text style={styles.small}>Last 60 s · every 2 s</Text></View>
        <Text style={styles.small}>Gentlee process · % of one core · scale 0–{graphMax}%</Text>
        <View style={styles.graph} onLayout={event => setGraphWidth(event.nativeEvent.layout.width)}>
          {history.length > 1 ? <Svg width={graphWidth} height={graphHeight}><Polyline points={points} fill="none" stroke={COLORS.primary} strokeWidth="2" /></Svg> : <Text style={styles.small}>Waiting for CPU samples…</Text>}
        </View><Text style={styles.small}>Per-core usage unavailable through supported Android APIs</Text></View>
      <View style={styles.card}><View style={styles.row}><Text style={styles.bold}>Memory</Text><Text style={styles.small}>{availableRam == null ? 'Checking…' : `${mib(availableRam)} available`}</Text></View>
        <View style={styles.memoryBar}><View style={[styles.usedBar, {width: `${usedFraction * 100}%`}]} /></View>
        <Text style={styles.small}>Device used {totalRam == null || availableRam == null ? '—' : mib(totalRam - availableRam)} · available {mib(availableRam)} · Gentlee PSS {mib(appPss)}</Text>
        <Text style={styles.small}>App PSS is a separate measurement and is included within device used memory.</Text></View>
      <View style={styles.card}><Text style={styles.bold}>Can my phone run it?</Text><View style={styles.grid}>{suitability('flash', 'Flash')}{suitability('deepmind', 'DeepMind')}{suitability('qwen25_trial', 'Qwen2.5 Trial')}</View></View>
      <View style={styles.grid}>
        {tile('Apps opened', 'Unavailable', 'Usage Access not requested')}
        {tile('Battery', battery == null ? '—' : `${battery.toFixed(0)}%`, charging == null ? 'Unavailable' : charging ? 'Charging' : 'Not charging')}
        {tile('Battery temp', temperature == null ? '—' : `${temperature.toFixed(1)}°C`, thermal == null ? 'Thermal unavailable' : `Thermal: ${thermalName(thermal)}`)}
      </View>
      <Text style={styles.small}>{snapshot ? `Sampled ${new Date(snapshot.timestamp).toLocaleTimeString()} · local device data` : 'Waiting for device sample…'}</Text>
    </ScrollView>
  </View>;
}

const styles = StyleSheet.create({
  root: {flex: 1, backgroundColor: COLORS.panelBg},
  header: {height: 58, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderColor: COLORS.border, paddingHorizontal: 14},
  back: {width: 42, height: 42, justifyContent: 'center'}, heading: {fontSize: 21, fontWeight: '700', color: COLORS.textPrimary},
  content: {padding: 16, paddingBottom: 36, gap: 12}, strip: {backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, borderRadius: 16, padding: 10, flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center'},
  chip: {fontSize: 11, color: COLORS.textPrimary, backgroundColor: COLORS.surfaceSoft, paddingHorizontal: 9, paddingVertical: 6, borderRadius: 14}, state: {fontSize: 11, color: COLORS.primary, fontWeight: '700'},
  grid: {flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 7},
  tile: {backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, borderRadius: 15, padding: 10, minHeight: 78},
  caption: {fontSize: 10, color: COLORS.textSecondary}, number: {fontSize: 19, fontWeight: '700', color: COLORS.textPrimary, marginTop: 4}, small: {fontSize: 10.5, color: COLORS.textSecondary, lineHeight: 15}, bold: {fontSize: 12, fontWeight: '700', color: COLORS.textPrimary},
  card: {backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, borderRadius: 16, padding: 12, gap: 8}, row: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6}, graph: {height: 78, justifyContent: 'center', borderBottomWidth: 1, borderColor: COLORS.border},
  memoryBar: {height: 12, borderRadius: 8, backgroundColor: COLORS.surfaceSoft, overflow: 'hidden'}, usedBar: {height: 12, backgroundColor: COLORS.primary},
  suitability: {width: '48%', backgroundColor: COLORS.surfaceSoft, borderRadius: 10, padding: 9, gap: 2}, error: {color: COLORS.error, fontSize: 12},
});
