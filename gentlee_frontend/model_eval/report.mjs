import fs from 'node:fs';
import path from 'node:path';

const home = import.meta.dirname;
const readJsonl = file => fs.readFileSync(file, 'utf8').trim().split(/\r?\n/).map(JSON.parse);
const smoke = readJsonl(path.join(home, 'datasets', 'smoke.jsonl'));
const held = readJsonl(path.join(home, 'datasets', 'heldout_v1.jsonl'));
const grades = JSON.parse(fs.readFileSync(path.join(home, 'heldout_grades.json')));
const runs = ['flash-parity-baseline', 'flash-parity', 'flash-reference',
  'deepmind-parity-baseline', 'deepmind-parity', 'deepmind-reference'];
const heldRuns = ['flash-heldout-baseline', 'flash-heldout-temp-02',
  'deepmind-heldout-baseline', 'deepmind-heldout-temp-02'];
const readRun = name => readJsonl(path.join(home, 'runs', name, 'results.jsonl'));
const escape = text => String(text).replaceAll('|', '\\|').replaceAll('\n', '<br>');
const median = values => { const s = values.filter(x => x != null).sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : null; };
const p95 = values => { const s = values.filter(x => x != null).sort((a, b) => a - b);
  return s.length ? s[Math.ceil(s.length * .95) - 1] : null; };
const number = value => value == null ? 'n/a' : Math.round(value).toLocaleString('en-US');
function metrics(name) {
  const rows = readRun(name);
  const rssPath = path.join(home, 'runs', name, 'resources.json');
  const memory = fs.existsSync(rssPath) ? JSON.parse(fs.readFileSync(rssPath)).PeakWorkingSet64 : null;
  return { n: rows.length, empty: rows.filter(r => !r.answer?.trim()).length,
    length: rows.filter(r => r.finish === 'length').length,
    ttfc: median(rows.map(r => r.firstTokenMs)), p95ttfc: p95(rows.map(r => r.firstTokenMs)),
    total: median(rows.map(r => r.totalMs)), p95total: p95(rows.map(r => r.totalMs)),
    tps: median(rows.map(r => r.tokensPerSecond)), memory };
}
let report = '# Gentlee desktop model benchmark — 27 November 2026\n\n';
report += 'All outputs below came from the pinned local GGUF artifacts through official llama.cpp b12559 on Windows x64. The server bound only to 127.0.0.1, one model at a time. These are desktop results, not Android performance. The reference profile uses the embedded chat template with the same sampling settings as parity; it is a template reference, not a verified upstream recommended sampling profile.\n\n';
report += '## Six-profile smoke run (20 cases each)\n\n';
report += '| Run | Completed | Empty | Length stop | Median first content ms | p95 first content ms | Median total ms | p95 total ms | Median end-to-end tok/s | Peak server working set MiB |\n| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |\n';
for (const name of runs) { const m = metrics(name); report += `| ${name} | ${m.n} | ${m.empty} | ${m.length} | ${number(m.ttfc)} | ${number(m.p95ttfc)} | ${number(m.total)} | ${number(m.p95total)} | ${number(m.tps)} | ${m.memory ? number(m.memory / 1048576) : 'not captured'} |\n`; }
report += '\nFirst content is the first nonempty visible text chunk, not first generated token. End-to-end tokens/s includes prompt processing and first-content delay; it is not pure decode speed. A peak working set is the Windows server process peak, not total system RAM or Android memory.\n\n';
report += '## Frozen held-out comparison (24 cases)\n\n';
report += grades.rubric + '\n\n';
report += '| Run | Strict correct / 24 | Partial / 24 | Incorrect / 24 | Partial-credit / 24 |\n| --- | ---: | ---: | ---: | ---: |\n';
for (const name of heldRuns) { const g = grades[name]; const c = g.filter(x => x === 'C').length, p = g.filter(x => x === 'P').length;
  report += `| ${name} | ${c}/24 | ${p}/24 | ${24-c-p}/24 | ${c + p/2}/24 |\n`; }
report += '\n### Category strict accuracy\n\n| Category | Flash baseline | Flash temp 0.2 | DeepMind baseline | DeepMind temp 0.2 |\n| --- | ---: | ---: | ---: | ---: |\n';
for (const category of [...new Set(held.map(x => x.category))]) {
  const indices = held.map((x, i) => x.category === category ? i : -1).filter(i => i >= 0);
  report += `| ${category} | ${heldRuns.map(name => `${indices.filter(i => grades[name][i] === 'C').length}/${indices.length}`).join(' | ')} |\n`;
}
report += '\n## Held-out questions, expected answers, and actual responses\n\n';
for (let i = 0; i < held.length; i++) {
  const item = held[i]; report += `### ${item.id} — ${item.category}\n\nQuestion: ${escape(item.messages.map(x => x.content).join(' / '))}  \nExpected: ${escape(item.expected)}  \n`;
  for (const name of heldRuns) { const row = readRun(name)[i]; report += `- ${name} (${grades[name][i]}): ${escape(row.answer)}\n`; }
  report += '\n';
}
fs.writeFileSync(path.join(home, 'HELDOUT_REPORT.md'), report);
let appendix = '# Smoke questions and actual responses\n\n';
for (let i = 0; i < smoke.length; i++) { const item = smoke[i];
  appendix += `## ${item.id} — ${item.category}\n\nQuestion: ${escape(item.messages.map(x => x.content).join(' / '))}  \nExpected: ${escape(item.expected)}\n\n`;
  for (const name of runs) { const row = readRun(name)[i]; appendix += `- ${name}: ${escape(row.answer)}\n`; }
  appendix += '\n';
}
fs.writeFileSync(path.join(home, 'SMOKE_RESPONSES.md'), appendix);
console.log('Wrote HELDOUT_REPORT.md and SMOKE_RESPONSES.md');
