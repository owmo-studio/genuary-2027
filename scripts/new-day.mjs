// Start a day from the empty template: npm run new-day -- 1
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
console.log(`Created ${folder}`);
