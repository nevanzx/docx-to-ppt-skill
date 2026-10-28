'use strict';
const fs = require('fs');
const path = require('path');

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

function listThemes() {
  const all = { ...BUILTINS };
  const dir = path.join(__dirname, 'themes');
  if (fs.existsSync(dir)) {
    for (const name of fs.readdirSync(dir)) {
      if (!name.endsWith('.theme.json')) continue;
      try {
        const t = JSON.parse(fs.readFileSync(path.join(dir, name), 'utf-8'));
        if (!t || !t.slug) { console.warn(`Skipping ${name}: missing slug.`); continue; }
        if (all[t.slug]) { console.warn(`Skipping ${name}: slug "${t.slug}" shadows a built-in.`); continue; }
        all[t.slug] = t;
      } catch (e) {
        console.warn(`Skipping ${name}: ${e.message}`);
      }
    }
  }
  return all;
}

function getTheme(slug) {
  return listThemes()[slug];
}

module.exports = { listThemes, getTheme, BUILTINS };
