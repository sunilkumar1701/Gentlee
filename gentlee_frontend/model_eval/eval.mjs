import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { performance } from 'node:perf_hooks';

const root = path.resolve(import.meta.dirname, '..', '..');
const here = import.meta.dirname;
const args = Object.fromEntries(process.argv.slice(2).flatMap((v, i, all) =>
  v.startsWith('--') ? [[v.slice(2), all[i + 1]?.startsWith('--') ? 'true' : all[i + 1]]] : []));
const required = (key) => { if (!args[key]) throw Error(`Missing --${key}`); return args[key]; };
const model = required('model');
const profile = required('profile');
if (!['flash', 'deepmind', 'gemma1b', 'qwen25'].includes(model) || !['reference', 'parity', 'parity-baseline'].includes(profile))
  throw Error('Use --model flash|deepmind|gemma1b|qwen25 --profile reference|parity|parity-baseline');
const serverExe = path.resolve(required('server'));
const dataset = path.resolve(args.dataset || path.join(here, 'datasets', 'smoke.jsonl'));
const outDir = path.resolve(args.out || path.join(here, 'runs', `${model}-${profile}`));
const port = Number(args.port || 18473);
const timeoutMs = Number(args.timeout || 120000);
const limitCases = Number(args.limit || Infinity);
const contextSize = Number(args.context || 2048);
const threads = Number(args.threads || 3);
if (!Number.isInteger(threads) || threads < 1 || threads > 4) throw Error('Use --threads 1..4');
const thinking = args.thinking === 'true';
const cachePrompt = args['cache-prompt'] !== 'false';
const fixedAssistant = args['fixed-assistant'] === 'true';
const systemProfile = args['system-profile'] || 'app';
if (!['app', 'concise', 'targeted', 'minimal-pause'].includes(systemProfile)) throw Error('Use --system-profile app|concise|targeted|minimal-pause');
const cases = fs.readFileSync(dataset, 'utf8').split(/\r?\n/).filter(Boolean).map(JSON.parse)
  .filter(c => !args.category || c.category === args.category).slice(0, limitCases);
const modelPaths = {
  flash: path.join(root, '.gentlee-preflight', 'flash', 'verified.gguf'),
  deepmind: path.join(root, '.gentlee-preflight', 'deepmind', 'verified.gguf'),
  gemma1b: path.join(root, '.gentlee-preflight', 'phase2', 'gemma-3-1b-it-q4_k_m.gguf'),
  qwen25: path.join(root, '.gentlee-preflight', 'phase2', 'qwen2.5-1.5b-q3_k_m.gguf'),
};
const artifact = path.resolve(args.artifact || modelPaths[model]);
const sha256 = (file) => {
  const hash = crypto.createHash('sha256');
  const fd = fs.openSync(file, 'r'); const buffer = Buffer.alloc(1024 * 1024);
  try { for (let n; (n = fs.readSync(fd, buffer, 0, buffer.length, null)) > 0;) hash.update(buffer.subarray(0, n)); }
  finally { fs.closeSync(fd); }
  return hash.digest('hex');
};
const expected = { flash: 'fb044e93939a70469c905781334f5de1e6c8b608ced6cbc8c9249bd4127d9526',
  deepmind: '57a1085840f497d764a7fc5d346922dbde961efb54cc792ea81d694fd846a1d8',
  gemma1b: '8ccc5cd1f1b3602548715ae25a66ed73fd5dc68a210412eea643eb20eb75a135',
  qwen25: '58cb5c05ecef48e82961f1a2be6544145ea26136f69dddda4bbbd092f0e4b993' };
const artifactHash = sha256(artifact);
if (artifactHash !== expected[model]) throw Error(`Artifact hash differs from app catalog: ${artifactHash}`);
const version = spawnSync(serverExe, ['--version'], { encoding: 'utf8', timeout: 10000 });
if (version.error) throw Error(`Cannot start llama-server: ${version.error.message}`);
const settings = { temperature: Number(args.temperature ?? 0.7),
  top_k: Number(args['top-k'] ?? 20), top_p: Number(args['top-p'] ?? 0.8),
  repeat_penalty: Number(args['repeat-penalty'] ?? 1.10),
  seed: Number(args.seed ?? 42), n_predict: Number(args['max-tokens'] ?? (model === 'flash' ? 160 : 256)),
  contextSize, threads, thinking, cachePrompt, fixedAssistant, systemProfile };
