'use strict';
const fs = require('fs');
const path = require('path');

const DEFAULT_MARGINS = { x: 0.45, top: 0.35, bottom: 0.30 };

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

function normalizeTheme(t) {
  if (!t || typeof t !== 'object' || Array.isArray(t)) {
    return { error: 'not a JSON object' };
  }
  if (typeof t.slug !== 'string' || !t.slug.trim()) {
    return { error: 'missing "slug"' };
  }
  if (['__proto__', 'constructor', 'prototype'].includes(t.slug)) {
    return { error: `reserved slug "${t.slug}"` };
  }
  for (const key of ['colors', 'fonts', 'type', 'chrome']) {
    if (!t[key] || typeof t[key] !== 'object') {
      return { error: `missing "${key}"` };
    }
  }
  for (const key of ['background', 'text', 'accent']) {
    if (typeof t.colors[key] !== 'string' || !t.colors[key].trim()) {
      return { error: `missing "colors.${key}"` };
    }
  }
  for (const key of ['display', 'condensed', 'body']) {
    if (!t.fonts[key] || typeof t.fonts[key].face !== 'string' || !t.fonts[key].face.trim()) {
      return { error: `missing "fonts.${key}.face"` };
    }
  }

  const chrome = t.chrome;
  if (!chrome.preset) chrome.preset = 'generic';
  if (!Array.isArray(chrome.accentCycle) || chrome.accentCycle.length === 0) {
    const paletteKeys = Object.keys(t.colors.palette || {});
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

  return { theme: t };
}

function listThemes() {
  const all = Object.assign(Object.create(null), BUILTINS);
  const sources = Object.create(null);
  for (const slug of Object.keys(all)) sources[slug] = 'built-in';

  const dir = path.join(__dirname, 'themes');
  let names;
  try {
    if (!fs.existsSync(dir)) return all;
    names = fs.readdirSync(dir).sort();
  } catch (e) {
    console.warn(`Could not read theme directory "${dir}": ${e.message}`);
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
  return all;
}

function getTheme(slug) {
  if (typeof slug !== 'string' || !slug) return undefined;
  const all = listThemes();
  return hasOwn(all, slug) ? all[slug] : undefined;
}

module.exports = { listThemes, getTheme, BUILTINS };
