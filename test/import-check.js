'use strict';
const fs = require('fs');
const file = process.argv[2];
if (!file) { console.error('Usage: node test/import-check.js <theme.json>'); process.exit(2); }
const t = JSON.parse(fs.readFileSync(file, 'utf-8'));
const problems = [];
for (const k of ['background', 'text', 'accent', 'paper']) if (!/^[0-9A-F]{6}$/i.test(t.colors?.[k] || '')) problems.push(`colors.${k} invalid`);
for (const k of ['display', 'condensed', 'body']) if (!t.fonts?.[k]?.face) problems.push(`fonts.${k}.face missing`);
const TYPE_ROLES = ['title', 'sectionNum', 'section', 'headline', 'cardHeadline', 'body', 'cardBody', 'eyebrow', 'footer', 'numeral', 'bigNumeral', 'subtitle', 'source', 'date', 'cta'];
for (const k of TYPE_ROLES) if (typeof t.type?.[k]?.size !== 'number') problems.push(`type.${k}.size missing`);
if (!t.chrome?.preset) problems.push('chrome.preset missing');
if (!Array.isArray(t.chrome?.accentCycle) || t.chrome.accentCycle.length < 1) problems.push('chrome.accentCycle empty');
if (typeof t.chrome?.radius !== 'number') problems.push('chrome.radius missing');
if (typeof t.chrome?.hairline !== 'number') problems.push('chrome.hairline missing');
for (const k of ['x', 'top', 'bottom']) if (typeof t.chrome?.margins?.[k] !== 'number') problems.push(`chrome.margins.${k} missing`);
if (typeof t.chrome?.pageNumbers !== 'boolean') problems.push('chrome.pageNumbers missing');
if (problems.length) { problems.forEach(p => console.error('X ' + p)); process.exit(1); }
console.log('theme ok:', t.slug);
