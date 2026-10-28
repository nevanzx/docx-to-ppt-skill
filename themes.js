'use strict';
const fs = require('fs');
const path = require('path');

const DEFAULT_MARGINS = { x: 0.45, top: 0.35, bottom: 0.30 };

const TYPE_DEFAULTS = {
  title: { size: 54, upper: true, charSpacing: -1 },
  sectionNum: { size: 150 },
  section: { size: 44, upper: true },
  headline: { size: 30, upper: true },
  cardHeadline: { size: 17, upper: true },
  body: { size: 14 },
  cardBody: { size: 11.5 },
  eyebrow: { size: 10, upper: true, charSpacing: 2 },
  footer: { size: 8, upper: true, charSpacing: 2 },
  numeral: { size: 54 },
  bigNumeral: { size: 72 },
  subtitle: { size: 16 },
  source: { size: 16, upper: true, charSpacing: 1.2 },
  date: { size: 18, upper: true },
  cta: { size: 34, upper: true }
};

const BUILTINS = {
  'stencil-tablet': {
    slug: 'stencil-tablet',
    name: 'Stencil & Tablet',
    tagline: 'Bone paper, stencil-cut headlines, six-color earth palette.',
    credit: 'Distilled from zarazhangrui/beautiful-html-templates (MIT)',
    colors: {
      background: 'E2DCC9', paper: 'F4EFE0', ink: '0A0A0A',
      text: '0A0A0A', textLight: '5A5347',
      accent: 'A06A3C', accentLight: 'EDE4D2',
      sectionBg: 'E2DCC9', sectionText: '0A0A0A',
      palette: {
        sienna: 'A06A3C', magenta: 'C73B7A', orange: 'EE7A2E', teal: '2D7E73',
        blue: '3F73B7', mustard: 'D8A93B', olive: '6F7A2E'
      },
      paletteInk: {
        sienna: '0A0A0A', magenta: 'F4EFE0', orange: '0A0A0A', teal: 'F4EFE0',
        blue: 'F4EFE0', mustard: '0A0A0A', olive: 'F4EFE0'
      }
    },
    fonts: {
      display: { face: 'Stardos Stencil' },
      condensed: { face: 'Barlow Condensed' },
      body: { face: 'Inter' }
    },
    type: {
      title: { size: 54, upper: true, charSpacing: -1 },
      subtitle: { size: 16 },
      source: { size: 16, upper: true, charSpacing: 1.2 },
      date: { size: 18, upper: true },
      sectionNum: { size: 150 },
      section: { size: 44, upper: true },
      headline: { size: 30, upper: true },
      cardHeadline: { size: 17, upper: true },
      body: { size: 14 },
      cardBody: { size: 11.5 },
      cta: { size: 34, upper: true },
      eyebrow: { size: 10, upper: true, charSpacing: 2 },
      footer: { size: 8, upper: true, charSpacing: 2 },
      numeral: { size: 54 },
      bigNumeral: { size: 72 }
    },
    chrome: {
      preset: 'stencil-tablet',
      accentCycle: ['sienna', 'teal', 'olive', 'magenta', 'orange', 'blue', 'mustard'],
      radius: 0.22,
      hairline: 1.5,
      margins: { x: 0.45, top: 0.35, bottom: 0.30 },
      pageNumbers: true
    }
  }
};