const config = { model, profile, artifact, artifactHash, artifactBytes: fs.statSync(artifact).size,
  runtimeVersion: (version.stdout + version.stderr).trim().slice(0, 1000),
  dataset, datasetHash: sha256(dataset), settings, template: 'GGUF embedded chat template',
  promptVersion: profile === 'parity' ? 'LocalAiModule.context:2026-11-27' :
    profile === 'parity-baseline' ? 'LocalAiModule.context:pre-phase1' : 'model-native:2026-11-27',
  host: { platform: os.platform(), release: os.release(), cpus: os.cpus().length,
    totalMemory: os.totalmem() } };
fs.mkdirSync(outDir, { recursive: true });
const configPath = path.join(outDir, 'config.json');
if (fs.existsSync(configPath) && JSON.stringify(JSON.parse(fs.readFileSync(configPath))) !== JSON.stringify(config))
  throw Error('Existing output configuration differs; use another --out directory.');
fs.writeFileSync(configPath, JSON.stringify(config, null, 2));
const resultsPath = path.join(outDir, 'results.jsonl');
const completed = new Set(fs.existsSync(resultsPath) ? fs.readFileSync(resultsPath, 'utf8')
  .split(/\r?\n/).filter(Boolean).map(line => JSON.parse(line).id) : []);

