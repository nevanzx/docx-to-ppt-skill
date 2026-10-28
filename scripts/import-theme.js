'use strict';
const fs = require('fs');
const path = require('path');

const RAW = 'https://raw.githubusercontent.com/zarazhangrui/beautiful-html-templates/main/templates';
const USAGE = 'Usage: node scripts/import-theme.js <slug> [--repo <dir>] [--out <file>]';

const [slug, ...rest] = process.argv.slice(2);
if (!slug) { console.error(USAGE); process.exit(1); }

const repoIdx = rest.indexOf('--repo');
const outIdx = rest.indexOf('--out');
const repo = repoIdx >= 0 ? rest[repoIdx + 1] : null;
const outFile = outIdx >= 0 ? rest[outIdx + 1] : path.join(__dirname, '..', 'themes', `${slug}.theme.json`);

if (repoIdx >= 0 && (!repo || repo.startsWith('--'))) { console.error(USAGE); process.exit(1); }
if (outIdx >= 0 && (!outFile || outFile.startsWith('--'))) { console.error(USAGE); process.exit(1); }

async function read(rel) {
  if (repo) return fs.readFileSync(path.join(repo, 'templates', slug, rel), 'utf-8');
  const res = await fetch(`${RAW}/${slug}/${rel}`);
  if (!res.ok) throw new Error(`${rel}: HTTP ${res.status}`);
  return res.text();
}

function parseYamlBlock(md, key) {
  const lines = md.split(/\r?\n/);
  const start = lines.findIndex(l => l.trim() === `${key}:`);
  if (start < 0) return {};
  const out = {};
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i];
    if (/^[a-zA-Z-]+:\s*$/.test(line) && !/^\s/.test(line)) break;
    const m = line.match(/^\s{2}([a-zA-Z0-9_-]+):\s*(.+?)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
  return out;
}

function hexOrNull(v) {
  const m = String(v).match(/#([0-9a-fA-F]{6})/);
  return m ? m[1].toUpperCase() : null;
}

const ROLE_KEYS = ['bg', 'background', 'primary', 'accent', 'text', 'text-muted', 'text-light', 'ink'];
const NON_ACCENT_KEY = /(?:^|-)border(?:-|$)|positive|negative|card-bg|(?:^|-)text(?:-|$)|muted|hint/;

(async () => {
  const meta = JSON.parse(await read('template.json'));
  const design = await read('design.md');
  const colors = parseYamlBlock(design, 'colors');
  const typography = meta.typography || {};
  const metaPalette = meta.palette || {};
  const isDarkScheme = meta.scheme && meta.scheme !== 'light';

  const palette = {};
  const paletteInk = {};
  for (const [k, v] of Object.entries(colors)) {
    const hex = hexOrNull(v);
    if (!hex) continue;
    if (!ROLE_KEYS.includes(k)) { palette[k] = hex; }
  }

  const bg = hexOrNull(colors.bg || colors.background || metaPalette.bg) || 'FFFFFF';
  const primary = hexOrNull(colors.primary || colors.accent || metaPalette.primary || metaPalette.accent) || '1E40AF';
  const text = hexOrNull(
    colors.text ||
    (isDarkScheme ? metaPalette.fg : null) ||
    colors.ink ||
    metaPalette.text ||
    metaPalette.fg
  ) || '111111';
  const textLight = hexOrNull(
    colors['text-muted'] ||
    colors['text-muted-dark'] ||
    colors['text-muted-light'] ||
    metaPalette.text_muted ||
    (isDarkScheme ? metaPalette.fg : null)
  ) || '666666';

  const accentKeys = Object.keys(palette).filter(k => !NON_ACCENT_KEY.test(k) && palette[k] !== bg);
  const preferredKeys = accentKeys.filter(k => /(?:^|-)(accent|gold|primary|brand|highlight)(?:-|$)/.test(k));
  const accentCycle = preferredKeys.length ? preferredKeys : (accentKeys.length ? accentKeys : ['accent']);

  const theme = {
    slug,
    name: meta.name || slug,
    tagline: meta.tagline || '',
    credit: 'Distilled from zarazhangrui/beautiful-html-templates (MIT)',
    colors: {
      background: bg, paper: bg, ink: text, text, textLight,
      accent: primary, accentLight: bg,
      sectionBg: bg, sectionText: text,
      palette, paletteInk
    },
    fonts: {
      display: { face: typography.display || 'Arial' },
      condensed: { face: typography.condensed || typography.mono || typography.display || 'Arial' },
      body: { face: typography.body || 'Arial' }
    },
    type: {
      title: { size: 46, upper: false },
      sectionNum: { size: 120 },
      section: { size: 38, upper: false },
      headline: { size: 28, upper: false },
      cardHeadline: { size: 16, upper: false },
      body: { size: 14 },
      cardBody: { size: 11.5 },
      eyebrow: { size: 10, upper: true, charSpacing: 1.6 },
      footer: { size: 8, upper: true, charSpacing: 1.6 },
      numeral: { size: 48 },
      bigNumeral: { size: 64 }
    },
    chrome: {
      preset: 'generic',
      accentCycle,
      radius: 0.12,
      hairline: 1.5,
      margins: { x: 0.45, top: 0.35, bottom: 0.30 },
      pageNumbers: true
    }
  };

  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, JSON.stringify(theme, null, 2));
  console.log(`Wrote ${outFile}`);
  console.log(`Palette keys: ${Object.keys(palette).join(', ') || '(none)'}`);
  console.log(`Fonts required: ${[...new Set(Object.values(theme.fonts).map(f => f.face))].join(', ')}`);
  console.log('Install missing fonts with: .\\install-fonts.ps1');
})().catch(e => { console.error(e.message); process.exit(1); });
