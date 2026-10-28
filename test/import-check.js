'use strict';
const fs = require('fs');
const file = process.argv[2];
if (!file) { console.error('Usage: node test/import-check.js <theme.json>'); process.exit(2); }
const t = JSON.parse(fs.readFileSync(file, 'utf-8'));
const problems = [];
for (const k of ['background', 'text', 'accent']) if (!/^[0-9A-F]{6}$/i.test(t.colors?.[k] || '')) problems.push(`colors.${k} invalid`);
for (const k of ['display', 'condensed', 'body']) if (!t.fonts?.[k]?.face) problems.push(`fonts.${k}.face missing`);
for (const k of ['title', 'headline', 'body', 'cardBody']) if (!t.type?.[k]?.size) problems.push(`type.${k}.size missing`);
if (!Array.isArray(t.chrome?.accentCycle) || t.chrome.accentCycle.length < 1) problems.push('chrome.accentCycle empty');
if (t.chrome?.preset !== 'generic') problems.push('chrome.preset should be generic');
if (problems.length) { problems.forEach(p => console.error('X ' + p)); process.exit(1); }
console.log('theme ok:', t.slug);
