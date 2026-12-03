import fs from 'node:fs';
import path from 'node:path';

const [datasetPath, baselinePath, candidatePath] = process.argv.slice(2);
if (!datasetPath || !baselinePath) throw Error('Usage: node score.mjs DATASET BASELINE_RESULTS [CANDIDATE_RESULTS]');
const read = file => fs.readFileSync(path.resolve(file), 'utf8').split(/\r?\n/).filter(Boolean).map(JSON.parse);
const data = read(datasetPath);
function score(resultPath) {
  const results = new Map(read(resultPath).map(x => [x.id, x]));
  const rows = data.map(item => {
    const result = results.get(item.id);
    let verdict = 'unscored';
    if (result?.status === 'failed') verdict = 'failed';
    else if (result?.status === 'completed' && item.verified && item.score !== 'review') {
      const answer = result.answer.toLowerCase().replace(/[,₹]/g, '').trim();
      verdict = item.score === 'number'
        ? (new RegExp(`(^|\\D)${item.expected}(\\D|$)`).test(answer) ? 'screen-pass' : 'screen-fail')
        : (item.acceptable.some(x => answer.includes(x)) ? 'screen-pass' : 'screen-fail');
    } else if (result?.status === 'completed' && item.verified) verdict = 'pending-review';
    return { id: item.id, category: item.category, verified: item.verified,
      status: result?.status || 'not-attempted', verdict, answer: result?.answer || '',
      firstTokenMs: result?.firstTokenMs ?? null, totalMs: result?.totalMs ?? null };
  });
  const count = name => rows.filter(x => x.verdict === name).length;
  return { path: resultPath, attempted: rows.filter(x => x.status !== 'not-attempted').length,
    completed: rows.filter(x => x.status === 'completed').length,
    failed: count('failed'), screenPass: count('screen-pass'), screenFail: count('screen-fail'),
    pendingReview: count('pending-review'), unscored: count('unscored'), rows };
}
const baseline = score(baselinePath);
const candidate = candidatePath ? score(candidatePath) : null;
const table = run => `| ${run.path} | ${run.attempted} | ${run.completed} | ${run.failed} | ${run.screenPass}/${run.screenPass + run.screenFail} | ${run.pendingReview} | ${run.unscored} |`;
const markdown = `# Model evaluation screening\n\nAutomated matches are screening checks, not validated intelligence scores. Open-ended cases require independent human review. Unverified facts are excluded.\n\n| Run | Attempted | Completed | Failed | Deterministic screen pass | Pending review | Unscored |\n| --- | ---: | ---: | ---: | ---: | ---: | ---: |\n${table(baseline)}\n${candidate ? table(candidate) + '\n' : ''}\n## Responses\n\n` + baseline.rows.map(row => `### ${row.id}\n\n- Verdict: ${row.verdict}\n- Baseline: ${JSON.stringify(row.answer)}\n${candidate ? `- Candidate: ${JSON.stringify(candidate.rows.find(x => x.id === row.id)?.answer || '')}\n` : ''}`).join('\n');
const output = path.join(path.dirname(path.resolve(baselinePath)), candidate ? 'comparison.md' : 'summary.md');
fs.writeFileSync(output, markdown);
console.log(output);
