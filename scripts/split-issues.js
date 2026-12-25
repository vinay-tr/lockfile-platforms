#!/usr/bin/env node
/** Used by publish.sh: writes each "##" section of ISSUES.md to <dir>/N.title and <dir>/N.body. */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2];
const sections = readFileSync(new URL('../ISSUES.md', import.meta.url), 'utf8').split(/^## /m).slice(1);
sections.forEach((section, i) => {
  const [title, ...body] = section.split('\n');
  writeFileSync(join(dir, `${i + 1}.title`), title.trim());
  writeFileSync(join(dir, `${i + 1}.body`), `${body.join('\n').trim()}\n`);
});
console.log(`${sections.length} issues`);
