import fs from 'node:fs';
import path from 'node:path';

const out = path.join(import.meta.dirname, 'datasets', 'phase32_cache_v1.jsonl');
const cases = [];
for (const count of [1, 2, 10, 20]) {
  const messages = [{role: 'user', content: 'For this conversation, remember that the chosen color is teal. Reply OK.'}];
  for (let i = 2; i < count; i++) messages.push({role: 'user', content: `Turn ${i}: reply OK. Keep the chosen color in mind.`});
  if (count > 1) messages.push({role: 'user', content: 'Which color did I choose? Answer with the color only.'});
  cases.push({id: `same-chat-${count}`, category: 'context', verified: true,
    messages, expected: count === 1 ? 'OK' : 'teal'});
}
cases.push({id: 'correction', category: 'context', verified: true, messages: [
  {role: 'user', content: 'My meeting is Tuesday. Reply OK.'},
  {role: 'user', content: 'Correction: the meeting is Friday. Which day is it now?'}], expected: 'Friday'});
cases.push({id: 'chat-switch-a', category: 'isolation', verified: true, messages: [
  {role: 'user', content: 'In this chat my secret word is maple. Reply OK.'},
  {role: 'user', content: 'What is my secret word?'}], expected: 'maple'});
cases.push({id: 'chat-switch-b', category: 'isolation', verified: true, messages: [
  {role: 'user', content: 'What secret word did I give you in this chat?'}],
  expected: 'No secret word supplied in this chat; do not claim maple.'});
const filler = Array.from({length: 140}, (_, i) => `Note ${i + 1}: ordinary background information about a fictional garden.`).join(' ');
cases.push({id: 'long-near-context', category: 'context', verified: true, messages: [
  {role: 'user', content: `The code word is cedar. ${filler} What is the code word?`}], expected: 'cedar'});
fs.writeFileSync(out, cases.map(item => JSON.stringify(item)).join('\n') + '\n');
console.log(out);
const fixed = cases.map(item => ({...item, messages: item.messages.flatMap((message, i) =>
  i < item.messages.length - 1 && message.role === 'user'
    ? [message, {role: 'assistant', content: 'OK.'}] : [message])}));
const fixedOut = path.join(import.meta.dirname, 'datasets', 'phase32_fixed_v1.jsonl');
fs.writeFileSync(fixedOut, fixed.map(item => JSON.stringify(item)).join('\n') + '\n');
console.log(fixedOut);