function hasOwn(obj, key) {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

function luminance(hex) {
  const h = String(hex || '').replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(h)) return -1;
  const to = (i) => parseInt(h.slice(i, i + 2), 16) / 255;
  const lin = (c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return 0.2126 * lin(to(0)) + 0.7152 * lin(to(2)) + 0.0722 * lin(to(4));
}

function lightestHex(values) {
  let best = null;
  let bestL = -1;
  for (const value of values) {
    const L = luminance(value);
    if (L > bestL) { best = value; bestL = L; }
  }
  return best;
}

function normalizeTheme(t) {
  if (!t || typeof t !== 'object' || Array.isArray(t)) {
    return { error: 'missing slug' };
  }
  if (typeof t.slug !== 'string' || !t.slug.trim()) {
    return { error: 'missing slug' };
  }
  if (['__proto__', 'constructor', 'prototype'].includes(t.slug)) {
    return { error: `reserved slug "${t.slug}"` };
  }
  if (!t.colors || typeof t.colors !== 'object' || Array.isArray(t.colors)) {
    return { error: 'missing colors.background' };
  }
  for (const key of ['background', 'text', 'accent']) {
    if (typeof t.colors[key] !== 'string' || !t.colors[key].trim()) {
      return { error: `missing colors.${key}` };
    }
  }
  if (!t.fonts || typeof t.fonts !== 'object' || Array.isArray(t.fonts)) {
    return { error: 'missing fonts.display.face' };
  }
  for (const key of ['display', 'condensed', 'body']) {
    if (!t.fonts[key] || typeof t.fonts[key].face !== 'string' || !t.fonts[key].face.trim()) {
      return { error: `missing fonts.${key}.face` };
    }
  }

  const colors = t.colors;
  const palette = colors.palette && typeof colors.palette === 'object' && !Array.isArray(colors.palette)
    ? colors.palette
    : {};
  colors.palette = palette;
  colors.paletteInk = colors.paletteInk && typeof colors.paletteInk === 'object' && !Array.isArray(colors.paletteInk)
    ? colors.paletteInk
    : {};
  if (!colors.ink) colors.ink = colors.text;
  if (!colors.textLight) colors.textLight = colors.text;
  if (!colors.paper) {
    colors.paper = lightestHex([colors.background, ...Object.values(palette)]) || colors.background;
  }
  if (!colors.accentLight) colors.accentLight = colors.background;
  if (!colors.sectionBg) colors.sectionBg = colors.background;
  if (!colors.sectionText) colors.sectionText = colors.text;

  const type = t.type && typeof t.type === 'object' && !Array.isArray(t.type) ? t.type : {};
  for (const [role, defaults] of Object.entries(TYPE_DEFAULTS)) {
    const provided = type[role] && typeof type[role] === 'object' && !Array.isArray(type[role])
      ? type[role]
      : {};
    type[role] = { ...defaults, ...provided };
  }
  t.type = type;

  const chrome = t.chrome && typeof t.chrome === 'object' && !Array.isArray(t.chrome) ? t.chrome : {};
  t.chrome = chrome;
  // chrome.preset selects the title/section grammar. 'stencil-tablet' draws the
  // orange mark and the stencil-specific title placement; 'generic' uses a plain
  // left-aligned title with no mark. Section geometry is shared by both presets.
  if (!chrome.preset) chrome.preset = 'generic';
  if (!Array.isArray(chrome.accentCycle) || chrome.accentCycle.length === 0) {
    const paletteKeys = Object.keys(palette);
    chrome.accentCycle = paletteKeys.length ? paletteKeys : ['accent'];
  }
  const margins = chrome.margins && typeof chrome.margins === 'object' ? chrome.margins : {};
  chrome.margins = {
    x: typeof margins.x === 'number' ? margins.x : DEFAULT_MARGINS.x,
    top: typeof margins.top === 'number' ? margins.top : DEFAULT_MARGINS.top,
    bottom: typeof margins.bottom === 'number' ? margins.bottom : DEFAULT_MARGINS.bottom
  };
  if (typeof chrome.radius !== 'number') chrome.radius = 0.12;
  if (typeof chrome.hairline !== 'number') chrome.hairline = 1.5;
  if (typeof chrome.pageNumbers !== 'boolean') chrome.pageNumbers = true;

  // Light themes whose paper matches the background need an explicit hairline,
  // otherwise tablets and cards are invisible against the page.
  const paperL = luminance(colors.paper);
  const backgroundL = luminance(colors.background);
  if (paperL >= 0 && backgroundL >= 0 && Math.abs(paperL - backgroundL) < 0.05) {
    chrome.outline = true;
  }

  return { theme: t };
}

let cache = null;

function listThemes() {
  const cacheDisabled = process.env.ACLCO_THEME_CACHE === '0';
  if (!cacheDisabled && cache) return cache;

  const all = Object.assign(Object.create(null), BUILTINS);
  const sources = Object.create(null);
  for (const slug of Object.keys(all)) sources[slug] = 'built-in';

  const dir = path.join(__dirname, 'themes');
  let names;
  try {
    if (!fs.existsSync(dir)) {
      if (!cacheDisabled) cache = all;
      return all;
    }
    names = fs.readdirSync(dir).sort();
  } catch (e) {
    console.warn(`Could not read theme directory "${dir}": ${e.message}`);
    if (!cacheDisabled) cache = all;
    return all;
  }

  for (const name of names) {
    if (!name.endsWith('.theme.json')) continue;
    let t;
    try {
      t = JSON.parse(fs.readFileSync(path.join(dir, name), 'utf-8'));
    } catch (e) {
      console.warn(`Skipping ${name}: ${e.message}`);
      continue;
    }
    const normalized = normalizeTheme(t);
    if (normalized.error) {
      console.warn(`Skipping ${name}: ${normalized.error}.`);
      continue;
    }
    const theme = normalized.theme;
    if (hasOwn(all, theme.slug)) {
      if (sources[theme.slug] === 'built-in') {
        console.warn(`Skipping ${name}: slug "${theme.slug}" shadows a built-in theme.`);
      } else {
        console.warn(`Skipping ${name}: slug "${theme.slug}" duplicates ${sources[theme.slug]}; keeping ${sources[theme.slug]} (first in sorted filename order).`);
      }
      continue;
    }
    all[theme.slug] = theme;
    sources[theme.slug] = name;
  }
  if (!cacheDisabled) cache = all;
  return all;
}

function getTheme(slug) {
  if (typeof slug !== 'string' || !slug) return undefined;
  const all = listThemes();
  return hasOwn(all, slug) ? all[slug] : undefined;
}

module.exports = { listThemes, getTheme, BUILTINS };
