// Start a day from the empty template: npm run new-day -- 5 [agent]
import {cpSync, existsSync, readFileSync, writeFileSync} from 'node:fs';

const day = Number(process.argv[2]);
if (!Number.isInteger(day) || day < 1 || day > 31) {
    console.error('Give a day from 1 to 31, for example: npm run new-day -- 1');
    process.exit(1);
}
const folder = `src/days/${String(day).padStart(2, '0')}`;
if (existsSync(folder)) {
    console.error(`${folder} already exists.`);
    process.exit(1);
}
cpSync('src/template', folder, {recursive: true});
// The template sits one folder higher than a day does.
const sketch = `${folder}/sketch.ts`;
writeFileSync(sketch, readFileSync(sketch, 'utf8').replace("'../lib/sketch'", "'../../lib/sketch'"));

// Record the agent once, so opening or building the site elsewhere never changes the credit.
const agent = process.argv[3]?.trim() || (process.env.CODEX_THREAD_ID ? 'Codex' : process.env.CLAUDECODE ? 'Claude' : '');
const writeup = `${folder}/writeup.md`;
if (agent) {
    writeFileSync(writeup, readFileSync(writeup, 'utf8').replace('agent: ""', () => `agent: ${JSON.stringify(agent)}`));
    console.log(`Created ${folder} with ${agent}`);
} else {
    console.log(`Created ${folder}. Set agent in ${writeup} before publishing.`);
}