function parityMessages(input) {
  const latest = input.at(-1)?.content || '';
  const officeHint = /\b(?:cm|chief minister|mla|mp|legislative assembly|parliament)\b/i.test(latest)
    ? ' In India, CM is Chief Minister, who heads a state government; an MLA is a state legislative assembly member, and an MP is a Parliament member. These are distinct roles. Do not add voting rules or term lengths unless asked. Earlier assistant replies may be wrong; if unsure of a historical name, say so rather than guess.' : '';
  const actionInstruction = profile === 'parity-baseline'
    ? "Only propose an available tool for the user's explicit request. Never claim an action succeeded without a verified result."
    : systemProfile === 'minimal-pause' ? 'Device actions are temporarily paused.'
    : "Device actions are temporarily paused. Answer ordinary questions normally; never claim a device action was performed.";
  const system = systemProfile === 'concise' && profile !== 'parity-baseline'
    ? "You are Gentlee, a local assistant. Answer the user's question directly and accurately. Use the supplied conversation context. Ask briefly when the question is ambiguous. Mention uncertainty or offline limits only when relevant. Do not invent facts, sources, or completed actions. Device actions are paused." + officeHint
    : systemProfile === 'targeted' && profile !== 'parity-baseline'
    ? "You are Gentlee. Answer the user's question directly in one to three clear sentences unless they ask for detail. For current facts that require live verification, say you cannot verify them offline; do not add this caveat to stable facts, calculations, or supplied conversation context. Do not guess or invent sources. " + actionInstruction + officeHint
    : "You are Gentlee. Answer the user's question directly in one to three clear sentences unless they ask for detail. For facts that may have changed, such as current officeholders or today's events, briefly say you cannot verify the current answer offline; do not guess. " + actionInstruction + officeHint;
  return [{ role: 'system', content: system }, ...input.map((m, i) => ({ ...m,
    content: i === input.length - 1 ? m.content.trim().replace(/\btamilnadu\b/ig, 'Tamil Nadu').replace(/\bchief minster\b/ig, 'chief minister') : m.content }))];
}
const makeMessages = input => profile.startsWith('parity') ? parityMessages(input) : input;
const server = spawn(serverExe, ['-m', artifact, '--host', '127.0.0.1', '--port', String(port),
  '-c', String(contextSize), '-b', '128', '-ub', '64', '-t', String(threads), '-ngl', '0', '-fa', 'off', '-np', '1'],
{ stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
let log = '';
server.stdout.on('data', b => { log = (log + b).slice(-6000); });
server.stderr.on('data', b => { log = (log + b).slice(-6000); });
async function ready() {
  const until = Date.now() + 120000;
  while (Date.now() < until) {
    if (server.exitCode !== null) throw Error(`llama-server exited: ${log}`);
    try { const r = await fetch(`http://127.0.0.1:${port}/health`); if (r.ok) return; } catch {}
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  throw Error(`llama-server did not become ready: ${log}`);
}
async function generate(messages) {
  const start = performance.now(); let first = null, answer = '', usage = null, finish = null, cachedPromptTokens = null;
  const response = await fetch(`http://127.0.0.1:${port}/v1/chat/completions`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    signal: AbortSignal.timeout(timeoutMs),
    body: JSON.stringify({ messages, stream: true, stream_options: { include_usage: true },
      temperature: settings.temperature, top_k: settings.top_k, top_p: settings.top_p,
      repeat_penalty: settings.repeat_penalty, max_tokens: settings.n_predict, seed: settings.seed,
      cache_prompt: cachePrompt,
      return_progress: true,
      chat_template_kwargs: { enable_thinking: thinking } }),
  });
  if (!response.ok) throw Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 500)}`);
  const reader = response.body.getReader(); const decoder = new TextDecoder(); let buffer = '';
  while (true) {
    const { done, value } = await reader.read(); if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n'); buffer = lines.pop();
    for (const line of lines) {
      if (!line.startsWith('data: ')) continue;
      const data = line.slice(6).trim(); if (data === '[DONE]') continue;
      const event = JSON.parse(data);
      if (event.prompt_progress?.cache != null) cachedPromptTokens = Math.max(cachedPromptTokens || 0, event.prompt_progress.cache);
      const delta = event.choices?.[0]?.delta?.content || '';
      if (delta && first === null) first = performance.now() - start;
      answer += delta; usage = event.usage || usage;
      finish = event.choices?.[0]?.finish_reason || finish;
    }
  }
  return { answer, firstTokenMs: first, totalMs: performance.now() - start,
    promptTokens: usage?.prompt_tokens ?? null, cachedPromptTokens,
    generatedTokens: usage?.completion_tokens ?? null,
    finish, tokensPerSecond: usage?.completion_tokens ? usage.completion_tokens / ((performance.now() - start) / 1000) : null };
}
try {
  await ready();
  for (const item of cases) {
    if (completed.has(item.id)) continue;
    const promptHash = crypto.createHash('sha256').update(JSON.stringify(item.messages)).digest('hex');
    let result;
    try {
      const history = []; const turns = [];
      for (let i = 0; i < item.messages.length; i++) {
        const message = item.messages[i];
        history.push(message);
        if (message.role !== 'user') continue;
        const turn = await generate(makeMessages(history));
        turns.push(turn);
        if (fixedAssistant && item.messages[i + 1]?.role === 'assistant') {
          history.push(item.messages[++i]);
        } else history.push({ role: 'assistant', content: turn.answer });
      }
      result = { id: item.id, category: item.category,
        status: turns.at(-1)?.answer.trim() ? 'completed' : 'empty', promptHash,
        ...turns.at(-1), turns };
    }
    catch (error) { result = { id: item.id, category: item.category, status: 'failed', promptHash,
      error: String(error) }; }
    fs.appendFileSync(resultsPath, JSON.stringify(result) + '\n');
    console.log(`${item.id}: ${result.status} ${result.answer || result.error}`);
  }
} finally {
  if (process.platform === 'win32' && server.pid) {
    const memory = spawnSync('powershell.exe', ['-NoProfile', '-Command',
      `Get-Process -Id ${server.pid} | Select-Object PeakWorkingSet64,WorkingSet64,PeakVirtualMemorySize64 | ConvertTo-Json -Compress`],
    { encoding: 'utf8', timeout: 10000 });
    if (memory.status === 0) fs.writeFileSync(path.join(outDir, 'resources.json'), memory.stdout.trim());
  }
  server.kill();
}
