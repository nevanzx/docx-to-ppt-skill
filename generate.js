// generate.js — PPTX generation engine
// Usage: node generate.js <spec.json> --config <config.json> --output <output.pptx>

const fs = require('fs');
const path = require('path');
const PptxGenJS = require('pptxgenjs');

// --- Argument parsing ---
const args = process.argv.slice(2);
const specPath = args.find(a => !a.startsWith('--'));
const configPath = args.includes('--config') ? args[args.indexOf('--config') + 1] : 'config.json';
const outputPath = args.includes('--output') ? args[args.indexOf('--output') + 1] : null;
const slidesFilter = args.includes('--slides') ? args[args.indexOf('--slides') + 1] : null;
const themeIdx = args.indexOf('--theme');
const themeArg = themeIdx >= 0 ? args[themeIdx + 1] : null;

const { listThemes, getTheme } = require('./themes');
const os = require('os');

if (args.includes('--list-themes')) {
  const all = listThemes();
  for (const slug of Object.keys(all).sort()) {
    console.log(`${slug.padEnd(18)} ${all[slug].name} — ${all[slug].tagline || ''}`);
  }
  process.exit(0);
}

if (!specPath) {
  console.error('Usage: node generate.js <spec.json> --config <config.json> --output <output.pptx> [--theme <slug>] [--slides N-M] [--list-themes]');
  process.exit(1);
}

if (themeIdx >= 0 && (!themeArg || themeArg.startsWith('--'))) {
  console.error('Usage: node generate.js <spec.json> --config <config.json> --output <output.pptx> [--theme <slug>] [--slides N-M] [--list-themes]');
  process.exit(1);
}

// --- Load config ---
let config;
try {
  config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
} catch (e) {
  console.warn(`Config not found at ${configPath}, using defaults.`);
  config = getDefaultConfig();
}

// --- Load slide spec ---
let slides;
try {
  slides = JSON.parse(fs.readFileSync(specPath, 'utf-8'));
} catch (e) {
  console.error(`Failed to read slide spec: ${specPath}`);
  process.exit(1);
}

if (!Array.isArray(slides) || slides.length === 0) {
  console.error('Slide spec is empty or not an array.');
  process.exit(1);
}

// --- Filter slides if --slides flag is provided ---
if (slidesFilter) {
  const parts = slidesFilter.split('-').map(Number);
  let filtered;
  if (parts.length === 1 && !isNaN(parts[0])) {
    filtered = [slides[parts[0] - 1]].filter(Boolean);
  } else if (parts.length === 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
    filtered = slides.slice(parts[0] - 1, parts[1]);
  } else {
    console.error(`Invalid --slides value: "${slidesFilter}". Use a number (e.g. 5) or range (e.g. 5-7).`);
    process.exit(1);
  }
  if (filtered.length === 0) {
    console.error(`--slides ${slidesFilter} matched no slides (spec has ${slides.length} slides).`);
    process.exit(1);
  }
  slides = filtered;
  console.log(`Filtered to ${slides.length} slide(s) (--slides ${slidesFilter})`);
}

// --- Validate slide spec ---
function validateSlideSpec(slides) {
  const errors = [];
  const knownTypes = ['title', 'section', 'content', 'takeaways', 'agenda', 'cta'];
  const structuredFields = ['comparison', 'prosCons', 'keyTerms', 'classification',
    'timeline', 'quote', 'stats', 'caseStudy', 'formula', 'equation', 'checklist', 'table', 'chart'];

  // Check for duplicate title or takeaways slides
  const typeCounts = {};
  slides.forEach(s => { typeCounts[s.type] = (typeCounts[s.type] || 0) + 1; });
  if (typeCounts['title'] > 1) errors.push('Multiple title slides found — only one allowed.');
  if (typeCounts['takeaways'] > 1) errors.push('Multiple takeaways slides found — only one allowed.');
  if (typeCounts['agenda'] > 1) errors.push('Multiple agenda slides found — only one allowed.');
  if (typeCounts['cta'] > 1) errors.push('Multiple cta slides found — only one allowed.');

  slides.forEach((s, i) => {
    const label = `Slide ${i + 1}`;

    if (!s.type) {
      errors.push(`${label}: missing "type" field.`);
      return;
    }
    if (!knownTypes.includes(s.type)) {
      errors.push(`${label}: unknown type "${s.type}". Must be one of: ${knownTypes.join(', ')}.`);
      return;
    }

    // Title slides
    if (s.type === 'title') {
      if (!s.headline) errors.push(`${label}: title slide missing "headline".`);
    }

    // Section slides
    if (s.type === 'section') {
      if (!s.heading) errors.push(`${label}: section slide missing "heading".`);
    }

    // Content slides
    if (s.type === 'content') {
      if (!s.headline) errors.push(`${label}: content slide missing "headline".`);

      // Check structured fields — at most one
      const usedStructs = structuredFields.filter(f => {
        const val = s[f];
        if (val === null || val === undefined) return false;
        if (Array.isArray(val)) return val.length > 0;
        if (typeof val === 'object') return Object.keys(val).length > 0;
        return false;
      });
      if (usedStructs.length > 1) {
        errors.push(`${label}: multiple structured fields used — ${usedStructs.join(', ')}. Pick only one per slide.`);
      }

      // Check that definition and explanation aren't both present
      if (s.definition && s.explanation) {
        errors.push(`${label}: both "definition" and "explanation" used. Pick one — they serve the same role.`);
      }

      // steps should be 1-6 items
      if (s.steps && (s.steps.length < 1 || s.steps.length > 6)) {
        errors.push(`${label}: "steps" must have 1-6 items, got ${s.steps.length}.`);
      }

      // timeline should be 3-8 items
      if (s.timeline && (s.timeline.length < 3 || s.timeline.length > 8)) {
        errors.push(`${label}: "timeline" should have 3-8 entries, got ${s.timeline.length}.`);
      }

      // keyTerms should be 3-6 items
      if (s.keyTerms && (s.keyTerms.length < 3 || s.keyTerms.length > 6)) {
        errors.push(`${label}: "keyTerms" should have 3-6 entries, got ${s.keyTerms.length}.`);
      }

      // classification should be 2-5 items
      if (s.classification && (s.classification.length < 2 || s.classification.length > 5)) {
        errors.push(`${label}: "classification" must have 2-5 entries, got ${s.classification.length}.`);
      }

      // table must have headers and rows
      if (s.table) {
        if (!s.table.headers || !Array.isArray(s.table.headers) || s.table.headers.length === 0) {
          errors.push(`${label}: "table" missing "headers" array.`);
        }
        if (!s.table.rows || !Array.isArray(s.table.rows) || s.table.rows.length === 0) {
          errors.push(`${label}: "table" missing "rows" array.`);
        }
      }

      // chart must have a valid kind, 2-8 categories, 1-3 numeric series
      if (s.chart) {
        const ch = s.chart;
        if (!['line', 'bar', 'column'].includes(ch.kind)) {
          errors.push(`${label}: chart "kind" must be line, bar, or column.`);
        }
        if (!Array.isArray(ch.categories) || ch.categories.length < 2 || ch.categories.length > 8) {
          errors.push(`${label}: chart "categories" must have 2-8 entries.`);
        } else {
          const seen = new Set();
          const duplicates = new Set();
          ch.categories.forEach(cat => {
            const key = String(cat);
            if (seen.has(key)) duplicates.add(key);
            seen.add(key);
          });
          if (duplicates.size > 0) {
            errors.push(`${label}: chart "categories" must be unique; duplicate(s): ${[...duplicates].join(', ')}.`);
          }
        }
        if (!Array.isArray(ch.series) || ch.series.length < 1 || ch.series.length > 3) {
          errors.push(`${label}: chart "series" must have 1-3 entries.`);
        } else {
          ch.series.forEach((sr, j) => {
            if (!Array.isArray(sr.values) || sr.values.length !== (ch.categories || []).length) {
              errors.push(`${label}: chart series ${j + 1} values must match categories length.`);
            }
            if (Array.isArray(sr.values) && sr.values.some(v => typeof v !== 'number' || !Number.isFinite(v))) {
              errors.push(`${label}: chart series ${j + 1} values must be numbers.`);
            }
          });
        }
      }
    }

    // Takeaways slides
    if (s.type === 'takeaways') {
      if (!s.bullets || s.bullets.length === 0) {
        errors.push(`${label}: takeaways slide missing "bullets" (need 2-5 key points).`);
      } else if (s.bullets.length < 2 || s.bullets.length > 5) {
        console.warn(`${label}: takeaways has ${s.bullets.length} bullets (recommended 2-5); rendering anyway.`);
      }
    }

    // Agenda slides
    if (s.type === 'agenda') {
      if (!s.heading) errors.push(`${label}: agenda slide missing "heading".`);
      if (!Array.isArray(s.items) || s.items.length < 3 || s.items.length > 6) {
        errors.push(`${label}: agenda "items" must have 3-6 entries.`);
      } else {
        s.items.forEach((it, j) => {
          if (!it || !it.label) errors.push(`${label}: agenda item ${j + 1} missing "label".`);
        });
      }
    }

    // CTA slides
    if (s.type === 'cta') {
      if (!s.heading) errors.push(`${label}: cta slide missing "heading".`);
      if (!Array.isArray(s.steps) || s.steps.length < 2 || s.steps.length > 4) {
        errors.push(`${label}: cta "steps" must have 2-4 entries.`);
      } else {
        s.steps.forEach((st, j) => {
          if (!st || !st.title) errors.push(`${label}: cta step ${j + 1} missing "title".`);
        });
      }
    }
  });

  if (errors.length > 0) {
    console.error('\n=== Slide Spec Validation Errors ===');
    errors.forEach(e => console.error('  ✗ ' + e));
    console.error(`\n${errors.length} error(s) found. Fix the .slidespec.json and try again.\n`);
    process.exit(1);
  }

  console.log(`Slide spec validated: ${slides.length} slide(s), no errors.`);
}
validateSlideSpec(slides);

// --- Resolve theme slug ---
// NOTE: config.theme predates the theme registry. Configs written by older
// configurators may store palette preset names there ("light", "dark",
// "corporate", "minimal"), which are NOT registry slugs. Those values are
// ignored with a warning and config.colors/config.fonts apply as before.
const theme = themeArg
  ? getTheme(themeArg)
  : (config.theme ? getTheme(config.theme) : undefined);

if (themeArg && !theme) {
  console.error(`Unknown theme "${themeArg}". Available: ${Object.keys(listThemes()).sort().join(', ')}`);
  process.exit(1);
}
if (!themeArg && config.theme && !theme) {
  console.warn(`Ignoring unknown config theme "${config.theme}"; using config colors/fonts.`);
}
if (theme) {
  console.log(`Theme: ${theme.name} (${theme.slug})`);
}

// --- Warn about missing theme fonts (non-blocking, Windows only) ---
if (theme && process.platform === 'win32') {
  const fontDirs = ['C:\\Windows\\Fonts'];
  if (process.env.LOCALAPPDATA) {
    fontDirs.push(path.join(process.env.LOCALAPPDATA, 'Microsoft', 'Windows', 'Fonts'));
  }
  const installed = [];
  for (const dir of fontDirs) {
    try {
      if (!fs.existsSync(dir)) continue;
      installed.push(...fs.readdirSync(dir));
    } catch {
      // Unreadable font directory: skip it rather than failing generation.
    }
  }
  const normalized = installed
    .filter(n => /\.(ttf|otf|ttc)$/i.test(n))
    .map(n => n.toLowerCase().replace(/[^a-z0-9]/g, ''));
  const faces = [theme.fonts.display.face, theme.fonts.condensed.face, theme.fonts.body.face];
  const seen = new Set();
  for (const face of faces) {
    if (!face) continue;
    const token = face.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!token || seen.has(token)) continue;
    seen.add(token);
    if (!normalized.some(n => n.startsWith(token))) {
      console.warn(`Font "${face}" not installed. Run install-fonts.ps1 (see fonts/README.md) or the deck will substitute it.`);
    }
  }
}

const rtheme = theme ? require('./render/theme') : null;

// --- Resolve output path ---
const outFile = outputPath || specPath.replace(/\.json$/, '.pptx');

// --- Default config ---
function getDefaultConfig() {
  return {
    theme: '',
    colors: {
      background: 'F8FAFC', accent: '1E40AF', accentLight: 'DBEAFE',
      text: '1E293B', textLight: '64748B',
      sectionBg: '1E40AF', sectionText: 'FFFFFF'
    },
    fonts: {
      title: { face: 'Calibri', size: 44 },
      headline: { face: 'Calibri', size: 30 },
      body: { face: 'Calibri', size: 18 }
    },
    layout: '16x9',
    images: { enabled: false, pexelsKey: '' },
    logo: null,
    maxSlides: 0
  };
}

// --- Create presentation ---
const pres = new PptxGenJS();
const layoutMap = { '16x9': 'LAYOUT_WIDE', '4x3': 'LAYOUT_4x3' };
pres.layout = layoutMap[config.layout] || 'LAYOUT_WIDE';
pres.author = 'DOCX-to-PPT Skill';
const deckTitle = slides.find(s => s.type === 'title')?.headline || 'Presentation';
const totalSlides = slides.length;
pres.title = deckTitle;

// --- Slide dimensions ---
const slideW = config.layout === '4x3' ? 10 : 13.33;
const slideH = 7.5;

// --- Colors (with defaults for new fields) ---
const c = theme
  ? { ...theme.colors, background: theme.colors.background, accentLight: theme.colors.accentLight }
  : {
      background: config.colors.background || 'FFFFFF',
      accent: config.colors.accent || '2563EB',
      accentLight: config.colors.accentLight || 'DBEAFE',
      text: config.colors.text || '1F2937',
      textLight: config.colors.textLight || '64748B',
      sectionBg: config.colors.sectionBg || '2563EB',
      sectionText: config.colors.sectionText || 'FFFFFF'
    };
const f = theme
  ? {
      title: { face: theme.fonts.display.face, size: (theme.type.title || {}).size || 46 },
      headline: { face: theme.fonts.display.face, size: (theme.type.headline || {}).size || 28 },
      body: { face: theme.fonts.body.face, size: (theme.type.body || {}).size || 14 }
    }
  : config.fonts;

// --- Define Slide Masters ---

// Master: TITLE — clean with top accent bar
pres.defineSlideMaster({
  title: 'TITLE',
  background: { color: c.background },
  objects: [
    // Top accent bar
    { rect: { x: 0, y: 0, w: '100%', h: 0.08, fill: { color: c.accent } } },
    // Bottom accent bar (thinner)
    { rect: { x: 0, y: slideH - 0.04, w: '100%', h: 0.04, fill: { color: c.accentLight } } },
    // Subtle side accent (left)
    { rect: { x: 0, y: 0, w: 0.04, h: '100%', fill: { color: c.accent } } }
  ]
});

// Master: SECTION — full-bleed color with subtle overlay
pres.defineSlideMaster({
  title: 'SECTION',
  background: { color: c.sectionBg },
  objects: theme ? [] : [
    // Decorative diagonal-like bar (using rects)
    { rect: { x: 0, y: 0, w: slideW * 0.3, h: '100%', fill: { color: c.accent, transparency: 85 } } },
    // Bottom accent
    { rect: { x: 0, y: slideH - 0.06, w: '100%', h: 0.06, fill: { color: c.sectionText, transparency: 70 } } }
  ]
});

// Master: CONTENT — clean background (accent bars added per-slide so they sit above image overlays)
pres.defineSlideMaster({
  title: 'CONTENT',
  background: { color: c.background },
  objects: []
});

console.log(`Generating ${slides.length} slides → ${outFile}`);

// --- Rich text parser ---
function parseRichText(text) {
  const parts = [];
  let remaining = text;
  while (remaining.length > 0) {
    const boldMatch = remaining.match(/^\*\*(.+?)\*\*/);
    if (boldMatch) {
      parts.push({ text: boldMatch[1], options: { bold: true } });
      remaining = remaining.slice(boldMatch[0].length);
    } else {
      const nextBold = remaining.indexOf('**');
      if (nextBold === -1) {
        parts.push({ text: remaining, options: {} });
        break;
      } else {
        parts.push({ text: remaining.slice(0, nextBold), options: {} });
        remaining = remaining.slice(nextBold);
      }
    }
  }
  return parts.length > 0 ? parts : [{ text: text, options: {} }];
}

// --- Image fetching (Pexels) with local cache ---
const imageCacheDir = path.join(os.tmpdir(), 'docx-to-ppt-pexels-cache');
if (!fs.existsSync(imageCacheDir)) fs.mkdirSync(imageCacheDir, { recursive: true });

function getCachePath(keyword) {
  const cacheKey = keyword.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return path.join(imageCacheDir, cacheKey + '.json');
}

async function fetchPexelsImage(keyword, apiKey) {
  if (!apiKey || !keyword) return null;

  // Check cache first
  const cachePath = getCachePath(keyword);
  if (fs.existsSync(cachePath)) {
    try {
      const cached = JSON.parse(fs.readFileSync(cachePath, 'utf-8'));
      if (cached.url) {
        console.log(`  [cache] "${keyword}" → cached image`);
        return cached.url;
      }
    } catch (_) { /* cache corrupt, refetch */ }
  }

  try {
    const resp = await fetch(
      `https://api.pexels.com/v1/search?query=${encodeURIComponent(keyword)}&per_page=1`,
      { headers: { Authorization: apiKey } }
    );
    if (!resp.ok) return null;
    const data = await resp.json();
    if (data.photos && data.photos.length > 0) {
      const url = data.photos[0].src.large2x; // 1880px for full-bleed backgrounds
      // Cache the result
      fs.writeFileSync(cachePath, JSON.stringify({ url, keyword, cachedAt: new Date().toISOString() }), 'utf-8');
      return url;
    }
  } catch (e) {
    console.warn(`  Pexels fetch failed for "${keyword}": ${e.message}`);
  }
  return null;
}

// --- Helper: apply base styling to rich parts ---
function styleRichPart(part, f, c, opts = {}) {
  part.options.fontSize = part.options.fontSize || f.body.size;
  part.options.fontFace = part.options.fontFace || f.body.face;
  part.options.color = part.options.color || c.text;
  part.options.align = 'justify';
  part.options.lineSpacingMultiple = 1.2;
  if (opts.bullet) part.options.bullet = { code: '25CF', color: c.accent };
  if (opts.breakLine) part.options.breakLine = true;
  return part;
}

// --- Overflow helpers ---
// Uses font-size-aware formula: each part's height = textLines × (fontSize × lineSpacing / 72)
// charsPerLine = textWidth × 72 / (fontSize × 0.5) where 0.5 = Calibri avg char-width ratio

const AVG_CHAR_WIDTH_RATIO = 0.5;   // Calibri: average character width ≈ fontSize × 0.5 points
const POINTS_PER_INCH = 72;

function estimateBodyHeight(bodyParts) {
  const textW = slideW - 1.2; // usable text width in inches (12.13" for 16:9)
  let totalHeight = 0;

  for (const part of bodyParts) {
    const len = (part.text || '').length;
    if (len === 0) continue;

    const fontSize = part.options.fontSize || 16;
    const lineSpacing = part.options.lineSpacingMultiple || 1.2;
    const paraSpaceAfter = part.options.paraSpaceAfter || 0;
    const paraSpaceBefore = part.options.paraSpaceBefore || 0;

    // chars per line = textWidth(inches) × 72 / (fontSize × avgCharWidthRatio)
    const charsPerLine = Math.floor(textW * POINTS_PER_INCH / (fontSize * AVG_CHAR_WIDTH_RATIO));
    const textLines = Math.max(1, Math.ceil(len / charsPerLine));

    // line height (inches) = fontSize(pt) × lineSpacing / 72
    const lineHeight = fontSize * lineSpacing / POINTS_PER_INCH;
    totalHeight += textLines * lineHeight;

    // inter-paragraph / inter-section spacing
    totalHeight += (paraSpaceBefore + paraSpaceAfter) / POINTS_PER_INCH;
  }

  return totalHeight;
}

function contentFits(bodyParts, availableHeightInches) {
  return estimateBodyHeight(bodyParts) <= availableHeightInches;
}

// --- Adaptive typography ---
// Height grows with the square of the font scale (fewer chars per line AND
// taller lines), so the largest scale that still fits is sqrt(ratio).
const MAX_FIT_SCALE = 1.45;

function fitScale(bodyParts, availableHeightInches) {
  const estimated = estimateBodyHeight(bodyParts);
  if (estimated <= 0) return 1;
  const scale = Math.sqrt(availableHeightInches / estimated);
  return Math.max(1, Math.min(MAX_FIT_SCALE, scale * 0.98));
}

function scaleBodyParts(bodyParts, scale) {
  if (scale <= 1.001) return bodyParts;
  return bodyParts.map(part => {
    const options = { ...part.options };
    if (options.fontSize) {
      options.fontSize = Math.round(options.fontSize * scale * 10) / 10;
    }
    return { ...part, options };
  });
}

function splitBodyParts(bodyParts) {
  const totalChars = bodyParts.reduce((s, p) => s + (p.text || '').length, 0);
  const halfway = totalChars / 2;

  // Find the best semantic split point near halfway
  // Priority: section boundary (large paraSpaceAfter + breakLine) > paragraph boundary (breakLine) > any boundary
  let bestSplit = Math.max(1, Math.ceil(bodyParts.length / 2));
  let bestScore = Infinity;

  for (let i = 1; i < bodyParts.length - 1; i++) {
    const cumulative = bodyParts.slice(0, i).reduce((s, p) => s + (p.text || '').length, 0);
    const distance = Math.abs(cumulative - halfway);

    // Score: lower is better. Section boundaries get a bonus.
    const opts = bodyParts[i - 1].options || {};
    const isSectionBoundary = opts.breakLine && (opts.paraSpaceAfter || 0) >= 8;
    const isParaBoundary = opts.breakLine && (opts.paraSpaceAfter || 0) >= 4;
    const isAnyBoundary = opts.breakLine;

    // Heavily prefer section boundaries, then paragraph boundaries
    let score = distance;
    if (isSectionBoundary) score *= 0.3;      // 70% bonus — strongly prefer
    else if (isParaBoundary) score *= 0.5;     // 50% bonus
    else if (isAnyBoundary) score *= 0.8;      // 20% bonus
    else score *= 1.5;                         // penalty for splitting mid-flow

    if (score < bestScore) {
      bestScore = score;
      bestSplit = i;
    }
  }

  return { first: bodyParts.slice(0, bestSplit), second: bodyParts.slice(bestSplit) };
}

// --- Build slides ---
async function buildSlides() {
  let slideNum = 0;

  for (const s of slides) {
    slideNum++;

    switch (s.type) {
      // ===================================================================
      // TITLE SLIDE
      // ===================================================================
      case 'title': {
        if (!theme) {
          const sl = pres.addSlide({ masterName: 'TITLE' });

          // Accent bar under the title area
          sl.addShape(pres.ShapeType.rect, {
            x: 1.5, y: 3.0, w: slideW - 3, h: 0.04,
            fill: { color: c.accentLight }
          });

          // Main title
          sl.addText(s.headline, {
            x: 1, y: 1.2, w: slideW - 2, h: 1.6,
            fontSize: f.title.size, fontFace: f.title.face,
            color: c.accent, bold: true, align: 'center',
            valign: 'bottom'
          });

          // Subtitle
          if (s.subtitle) {
            sl.addText(s.subtitle, {
              x: 1.5, y: 3.3, w: slideW - 3, h: 0.8,
              fontSize: 18, fontFace: f.body.face,
              color: c.textLight, align: 'center', valign: 'top'
            });
          }

          // Source & date footer
          const metaLine = [s.source, s.date].filter(Boolean).join(' — ');
          if (metaLine) {
            sl.addText(metaLine, {
              x: 1.5, y: 4.5, w: slideW - 3, h: 0.4,
              fontSize: 11, fontFace: f.body.face,
              color: c.textLight, align: 'center', italic: true
            });
          }

          sl.addNotes(`Title slide: ${s.headline}`);
        } else {
          const sl = pres.addSlide({ masterName: 'TITLE' });
          const { x, top, bottom } = theme.chrome.margins;
          const titleType = { size: 54, upper: true, charSpacing: -1, ...(theme.type.title || {}) };
          const subtitleType = { size: 16, ...(theme.type.subtitle || {}) };
          const sourceType = { size: 16, upper: true, charSpacing: 1.2, ...(theme.type.source || {}) };
          const dateType = { size: 18, upper: true, ...(theme.type.date || {}) };
          sl.background = { color: theme.colors.background };
          const stencilTitle = theme.chrome.preset === 'stencil-tablet';
          if (stencilTitle) {
            sl.addShape(pres.ShapeType.roundRect, {
              x, y: top + 0.05, w: 0.56, h: 0.56,
              fill: { color: rtheme.paletteColor(theme, 'orange') }, rectRadius: 0.11
            });
          }
          const titleY = stencilTitle ? 1.55 : top + 0.6;
          const titleH = stencilTitle ? 2.6 : 2.2;
          sl.addText(rtheme.upper(s.headline, titleType.upper), {
            x, y: titleY, w: slideW - 2 * x, h: titleH,
            fontFace: theme.fonts.display.face, fontSize: titleType.size,
            bold: true, color: theme.colors.ink, valign: stencilTitle ? 'bottom' : 'top',
            align: 'left', lineSpacingMultiple: 0.92, charSpacing: titleType.charSpacing,
            margin: 0, fit: 'shrink'
          });
          if (s.subtitle) {
            sl.addText(s.subtitle, {
              x, y: stencilTitle ? 4.35 : titleY + titleH + 0.15, w: slideW * 0.6, h: 0.9,
              fontFace: theme.fonts.body.face, fontSize: subtitleType.size, color: theme.colors.ink,
              valign: 'top', margin: 0, lineSpacingMultiple: 1.3
            });
          }
          if (s.source) {
            sl.addText(rtheme.upper(s.source, sourceType.upper), {
              x, y: slideH - bottom - 0.45, w: 5.0, h: 0.3,
              fontFace: theme.fonts.condensed.face, fontSize: sourceType.size, bold: true,
              color: theme.colors.ink, charSpacing: sourceType.charSpacing, valign: 'middle', margin: 0
            });
          }
          if (s.date) {
            sl.addText(rtheme.upper(s.date, dateType.upper), {
              x: slideW - x - 4.0, y: slideH - bottom - 0.5, w: 4.0, h: 0.4,
              fontFace: theme.fonts.display.face, fontSize: dateType.size, bold: true,
              color: theme.colors.ink, align: 'right', valign: 'middle', margin: 0
            });
          }
          sl.addNotes(`Title slide: ${s.headline}`);
        }
        break;
      }

      // ===================================================================
      // SECTION SLIDE
      // ===================================================================
      case 'section': {
        if (!theme) {
          const sl = pres.addSlide({ masterName: 'SECTION' });

          // Large semi-transparent number
          sl.addText(String(s.number || slideNum).padStart(2, '0'), {
            x: 0.8, y: 0.3, w: 3, h: slideH - 0.6,
            fontSize: 160, fontFace: f.title.face,
            color: c.sectionText, bold: true, align: 'left', valign: 'middle',
            transparency: 30
          });

          // Section heading
          sl.addText(s.heading, {
            x: 3.0, y: 0.5, w: slideW - 4, h: slideH - 1,
            fontSize: f.headline.size + 4, fontFace: f.headline.face,
            color: c.sectionText, bold: true, align: 'left', valign: 'middle'
          });
        } else {
          const sl = pres.addSlide({ masterName: 'SECTION' });
          const { x, top, bottom } = theme.chrome.margins;
          sl.background = { color: theme.colors.sectionBg };
          sl.addText(String(s.number || slideNum).padStart(2, '0'), {
            x, y: 0.9, w: 4.2, h: 4.2,
            fontFace: theme.fonts.display.face, fontSize: theme.type.sectionNum.size,
            bold: true, color: theme.colors.ink, transparency: 12,
            align: 'left', valign: 'middle', margin: 0
          });
          rtheme.drawChrome(sl, pres, theme, {
            slideW, slideH, slideNum, total: totalSlides,
            eyebrow: `Section ${String(s.number || slideNum).padStart(2, '0')}`,
            meta: '', deckTitle
          });
          sl.addText(rtheme.upper(s.heading, theme.type.section.upper), {
            x: 4.6, y: 2.1, w: slideW - 4.6 - x, h: 2.4,
            fontFace: theme.fonts.display.face, fontSize: theme.type.section.size,
            bold: true, color: theme.colors.ink, valign: 'middle',
            lineSpacingMultiple: 0.95, margin: 0, fit: 'shrink'
          });
        }
        break;
      }

      // ===================================================================
      // CONTENT SLIDE
      // ===================================================================
      case 'content': {
        // Pre-fetch image before slide creation
        let imgUrl = null;
        if (!theme && config.images.enabled && s.imageKeyword) {
          imgUrl = await fetchPexelsImage(s.imageKeyword, config.images.pexelsKey);
        }

        // Layout constants
        const textX = theme ? theme.chrome.margins.x : 0.6;
        const textW = theme ? slideW - 2 * textX : slideW - 1.2;
        const headlineY = 0.45;
        const headlineH = 0.7;
        const underlineY = headlineY + headlineH + 0.06;
        const bodyY = theme ? 2.02 : underlineY + 0.18;
        const bodyH = theme ? slideH - bodyY - 0.62 : slideH - bodyY - 0.3;
        const sf = f.body.size;
        const sm = sf - 2;

        // Shared style presets
        const labelOpts = { fontSize: sf, fontFace: f.body.face, color: c.accent, bold: true, align: 'justify', lineSpacingMultiple: 1.2 };
        const defOpts  = { fontSize: sf, fontFace: f.body.face, color: c.text, align: 'justify', lineSpacingMultiple: 1.2 };
        const bulletOpts = (sz, extra) => ({
          fontSize: sz, fontFace: f.body.face, color: c.text, align: 'justify',
          lineSpacingMultiple: 1.15, bullet: { code: '25CF', color: c.accent },
          ...extra
        });

        // --- Chrome renderer (shared across all content sub-types) ---
        const renderContentChrome = (sl) => {
          if (!theme) {
            if (imgUrl) {
              try {
                sl.addImage({ path: imgUrl, x: 0, y: 0, w: slideW, h: slideH, sizing: { type: 'cover', w: slideW, h: slideH } });
              } catch (e) {
                console.warn(`  Image failed for "${s.imageKeyword}": ${e.message}`);
              }
            }
            sl.addShape(pres.ShapeType.rect, { x: 0, y: 0, w: slideW, h: slideH, fill: { color: 'FFFFFF', transparency: 40 } });
            sl.addShape(pres.ShapeType.rect, { x: 0, y: 0, w: slideW, h: 0.05, fill: { color: c.accent } });
            sl.addShape(pres.ShapeType.rect, { x: 0, y: slideH - 0.02, w: slideW, h: 0.02, fill: { color: c.accentLight } });
            if (s.topicHeading) {
              sl.addText(s.topicHeading, { x: 0.6, y: 0.12, w: slideW - 5, h: 0.25, fontSize: 10, fontFace: f.body.face, color: c.textLight });
            }
            sl.addText(String(slideNum), { x: slideW - 1.2, y: 0.12, w: 0.7, h: 0.25, fontSize: 10, fontFace: f.body.face, color: c.textLight, align: 'right' });
            sl.addText(s.headline, { x: textX, y: headlineY, w: textW, h: headlineH, fontSize: f.headline.size, fontFace: f.headline.face, color: c.text, bold: true, valign: 'bottom' });
            sl.addShape(pres.ShapeType.rect, { x: textX, y: underlineY, w: textW, h: 0.025, fill: { color: c.accent } });
            return;
          }
          sl.background = { color: theme.colors.background };
          const m = theme.chrome.margins;
          rtheme.drawChrome(sl, pres, theme, {
            slideW, slideH, slideNum, total: totalSlides,
            eyebrow: s.topicHeading || '', meta: '', deckTitle
          });
          sl.addText(rtheme.upper(s.headline, theme.type.headline.upper), {
            x: m.x, y: 0.78, w: slideW - 2 * m.x, h: 1.0,
            fontFace: theme.fonts.display.face, fontSize: theme.type.headline.size,
            bold: true, color: theme.colors.ink, valign: 'bottom',
            lineSpacingMultiple: 0.95, margin: 0, fit: 'shrink'
          });
          sl.addShape(pres.ShapeType.rect, {
            x: m.x, y: 1.84, w: slideW - 2 * m.x, h: theme.chrome.hairline / 72,
            fill: { color: theme.colors.ink }
          });
        };

        // ================================================================
        // TWO-COLUMN: comparison
        // ================================================================
        if (s.comparison) {
          if (theme) {
            const sl = pres.addSlide({ masterName: 'CONTENT' });
            renderContentChrome(sl);
            const gap = 0.3;
            const colW = (textW - gap) / 2;
            const sides = [
              { side: s.comparison.left, fillKey: null, index: 0 },
              { side: s.comparison.right, fillKey: null, index: 1 }
            ];
            sides.forEach(({ side, index }, i) => {
              const x = textX + i * (colW + gap);
              const a = rtheme.accentAt(theme, index);
              rtheme.drawTablet(sl, pres, theme, { x, y: bodyY, w: colW, h: bodyH, fill: a.fill });
              sl.addText(rtheme.upper(side.heading, theme.type.cardHeadline.upper), {
                x: x + 0.22, y: bodyY + 0.2, w: colW - 0.44, h: 0.6,
                fontFace: rtheme.faceFor(theme, 'cardHeadline', theme.type.cardHeadline.size),
                fontSize: theme.type.cardHeadline.size, bold: true, color: a.ink,
                valign: 'top', margin: 0
              });
              const pts = side.points.map((p, j) => ({
                text: p,
                options: {
                  fontFace: theme.fonts.body.face, fontSize: theme.type.cardBody.size,
                  color: a.ink, bullet: { code: '25CF', color: a.ink },
                  breakLine: j < side.points.length - 1, paraSpaceAfter: 6,
                  lineSpacingMultiple: 1.25
                }
              }));
              sl.addText(pts, { x: x + 0.24, y: bodyY + 0.85, w: colW - 0.48, h: bodyH - 1.05, valign: 'top' });
            });
            if (s.notes) sl.addNotes(s.notes);
            break;
          }
          const sl = pres.addSlide({ masterName: 'CONTENT' });
          renderContentChrome(sl);

          const colW = (textW - 0.35) / 2;
          const leftX = textX;
          const rightX = textX + colW + 0.35;
          const colY = bodyY;
          const colH = bodyH;
          const hdrH = 0.38;

          // Left column header
          sl.addShape(pres.ShapeType.rect, { x: leftX, y: colY, w: colW, h: hdrH, fill: { color: c.accent }, rectRadius: 0.04 });
          sl.addText(s.comparison.left.heading, {
            x: leftX + 0.12, y: colY, w: colW - 0.24, h: hdrH,
            fontSize: 13, fontFace: f.body.face, color: 'FFFFFF', bold: true, valign: 'middle', align: 'center'
          });

          // Right column header
          sl.addShape(pres.ShapeType.rect, { x: rightX, y: colY, w: colW, h: hdrH, fill: { color: c.accentLight }, rectRadius: 0.04 });
          sl.addText(s.comparison.right.heading, {
            x: rightX + 0.12, y: colY, w: colW - 0.24, h: hdrH,
            fontSize: 13, fontFace: f.body.face, color: c.accent, bold: true, valign: 'middle', align: 'center'
          });

          // Left column points
          const lPts = s.comparison.left.points.map((p, i) => ({
            text: p, options: { fontSize: sm, fontFace: f.body.face, color: c.text, bullet: { code: '25CF', color: c.accent }, breakLine: i < s.comparison.left.points.length - 1, align: 'justify', lineSpacingMultiple: 1.15, paraSpaceAfter: 5 }
          }));
          sl.addText(lPts, { x: leftX + 0.08, y: colY + hdrH + 0.12, w: colW - 0.16, h: colH - hdrH - 0.12, valign: 'top' });

          // Right column points
          const rPts = s.comparison.right.points.map((p, i) => ({
            text: p, options: { fontSize: sm, fontFace: f.body.face, color: c.text, bullet: { code: '25CF', color: c.accent }, breakLine: i < s.comparison.right.points.length - 1, align: 'justify', lineSpacingMultiple: 1.15, paraSpaceAfter: 5 }
          }));
          sl.addText(rPts, { x: rightX + 0.08, y: colY + hdrH + 0.12, w: colW - 0.16, h: colH - hdrH - 0.12, valign: 'top' });

          if (s.notes) sl.addNotes(s.notes);
        }

        // ================================================================
        // TWO-COLUMN: prosCons
        // ================================================================
        else if (s.prosCons) {
          if (theme) {
            const sl = pres.addSlide({ masterName: 'CONTENT' });
            renderContentChrome(sl);
            const gap = 0.3;
            const colW = (textW - gap) / 2;
            const sides = [
              { heading: 'Pros / Advantages', points: s.prosCons.pros, fillKey: 'teal', index: 0 },
              { heading: 'Cons / Disadvantages', points: s.prosCons.cons, fillKey: 'magenta', index: 1 }
            ];
            sides.forEach(({ heading, points, fillKey, index }, i) => {
              const x = textX + i * (colW + gap);
              const a = rtheme.accentAt(theme, index);
              const fill = rtheme.paletteColor(theme, fillKey, index);
              const ink = (theme.colors.paletteInk && theme.colors.paletteInk[fillKey]) || a.ink;
              rtheme.drawTablet(sl, pres, theme, { x, y: bodyY, w: colW, h: bodyH, fill });
              sl.addText(rtheme.upper(heading, theme.type.cardHeadline.upper), {
                x: x + 0.22, y: bodyY + 0.2, w: colW - 0.44, h: 0.6,
                fontFace: rtheme.faceFor(theme, 'cardHeadline', theme.type.cardHeadline.size),
                fontSize: theme.type.cardHeadline.size, bold: true, color: ink,
                valign: 'top', margin: 0
              });
              const pts = points.map((p, j) => ({
                text: p,
                options: {
                  fontFace: theme.fonts.body.face, fontSize: theme.type.cardBody.size,
                  color: ink, bullet: { code: '25CF', color: ink },
                  breakLine: j < points.length - 1, paraSpaceAfter: 6,
                  lineSpacingMultiple: 1.25
                }
              }));
              sl.addText(pts, { x: x + 0.24, y: bodyY + 0.85, w: colW - 0.48, h: bodyH - 1.05, valign: 'top' });
            });
            if (s.notes) sl.addNotes(s.notes);
            break;
          }
          const sl = pres.addSlide({ masterName: 'CONTENT' });
          renderContentChrome(sl);

          const colW = (textW - 0.35) / 2;
          const leftX = textX;
          const rightX = textX + colW + 0.35;
          const colY = bodyY;
          const colH = bodyH;
          const hdrH = 0.38;

          // Pros header (green-tinted)
          sl.addShape(pres.ShapeType.rect, { x: leftX, y: colY, w: colW, h: hdrH, fill: { color: '16A34A' }, rectRadius: 0.04 });
          sl.addText('✓  Pros / Advantages', {
            x: leftX + 0.12, y: colY, w: colW - 0.24, h: hdrH,
            fontSize: 13, fontFace: f.body.face, color: 'FFFFFF', bold: true, valign: 'middle', align: 'center'
          });

          // Cons header (red-tinted)
          sl.addShape(pres.ShapeType.rect, { x: rightX, y: colY, w: colW, h: hdrH, fill: { color: 'DC2626' }, rectRadius: 0.04 });
          sl.addText('✗  Cons / Disadvantages', {
            x: rightX + 0.12, y: colY, w: colW - 0.24, h: hdrH,
            fontSize: 13, fontFace: f.body.face, color: 'FFFFFF', bold: true, valign: 'middle', align: 'center'
          });

          // Pros points (scaled to use the available column height)
          const pcFont = Math.min(24, sf + 6);
          const prosPts = s.prosCons.pros.map((p, i) => ({
            text: p, options: { fontSize: pcFont, fontFace: f.body.face, color: c.text, bullet: { code: '25CF', color: '16A34A' }, breakLine: i < s.prosCons.pros.length - 1, align: 'justify', lineSpacingMultiple: 1.15, paraSpaceAfter: 5 }
          }));
          sl.addText(prosPts, { x: leftX + 0.08, y: colY + hdrH + 0.12, w: colW - 0.16, h: colH - hdrH - 0.12, valign: 'top' });

          // Cons points
          const consPts = s.prosCons.cons.map((p, i) => ({
            text: p, options: { fontSize: pcFont, fontFace: f.body.face, color: c.text, bullet: { code: '25CF', color: 'DC2626' }, breakLine: i < s.prosCons.cons.length - 1, align: 'justify', lineSpacingMultiple: 1.15, paraSpaceAfter: 5 }
          }));
          sl.addText(consPts, { x: rightX + 0.08, y: colY + hdrH + 0.12, w: colW - 0.16, h: colH - hdrH - 0.12, valign: 'top' });

          if (s.notes) sl.addNotes(s.notes);
        }

        // ================================================================
        // VERTICAL TIMELINE
        // ================================================================
        else if (s.timeline && s.timeline.length > 0) {
          if (theme) {
            const sl = pres.addSlide({ masterName: 'CONTENT' });
            renderContentChrome(sl);
            const entries = s.timeline;
            const stepH = Math.min(1.05, (bodyH - 0.2) / entries.length);
            const lineX = textX + 1.55;
            sl.addShape(pres.ShapeType.rect, {
              x: lineX, y: bodyY + 0.1, w: 0.02,
              h: stepH * (entries.length - 1) + 0.25,
              fill: { color: theme.colors.ink }
            });
            entries.forEach((e, i) => {
              const y = bodyY + i * stepH;
              const a = rtheme.accentAt(theme, i);
              sl.addShape(pres.ShapeType.ellipse, { x: lineX - 0.07, y: y + 0.16, w: 0.16, h: 0.16, fill: { color: a.fill } });
              sl.addText(rtheme.upper(e.date, true), {
                x: textX, y: y + 0.1, w: 1.35, h: 0.3,
                fontFace: theme.fonts.display.face,
                fontSize: Math.max(10, Math.min(28, theme.type.date.size)),
                bold: true, color: theme.colors.ink, align: 'right', valign: 'middle', margin: 0
              });
              rtheme.drawTablet(sl, pres, theme, {
                x: lineX + 0.28, y, w: textW - 1.9, h: stepH - 0.08, fill: theme.colors.paper
              });
              sl.addText(e.description, {
                x: lineX + 0.5, y: y + 0.1, w: textW - 2.34, h: stepH - 0.28,
                fontFace: theme.fonts.body.face, fontSize: theme.type.cardBody.size,
                color: rtheme.contrastInk(theme, theme.colors.paper), valign: 'top', margin: 0, lineSpacingMultiple: 1.25
              });
            });
            if (s.notes) sl.addNotes(s.notes);
            break;
          }
          const sl = pres.addSlide({ masterName: 'CONTENT' });
          renderContentChrome(sl);

          const entries = s.timeline;
          const lineX = textX + 0.7;
          const dotR = 0.07;
          const entryH = Math.min(1.1, (bodyH - 0.2) / entries.length);
          const startY = bodyY + 0.15;

          // Vertical connector line
          sl.addShape(pres.ShapeType.rect, {
            x: lineX + dotR - 0.012, y: startY + dotR, w: 0.024,
            h: (entryH * (entries.length - 1)) + (entries.length > 1 ? dotR : 0),
            fill: { color: c.accentLight }
          });

          entries.forEach((entry, i) => {
            const y = startY + i * entryH;
            // Dot
            sl.addShape(pres.ShapeType.ellipse, { x: lineX, y: y, w: dotR * 2, h: dotR * 2, fill: { color: c.accent } });
            // Date
            sl.addText(entry.date, {
              x: textX, y: y - 0.03, w: 0.62, h: dotR * 2 + 0.06,
              fontSize: 10, fontFace: f.body.face, color: c.accent, bold: true, align: 'right', valign: 'middle'
            });
            // Description
            sl.addText(entry.description, {
              x: lineX + 0.30, y: y - 0.03, w: textW - 1.0, h: entryH - 0.06,
              fontSize: sm, fontFace: f.body.face, color: c.text, valign: 'top', align: 'justify', lineSpacingMultiple: 1.1
            });
          });

          if (s.notes) sl.addNotes(s.notes);
        }

        // ================================================================
        // QUOTE (themed tablet)
        // ================================================================
        else if (theme && s.quote && !s.definition && !s.explanation
          && !(s.examples && s.examples.length)
          && !(s.stats && s.stats.length) && !s.formula
          && !(s.checklist && s.checklist.length) && !(s.steps && s.steps.length)
          && !(s.keyTerms && s.keyTerms.length) && !(s.classification && s.classification.length)) {
          const sl = pres.addSlide({ masterName: 'CONTENT' });
          renderContentChrome(sl);
          const hasBullets = s.bullets && s.bullets.length > 0;
          const quoteH = hasBullets ? Math.min(bodyH * 0.66, 3.2) : bodyH;
          rtheme.drawTablet(sl, pres, theme, {
            x: textX, y: bodyY, w: textW, h: quoteH, fill: theme.colors.paper, outline: theme.colors.ink
          });
          const paperInk = rtheme.contrastInk(theme, theme.colors.paper);
          // Bullets sit outside the tablet, directly on the slide background, so they
          // need ink resolved against the background rather than the paper fill.
          const bgInk = rtheme.contrastInk(theme, theme.colors.background);
          sl.addText('\u201C', {
            x: textX + 0.3, y: bodyY + 0.05, w: 1.6, h: hasBullets ? 1.2 : 1.6,
            fontFace: theme.fonts.display.face, fontSize: hasBullets ? 100 : 130, bold: true,
            color: rtheme.paletteColor(theme, 'magenta'), transparency: 25, margin: 0
          });
          sl.addText(s.quote.text, {
            x: textX + 0.9, y: bodyY + 0.55, w: textW - 1.8,
            h: hasBullets ? quoteH - 1.5 : bodyH - 1.9,
            fontFace: theme.fonts.display.face, fontSize: 26, color: paperInk,
            valign: 'top', lineSpacingMultiple: 1.08, margin: 0, fit: 'shrink'
          });
          if (s.quote.attribution) {
            sl.addText(rtheme.upper(s.quote.attribution, true), {
              x: textX + 0.9,
              y: hasBullets ? bodyY + quoteH - 0.65 : bodyY + bodyH - 0.75,
              w: textW - 1.8, h: 0.35,
              fontFace: theme.fonts.condensed.face, fontSize: 12, bold: true,
              color: paperInk, charSpacing: 1.6, valign: 'middle', margin: 0
            });
          }
          if (hasBullets) {
            const bulletItems = s.bullets.map((b, i) => ({
              text: b,
              options: {
                fontFace: theme.fonts.body.face, fontSize: 12, color: bgInk,
                bullet: { code: '25CF', color: bgInk },
                breakLine: i < s.bullets.length - 1,
                paraSpaceAfter: 6, lineSpacingMultiple: 1.25
              }
            }));
            sl.addText(bulletItems, {
              x: textX, y: bodyY + quoteH + 0.16, w: textW,
              h: bodyH - quoteH - 0.16, valign: 'top', margin: 0
            });
          }
          if (s.notes) sl.addNotes(s.notes);
          break;
        }

        // ================================================================
        // CASE STUDY (structured panel)
        // ================================================================
        else if (s.caseStudy) {
          const sl = pres.addSlide({ masterName: 'CONTENT' });
          renderContentChrome(sl);

          const cs = s.caseStudy;
          const caseBody = [];

          // Case name as accent bar + text
          if (cs.caseName) {
            caseBody.push(
              { text: cs.caseName, options: { fontSize: sf + 2, fontFace: f.body.face, color: c.accent, bold: true, breakLine: true, paraSpaceAfter: 10, align: 'justify', lineSpacingMultiple: 1.2 } }
            );
          }

          // Background
          if (cs.background) {
            caseBody.push(
              { text: 'Background: ', options: { ...labelOpts, breakLine: false } },
              { text: cs.background, options: { ...defOpts, breakLine: true, paraSpaceAfter: 8 } }
            );
          }

          // Findings
          if (cs.findings && cs.findings.length > 0) {
            caseBody.push(
              { text: 'Key Findings: ', options: { ...labelOpts, breakLine: true, paraSpaceAfter: 3 } }
            );
            cs.findings.forEach((f, i) => {
              const isLast = i === cs.findings.length - 1 && !cs.implications;
              caseBody.push(
                { text: f, options: bulletOpts(sm, { breakLine: !isLast, paraSpaceAfter: isLast ? 10 : 3 }) }
              );
            });
          }

          // Implications
          if (cs.implications) {
            caseBody.push(
              { text: 'Implications: ', options: { ...labelOpts, breakLine: false } },
              { text: cs.implications, options: { ...defOpts, breakLine: true, paraSpaceAfter: 0 } }
            );
          }

          // Render — split if estimated height exceeds available body space
          if (contentFits(caseBody, bodyH)) {
            sl.addText(caseBody, { x: textX, y: bodyY, w: textW, h: bodyH, valign: 'top' });
          } else {
            const { first, second } = splitBodyParts(caseBody);
            sl.addText(first, { x: textX, y: bodyY, w: textW, h: bodyH, valign: 'top' });
            const sl2 = pres.addSlide({ masterName: 'CONTENT' });
            renderContentChrome(sl2);
            sl2.addText(second, { x: textX, y: bodyY, w: textW, h: bodyH, valign: 'top' });
          }
          if (s.notes) sl.addNotes(s.notes);
        }

        // ================================================================
        // CHART (native chart with stat-card fallback)
        // ================================================================
        else if (s.chart) {
          const sl = pres.addSlide({ masterName: 'CONTENT' });
          renderContentChrome(sl);
          const ch = s.chart;
          const chartType = ch.kind === 'line' ? pres.ChartType.line : pres.ChartType.bar;
          const data = ch.series.map(sr => ({ name: sr.name, labels: ch.categories, values: sr.values }));
          const opts = {
            x: textX + (theme ? 2.9 : 0), y: bodyY,
            w: textW - (theme ? 2.9 : 0), h: bodyH,
            chartColors: ch.series.map((_, i) => theme ? rtheme.accentAt(theme, i).fill : c.accent),
            showLegend: false,
            showValue: false,
            showTitle: false
          };
          if (ch.kind !== 'line') opts.barDir = ch.kind === 'bar' ? 'bar' : 'col';
          if (theme) {
            Object.assign(opts, {
              catAxisLabelFontFace: theme.fonts.condensed.face,
              catAxisLabelFontSize: 10,
              valAxisLabelFontFace: theme.fonts.condensed.face,
              valAxisLabelFontSize: 10,
              catAxisLineColor: theme.colors.ink,
              valAxisLineColor: theme.colors.ink,
              valGridLine: { color: theme.colors.ink, size: 1, style: 'dash' }
            });
          } else {
            Object.assign(opts, {
              catAxisLabelFontFace: f.body.face,
              catAxisLabelFontSize: 10,
              valAxisLabelFontFace: f.body.face,
              valAxisLabelFontSize: 10,
              catAxisLineColor: c.text,
              valAxisLineColor: c.text,
              valGridLine: { color: c.textLight, size: 1, style: 'dash' }
            });
          }
          let chartOk = true;
          try {
            sl.addChart(chartType, data, opts);
          } catch (e) {
            chartOk = false;
            console.warn(`  Chart failed (${e.message}); falling back to ${theme ? 'stat cards' : 'a value list'}.`);
            const last = ch.series[0].values;
            const n = ch.categories.length;
            if (theme) {
              const cardW = (textW - 0.2 * (n - 1)) / n;
              ch.categories.forEach((cat, i) => {
                rtheme.drawCard(sl, pres, theme, {
                  x: textX + i * (cardW + 0.2), y: bodyY, w: cardW, h: 2.2,
                  index: i, numeral: String(last[i]), headline: cat, body: ch.series[0].name
                });
              });
            } else {
              const list = ch.categories.map((cat, i) => ({
                text: `${cat}: ${last[i]}${ch.yLabel || ''}`,
                options: { fontSize: sm, fontFace: f.body.face, color: c.text, breakLine: i < n - 1, paraSpaceAfter: 6 }
              }));
              sl.addText(list, { x: textX, y: bodyY, w: textW, h: bodyH, valign: 'top' });
            }
          }
          if (theme && chartOk) {
            let legendY = bodyY + 0.2;
            ch.series.forEach((sr, i) => {
              const a = rtheme.accentAt(theme, i);
              sl.addShape(pres.ShapeType.rect, { x: textX, y: legendY + 0.06, w: 0.32, h: 0.06, fill: { color: a.fill } });
              sl.addText(rtheme.upper(sr.name, true), {
                x: textX + 0.42, y: legendY, w: 2.2, h: 0.25,
                fontFace: theme.fonts.condensed.face, fontSize: 10, bold: true,
                color: theme.colors.ink, charSpacing: 1.4, margin: 0
              });
              legendY += 0.32;
            });
          }
          if (chartOk && ch.yLabel) {
            sl.addText(ch.yLabel, {
              x: textX, y: bodyY + bodyH - 0.35, w: 0.8, h: 0.25,
              fontFace: theme ? theme.fonts.condensed.face : f.body.face, fontSize: 9,
              color: theme ? theme.colors.textLight : c.textLight, margin: 0
            });
          }
          if (s.notes) sl.addNotes(s.notes);
        }

        // ================================================================
        // TABLE (structured grid with header row)
        // ================================================================
        else if (s.table && s.table.headers && s.table.rows) {
          const sl = pres.addSlide({ masterName: 'CONTENT' });
          renderContentChrome(sl);

          const tbl = s.table;
          const nCols = tbl.headers.length;
          const nRows = tbl.rows.length + 1; // +1 for header row
          const tableY = bodyY;
          const maxTableH = bodyH;

          // --- Dynamic table width ---
          // Narrow tables don't need full slide width - center them
          const tableW = nCols <= 2 ? textW * 0.62
                       : nCols === 3 ? textW * 0.84
                       : textW;
          const tableX = textX + (textW - tableW) / 2;

          // --- Column widths (content-aware, computed per candidate font) ---
          const colMaxChars = tbl.headers.map((h, i) => Math.max(
            h.length,
            ...tbl.rows.map(r => String(r[i] || '').length)
          ));
          const colMaxToken = tbl.headers.map((h, i) => Math.max(
            ...String(h).split(/\s+/).map(w => w.length),
            ...tbl.rows.flatMap(r => String(r[i] || '').split(/\s+/).map(w => w.length)),
            1
          ));
          const colWeights = colMaxChars.map((chars, i) => {
            const boost = (i === 0 && nCols >= 3) ? 1.25 : 1.0;
            return chars * boost;
          });
          const weightSum = colWeights.reduce((a, b) => a + b, 0);

          // Give every column enough room for its longest unbreakable token,
          // then share the remaining width in proportion to content length.
          const widthsForFont = (fs) => {
            const minWidths = colMaxToken.map(tok => tok * fs * 0.56 / POINTS_PER_INCH + 0.22);
            const minSum = minWidths.reduce((a, b) => a + b, 0);
            if (minSum >= tableW) return null;
            const extra = tableW - minSum;
            return minWidths.map((m, i) => m + extra * colWeights[i] / weightSum);
          };

          // --- Fit font to the available area ---
          // Grow the font until cells would need more than three lines or the
          // table would overflow the slide body, then let the rows absorb
          // whatever vertical space is left.
          let tableFontSize = 10;
          let normalizedWidths = null;
          for (let fs = 22; fs >= 9; fs--) {
            const widths = widthsForFont(fs);
            if (!widths) continue;
            const maxLines = Math.max(...colMaxChars.map((chars, i) => {
              const usableW = Math.max(0.5, widths[i] - 0.2);
              const charsPerLine = Math.max(6, Math.floor(usableW * POINTS_PER_INCH / (fs * 0.55)));
              return Math.ceil(chars / charsPerLine);
            }));
            const headerH = Math.max(0.34, (fs + 1) * 1.7 / POINTS_PER_INCH);
            const neededH = headerH + tbl.rows.length * (maxLines * fs * 1.3 / POINTS_PER_INCH + 0.14);
            if (maxLines <= 3 && neededH <= maxTableH) {
              tableFontSize = fs;
              normalizedWidths = widths;
              break;
            }
          }
          if (!normalizedWidths) {
            tableFontSize = 10;
            normalizedWidths = widthsForFont(10) ||
              colWeights.map(w => (w / weightSum) * tableW);
          }
          const headerFontSize = tableFontSize + 1;
          const hair = theme ? theme.chrome.hairline : 0.5;
          const borderColor = theme ? theme.colors.ink : (c.accentLight || 'E2E8F0');
          const headerFill = theme ? theme.colors.paper : c.accent;
          const headerInk = theme ? theme.colors.ink : 'FFFFFF';
          const headerFace = theme
            ? rtheme.faceFor(theme, 'cardHeadline', headerFontSize)
            : f.body.face;
          const bodyFace = theme ? theme.fonts.body.face : f.body.face;

          // --- Row heights: fill the body, keep cells readable ---
          const headerH = Math.max(0.34, headerFontSize * 1.7 / POINTS_PER_INCH);
          const availRowH = (maxTableH - headerH) / tbl.rows.length;
          const rowH = Math.max(0.42, Math.min(1.15, availRowH));

          // Build rows array for PptxGenJS table
          const tableRows = [];

          // Header row — centered, bold, white on accent
          const headerRow = tbl.headers.map(h => ({
            text: h,
            options: {
              fontSize: headerFontSize, fontFace: headerFace, color: headerInk, bold: true,
              fill: { color: headerFill }, align: 'center', valign: 'middle',
              borderType: 'solid', borderColor: borderColor, borderPt: hair
            }
          }));
          tableRows.push(headerRow);

          // Data rows — all left-aligned, alternating shading
          tbl.rows.forEach((row, ri) => {
            const bgColor = theme ? theme.colors.paper : (ri % 2 === 0 ? 'FFFFFF' : (c.accentLight || 'F1F5F9'));
            const dataRow = row.map((cell, ci) => ({
              text: String(cell),
              options: {
                fontSize: tableFontSize, fontFace: bodyFace, color: c.text,
                fill: { color: bgColor }, align: 'left',
                valign: 'middle', borderType: 'solid', borderColor: borderColor,
                borderPt: hair,
                bold: ci === 0 && nCols > 1
              }
            }));
            tableRows.push(dataRow);
          });

          sl.addTable(tableRows, {
            x: tableX, y: tableY, w: tableW,
            colW: normalizedWidths,
            rowH: [headerH, ...Array(tbl.rows.length).fill(rowH)],
            border: { type: 'solid', pt: hair, color: borderColor },
            autoPage: false
          });

          if (s.notes) sl.addNotes(s.notes);
        }

        // ================================================================
        // EQUATION / PROBLEM SOLVING (structured panel)
        // ================================================================
        else if (s.equation) {
          const eq = s.equation;

          // --- Estimate total height to decide if we need to split ---
          function estimateEquationHeight(eqSteps) {
            let h = 0;
            if (eq.expression) h += 0.7;
            if (eq.label) h += 0.36;
            if (eq.variables && eq.variables.length > 0) {
              const nVars = eq.variables.length;
              const maxRows = Math.ceil(nVars / (nVars >= 4 ? 2 : 1));
              h += 0.08 + 0.28 + maxRows * 0.26 + 0.12;
            }
            if (eqSteps && eqSteps.length > 0) {
              h += 0.06 + 0.32; // "Solution:" header
              const CHAR_WIDTH_EQ = 0.58;
              eqSteps.forEach(st => {
                h += 0.26;            // step title
                if (st.detail) {
                  const isComp = /[\d×÷+−=₱$%]/.test(st.detail);
                  const dfs = isComp ? 12 : sm;
                  const detailTW = textW - 0.6;
                  const dcpl = Math.floor(detailTW * POINTS_PER_INCH / (dfs * CHAR_WIDTH_EQ));
                  const rawLines = Math.max(1, Math.ceil(st.detail.length / dcpl));
                  const dlines = Math.ceil(rawLines * 1.35);
                  const dlh = dfs * 1.2 / POINTS_PER_INCH;
                  h += Math.max(0.32, dlines * dlh + 0.06) + 0.03;
                }
                h += 0.04;            // spacer
              });
            }
            if (eq.answer) {
              const aw = textW - 1.4;
              const acpl = Math.floor(aw * POINTS_PER_INCH / (sf * 0.58));
              const alines = Math.ceil(eq.answer.length / acpl);
              h += 0.08 + Math.max(0.5, alines * sf * 1.3 / POINTS_PER_INCH + 0.12) + 0.04;
            }
            return h;
          }

          const eqTotalH = estimateEquationHeight(eq.steps);
          const needsSplit = eqTotalH > bodyH && eq.steps && eq.steps.length >= 2;

          // Split steps in half if content overflows
          const stepsFirstSlide = needsSplit
            ? eq.steps.slice(0, Math.ceil(eq.steps.length / 2))
            : (eq.steps || []);
          const stepsSecondSlide = needsSplit
            ? eq.steps.slice(Math.ceil(eq.steps.length / 2))
            : [];

          // --- Render one equation slide ---
          function renderEquationSlide(slideSteps, isContinuation) {
            const sl = pres.addSlide({ masterName: 'CONTENT' });
            renderContentChrome(sl);

            const eqBodyY = bodyY;
            let currentY = eqBodyY;

            // Equation expression (only on first slide)
            if (eq.expression && !isContinuation) {
              sl.addShape(pres.ShapeType.rect, {
                x: textX, y: currentY, w: textW, h: 0.55,
                fill: { color: theme ? theme.colors.paper : c.accentLight },
                line: theme ? { color: theme.colors.ink, width: theme.chrome.hairline } : undefined,
                rectRadius: 0.05
              });
              sl.addText(eq.expression, {
                x: textX + 0.2, y: currentY, w: textW - 0.4, h: 0.55,
                fontSize: 20, fontFace: 'Consolas', color: theme ? theme.colors.ink : c.accent, bold: true,
                align: 'center', valign: 'middle'
              });
              currentY += 0.7;
            }

            // Label / formula name (only on first slide)
            if (eq.label && !isContinuation) {
              sl.addText(eq.label, {
                x: textX + 0.3, y: currentY, w: textW - 0.6, h: 0.32,
                fontSize: 12, fontFace: f.body.face, color: c.textLight,
                align: 'center', valign: 'middle', italic: true
              });
              currentY += 0.36;
            }

            // Variables / legend (only on first slide)
            if (eq.variables && eq.variables.length > 0 && !isContinuation) {
              currentY += 0.08;
              sl.addText('Where:', {
                x: textX + 0.1, y: currentY, w: 1.0, h: 0.28,
                fontSize: sm, fontFace: f.body.face, color: c.text, bold: true, valign: 'middle'
              });

              const nVars = eq.variables.length;
              const useTwoCol = nVars >= 4;
              const varGap = 0.15;
              const varColW = useTwoCol ? (textW - 1.1 - varGap) / 2 : (textW - 1.1);
              const varRowH = 0.26;
              const maxRowsPerCol = Math.ceil(nVars / (useTwoCol ? 2 : 1));

              eq.variables.forEach((v, i) => {
                const col = useTwoCol ? (i < maxRowsPerCol ? 0 : 1) : 0;
                const row = useTwoCol ? (i < maxRowsPerCol ? i : i - maxRowsPerCol) : i;
                const vx = textX + 1.1 + col * (varColW + varGap);
                const vy = currentY + row * varRowH;
                const varText = `${v.symbol} = ${v.name}`;
                sl.addText(varText, {
                  x: vx, y: vy, w: varColW, h: varRowH,
                  fontSize: 10, fontFace: 'Consolas', color: c.text,
                  valign: 'middle', align: 'left'
                });
              });

              currentY += maxRowsPerCol * varRowH + 0.12;
            }

            // Step-by-step solution
            if (slideSteps && slideSteps.length > 0) {
              currentY += 0.06;
              const solutionLabel = isContinuation ? 'Solution (continued):' : 'Solution:';
              sl.addText(solutionLabel, {
                x: textX + 0.1, y: currentY, w: 3.0, h: 0.3,
                fontSize: sf, fontFace: f.body.face, color: c.accent, bold: true, valign: 'middle'
              });
              currentY += 0.32;

              slideSteps.forEach((st, i) => {
                const stepNum = isContinuation
                  ? (stepsFirstSlide.length + i + 1)
                  : (i + 1);
                const stepText = `Step ${stepNum}: ${st.step}`;
                sl.addText(stepText, {
                  x: textX + 0.2, y: currentY, w: textW - 0.4, h: 0.26,
                  fontSize: sm, fontFace: f.body.face, color: c.accent, bold: true,
                  valign: 'middle', align: 'left'
                });
                currentY += 0.26;

                if (st.detail) {
                  const isComputation = /[\d×÷+−=₱$%]/.test(st.detail);
                  const detailFontSize = isComputation ? 12 : sm;
                  const detailTextW = textW - 0.6;
                  // Conservative estimate: Calibri at 14pt ≈ 95 chars/line on 11.5" width
                  // Use charWidthRatio 0.58 (more conservative than 0.5 for body text)
                  const CHAR_WIDTH_EQ = 0.58;
                  const detailCharsPerLine = Math.floor(detailTextW * POINTS_PER_INCH / (detailFontSize * CHAR_WIDTH_EQ));
                  const rawLines = Math.max(1, Math.ceil(st.detail.length / detailCharsPerLine));
                  // Safety factor: PPTX renderers often wrap tighter than our formula predicts
                  const detailLines = Math.ceil(rawLines * 1.35);
                  const detailLineH = detailFontSize * 1.2 / POINTS_PER_INCH;
                  const detailH = Math.max(0.32, detailLines * detailLineH + 0.06);
                  sl.addText(st.detail, {
                    x: textX + 0.4, y: currentY, w: detailTextW, h: detailH,
                    fontSize: detailFontSize,
                    fontFace: isComputation ? 'Consolas' : f.body.face,
                    color: isComputation ? c.text : c.textLight,
                    valign: 'top', align: 'left', wrap: true,
                    italic: !isComputation
                  });
                  currentY += detailH + 0.03;
                }

                currentY += 0.04; // spacer between steps
              });
            }

            // Final answer — only on the last slide (or single slide)
            if (eq.answer && (!needsSplit || isContinuation)) {
              currentY += 0.08;
              // Dynamic height for answer text box
              const answerW = textW - 1.4;
              const answerFontSize = sf;
              const answerCPL = Math.floor(answerW * POINTS_PER_INCH / (answerFontSize * 0.58));
              const answerLines = Math.ceil(eq.answer.length / answerCPL);
              const answerH = Math.max(0.5, answerLines * answerFontSize * 1.3 / POINTS_PER_INCH + 0.12);
              sl.addShape(pres.ShapeType.rect, {
                x: textX + 0.5, y: currentY, w: textW - 1.0, h: answerH,
                fill: { color: theme ? theme.colors.ink : c.accent }, rectRadius: 0.06
              });
              sl.addText(eq.answer, {
                x: textX + 0.7, y: currentY, w: answerW, h: answerH,
                fontSize: answerFontSize, fontFace: f.body.face, color: theme ? theme.colors.paper : 'FFFFFF', bold: true,
                align: 'center', valign: 'middle', wrap: true
              });
              currentY += answerH + 0.04;
            }

            return sl;
          }

          // Render first slide
          const sl1 = renderEquationSlide(stepsFirstSlide, false);
          if (s.notes) sl1.addNotes(s.notes);

          // Render continuation slide if split
          if (needsSplit) {
            const sl2 = renderEquationSlide(stepsSecondSlide, true);
            if (s.notes) sl2.addNotes(s.notes + ' (continued)');
            console.log(`  Equation overflow: split ${eq.steps.length} steps across 2 slides (${stepsFirstSlide.length} + ${stepsSecondSlide.length})`);
          }
        }

        // ================================================================
        // STANDARD SINGLE-COLUMN (definition, explanation, examples,
        //   steps, keyTerms, quote, classification, checklist, bullets,
        //   stats, formula — any combination)
        // ================================================================
        else {
          const groups = [
            s.definition || s.explanation ? 'text' : null,
            s.examples && s.examples.length ? 'examples' : null,
            s.bullets && s.bullets.length ? 'bullets' : null,
            s.stats && s.stats.length ? 'stats' : null,
            s.formula ? 'formula' : null,
            s.quote ? 'quote' : null,
            s.checklist && s.checklist.length ? 'checklist' : null,
            s.steps && s.steps.length ? 'steps' : null,
            s.keyTerms && s.keyTerms.length ? 'keyTerms' : null,
            s.classification && s.classification.length ? 'classification' : null
          ].filter(Boolean);

          if (theme && groups.length === 1 && ['steps', 'keyTerms', 'classification'].includes(groups[0])) {
            const items = s.steps
              ? s.steps.map((t, i) => ({ numeral: String(i + 1).padStart(2, '0'), headline: '', body: t }))
              : s.keyTerms
                ? s.keyTerms.map((k, i) => ({ numeral: String(i + 1).padStart(2, '0'), headline: k.term, body: k.definition }))
                : s.classification.map((c, i) => ({ numeral: String(i + 1).padStart(2, '0'), headline: c.category, body: c.description }));

            const group = groups[0];
            const maxCards = group === 'steps' ? 6 : 12;
            if (items.length > maxCards) {
              console.warn(`  Themed card layout skipped for "${s.headline}": ${items.length} cards exceed the ${maxCards}-card limit; using standard layout.`);
            } else {
              const sl = pres.addSlide({ masterName: 'CONTENT' });
              renderContentChrome(sl);
              const n = items.length;
              const gap = 0.22;
              if (n <= 4) {
                const cardW = (textW - gap * (n - 1)) / n;
                items.forEach((it, i) => {
                  rtheme.drawCard(sl, pres, theme, {
                    x: textX + i * (cardW + gap), y: bodyY, w: cardW, h: bodyH,
                    index: i, numeral: it.numeral, headline: it.headline, body: it.body
                  });
                });
              } else if (group === 'steps') {
                const cardH = Math.max(0.55, (bodyH - gap * (n - 1)) / n);
                items.forEach((it, i) => {
                  const y = bodyY + i * (cardH + gap);
                  rtheme.drawCard(sl, pres, theme, {
                    x: textX, y, w: textW, h: cardH, index: i,
                    numeral: it.numeral, headline: it.headline, body: it.body, compact: true
                  });
                });
              } else {
                const cols = 2;
                const rows = Math.ceil(n / cols);
                const cardW = (textW - gap) / cols;
                const cardH = (bodyH - gap * (rows - 1)) / rows;
                items.forEach((it, i) => {
                  const col = i % cols;
                  const row = Math.floor(i / cols);
                  rtheme.drawCard(sl, pres, theme, {
                    x: textX + col * (cardW + gap), y: bodyY + row * (cardH + gap),
                    w: cardW, h: cardH, index: i,
                    headline: it.headline, body: it.body
                  });
                });
              }
              if (s.notes) sl.addNotes(s.notes);
              break;
            }
          }

          if (theme && groups.length > 1 && groups.some(g => ['steps', 'keyTerms', 'classification'].includes(g))) {
            console.warn(`  Themed card layout skipped for "${s.headline}": slide has ${groups.join(' + ')}; using standard layout.`);
          }
          // Build bodyParts
          const bodyParts = [];

          // --- definition ---
          if (s.definition) {
            bodyParts.push(
              { text: 'Definition: ', options: { ...labelOpts, breakLine: false } },
              { text: s.definition, options: { ...defOpts, breakLine: true, paraSpaceAfter: 6 } }
            );
          }

          // --- explanation ---
          if (s.explanation) {
            bodyParts.push(
              { text: 'Explanation: ', options: { ...labelOpts, breakLine: false } },
              { text: s.explanation, options: { ...defOpts, breakLine: true, paraSpaceAfter: 6 } }
            );
          }

          // --- examples ---
          if (s.examples && s.examples.length > 0) {
            bodyParts.push(
              { text: 'Example: ', options: { ...labelOpts, breakLine: true, paraSpaceAfter: 2 } }
            );
            s.examples.forEach((ex, i) => {
              const hasAfter = (s.steps && s.steps.length > 0) || (s.keyTerms && s.keyTerms.length > 0) || (s.quote) || (s.classification && s.classification.length > 0) || (s.checklist && s.checklist.length > 0) || (s.bullets && s.bullets.length > 0);
              const isLast = i === s.examples.length - 1 && !hasAfter;
              bodyParts.push(
                { text: ex, options: bulletOpts(sm, { breakLine: !isLast, paraSpaceAfter: isLast ? 10 : 2 }) }
              );
            });
          }

          // --- steps ---
          if (s.steps && s.steps.length > 0) {
            bodyParts.push(
              { text: 'Process: ', options: { ...labelOpts, breakLine: true, paraSpaceAfter: 4 } }
            );
            s.steps.forEach((step, i) => {
              const hasAfter = (s.keyTerms && s.keyTerms.length > 0) || (s.quote) || (s.classification && s.classification.length > 0) || (s.checklist && s.checklist.length > 0) || (s.bullets && s.bullets.length > 0);
              const isLast = i === s.steps.length - 1 && !hasAfter;
              bodyParts.push(
                { text: `${i + 1}. ${step}`, options: bulletOpts(sf, { bullet: false, breakLine: !isLast, paraSpaceAfter: isLast ? 10 : 4 }) }
              );
            });
          }

          // --- keyTerms ---
          if (s.keyTerms && s.keyTerms.length > 0) {
            bodyParts.push(
              { text: 'Key Terms: ', options: { ...labelOpts, breakLine: true, paraSpaceAfter: 4 } }
            );
            s.keyTerms.forEach((kt, i) => {
              const hasAfter = (s.quote) || (s.classification && s.classification.length > 0) || (s.checklist && s.checklist.length > 0) || (s.bullets && s.bullets.length > 0);
              const isLast = i === s.keyTerms.length - 1 && !hasAfter;
              bodyParts.push(
                { text: kt.term, options: { ...labelOpts, breakLine: false, paraSpaceAfter: 0 } },
                { text: ` — ${kt.definition}`, options: { ...defOpts, breakLine: !isLast, paraSpaceAfter: isLast ? 10 : 4 } }
              );
            });
          }

          // --- quote ---
          if (s.quote) {
            const hasAfter = (s.classification && s.classification.length > 0) || (s.checklist && s.checklist.length > 0) || (s.bullets && s.bullets.length > 0);
            bodyParts.push(
              { text: `"${s.quote.text}"`, options: { ...defOpts, italic: true, breakLine: true, paraSpaceAfter: 2 } }
            );
            if (s.quote.attribution) {
              bodyParts.push(
                { text: `— ${s.quote.attribution}`, options: { fontSize: sm, fontFace: f.body.face, color: c.textLight, italic: true, align: 'right', breakLine: !hasAfter, paraSpaceAfter: hasAfter ? 10 : 0 } }
              );
            }
          }

          // --- classification ---
          if (s.classification && s.classification.length > 0) {
            s.classification.forEach((cat, i) => {
              const hasAfter = (s.checklist && s.checklist.length > 0) || (s.bullets && s.bullets.length > 0);
              const isLast = i === s.classification.length - 1 && !hasAfter;
              bodyParts.push(
                { text: `${i + 1}. ${cat.category}`, options: { ...labelOpts, breakLine: true, paraSpaceAfter: 1 } },
                { text: cat.description, options: { ...defOpts, breakLine: !isLast, paraSpaceAfter: isLast ? 10 : 6 } }
              );
            });
          }

          // --- checklist ---
          if (s.checklist && s.checklist.length > 0) {
            const checkOpts = (sz, extra) => ({
              fontSize: sz, fontFace: f.body.face, color: c.text, align: 'justify',
              lineSpacingMultiple: 1.15, bullet: { code: '2713', color: c.accent },
              ...extra
            });
            s.checklist.forEach((item, i) => {
              const isLast = i === s.checklist.length - 1 && (!s.bullets || s.bullets.length === 0);
              bodyParts.push(
                { text: item, options: checkOpts(sf, { breakLine: !isLast, paraSpaceAfter: isLast ? 10 : 4 }) }
              );
            });
          }

          // --- bullet points (rendered as child bullets) ---
          if (s.bullets && s.bullets.length > 0) {
            s.bullets.forEach((b, i) => {
              const isLast = i === s.bullets.length - 1;
              bodyParts.push(
                { text: b, options: { ...bulletOpts(sf, { breakLine: !isLast, paraSpaceAfter: isLast ? 0 : 8 }) } }
              );
            });
          }

          // --- Render slide(s), splitting if overflow ---
          // Pre-compute extra heights so the overflow check uses the real available space
          const statsTabletH = 1.9;
          const statsH = (s.stats && s.stats.length > 0) ? (theme ? statsTabletH + 0.15 : 0.85) : 0;
          const formulaExtraH = s.formula ? 0.7 : 0;
          const availableBodyH = bodyH - statsH - formulaExtraH;

          // Helper: render the chrome + optional stats strip + optional formula + body
          const renderStandardSlide = (sl, parts) => {
            renderContentChrome(sl);

            // Stats callout strip
            if (s.stats && s.stats.length > 0) {
              if (!theme) {
                const n = s.stats.length;
                const gap = 0.2;
                const statW = (textW - (n - 1) * gap) / n;
                s.stats.forEach((stat, i) => {
                  const sx = textX + i * (statW + gap);
                  const sy = bodyY;
                  // Card background
                  sl.addShape(pres.ShapeType.rect, { x: sx, y: sy, w: statW, h: 0.75, fill: { color: c.accentLight }, rectRadius: 0.06 });
                  // Value
                  sl.addText(stat.value, { x: sx + 0.1, y: sy + 0.05, w: statW - 0.2, h: 0.42, fontSize: 22, fontFace: f.headline.face, color: c.accent, bold: true, align: 'center', valign: 'bottom' });
                  // Label
                  sl.addText(stat.label, { x: sx + 0.08, y: sy + 0.45, w: statW - 0.16, h: 0.25, fontSize: 9, fontFace: f.body.face, color: c.text, align: 'center', valign: 'top' });
                });
              } else {
                const n = s.stats.length;
                const gap = 0.22;
                const w = (textW - gap * (n - 1)) / n;
                const fills = ['orange', 'mustard', 'teal', 'sienna'];
                s.stats.forEach((stat, i) => {
                  const x = textX + i * (w + gap);
                  const key = fills[i % fills.length];
                  const fill = rtheme.paletteColor(theme, key, i);
                  const ink = rtheme.paletteInk(theme, key, i);
                  rtheme.drawTablet(sl, pres, theme, { x, y: bodyY, w, h: statsTabletH, fill });
                  sl.addText(stat.value, {
                    x: x + 0.2, y: bodyY + 0.18, w: w - 0.4, h: 1.05,
                    fontFace: theme.fonts.display.face, fontSize: theme.type.bigNumeral.size,
                    bold: true, color: ink, align: 'left', valign: 'middle', margin: 0
                  });
                  sl.addText(rtheme.upper(stat.label, true), {
                    x: x + 0.2, y: bodyY + statsTabletH - 0.6, w: w - 0.4, h: 0.4,
                    fontFace: theme.fonts.condensed.face, fontSize: 11, bold: true,
                    color: ink, charSpacing: 1.4, valign: 'top', margin: 0
                  });
                });
              }
            }

            // Formula (centered, after stats if present)
            if (s.formula) {
              const formulaY = bodyY + statsH;
              sl.addText(s.formula.expression, {
                x: textX, y: formulaY, w: textW, h: 0.42,
                fontSize: 18, fontFace: 'Consolas', color: c.accent, bold: true, align: 'center', valign: 'middle'
              });
              if (s.formula.label) {
                sl.addText(s.formula.label, {
                  x: textX + 0.5, y: formulaY + 0.38, w: textW - 1.0, h: 0.32,
                  fontSize: 11, fontFace: f.body.face, color: c.textLight, align: 'center', valign: 'top', italic: true
                });
              }
            }

            // Body text (shifted below stats/formula)
            const finalBodyY = bodyY + statsH + formulaExtraH;
            const finalBodyH = bodyH - statsH - formulaExtraH;
            sl.addText(parts, { x: textX, y: finalBodyY, w: textW, h: finalBodyH, valign: 'top' });
          };

          if (contentFits(bodyParts, availableBodyH)) {
            const scale = fitScale(bodyParts, availableBodyH);
            const fitted = scaleBodyParts(bodyParts, scale);
            const sl = pres.addSlide({ masterName: 'CONTENT' });
            renderStandardSlide(sl, fitted);
            if (s.notes) sl.addNotes(s.notes);
          } else {
            const { first, second } = splitBodyParts(bodyParts);
            const sl1 = pres.addSlide({ masterName: 'CONTENT' });
            renderStandardSlide(sl1, first);
            if (s.notes) sl1.addNotes(s.notes);
            const sl2 = pres.addSlide({ masterName: 'CONTENT' });
            renderStandardSlide(sl2, second);
          }
        }
        break;
      }

      // ===================================================================
      // TAKEAWAYS SLIDE
      // ===================================================================
      case 'takeaways': {
        if (theme) {
          const sl = pres.addSlide({ masterName: 'CONTENT' });
          rtheme.drawChrome(sl, pres, theme, {
            slideW, slideH, slideNum, total: totalSlides, eyebrow: 'Takeaways', meta: '', deckTitle
          });
          sl.addText(rtheme.upper(s.headline || 'Key Takeaways', theme.type.headline.upper), {
            x: theme.chrome.margins.x, y: 0.8, w: slideW - 2 * theme.chrome.margins.x, h: 1.0,
            fontFace: theme.fonts.display.face, fontSize: theme.type.headline.size,
            bold: true, color: theme.colors.ink, valign: 'bottom', margin: 0
          });
          const startY = 2.1;
          const rowH = Math.min(1.0, (slideH - startY - 0.7) / s.bullets.length);
          s.bullets.forEach((b, i) => {
            const y = startY + i * rowH;
            sl.addText(String(i + 1).padStart(2, '0'), {
              x: theme.chrome.margins.x, y, w: 0.9, h: Math.min(0.6, rowH),
              fontFace: theme.fonts.display.face, fontSize: 34, bold: true,
              color: rtheme.paletteColor(theme, 'sienna'), valign: 'top', margin: 0
            });
            sl.addText(b, {
              x: theme.chrome.margins.x + 1.0, y: y + 0.05, w: slideW - 2 * theme.chrome.margins.x - 1.2, h: rowH - 0.1,
              fontFace: theme.fonts.body.face, fontSize: theme.type.body.size,
              color: theme.colors.ink, valign: 'top', margin: 0, lineSpacingMultiple: 1.3
            });
          });
          break;
        }
        const sl = pres.addSlide({ masterName: 'CONTENT' });

        // Headline
        sl.addText(s.headline || 'Key Takeaways', {
          x: 0.6, y: 0.5, w: slideW - 1.2, h: 0.65,
          fontSize: f.headline.size, fontFace: f.headline.face,
          color: c.text, bold: true, valign: 'middle'
        });

        // Accent underline
        sl.addShape(pres.ShapeType.rect, {
          x: 0.6, y: 1.2, w: 1.2, h: 0.04,
          fill: { color: c.accent }
        });

        // Numbered takeaways with accent number badges
        const items = s.bullets.map((b, i) => ({
          text: `${i + 1}.  ${b}`,
          options: {
            fontSize: f.body.size,
            fontFace: f.body.face,
            color: c.text,
            breakLine: i < s.bullets.length - 1,
            bullet: false,
            align: 'justify',
            lineSpacingMultiple: 1.25,
            paraSpaceAfter: 10
          }
        }));

        sl.addText(scaleBodyParts(items, fitScale(items, 4.9)), {
          x: 0.6, y: 1.6, w: slideW - 1.2, h: 5.0,
          valign: 'top'
        });

        break;
      }

      // ===================================================================
      // AGENDA SLIDE
      // ===================================================================
      case 'agenda': {
        const sl = pres.addSlide({ masterName: 'CONTENT' });
        if (!theme) {
          const items = s.items.map((it, i) => ({
            text: `${i + 1}.  ${it.label}${it.sublabel ? ' — ' + it.sublabel : ''}`,
            options: { fontSize: f.body.size, fontFace: f.body.face, color: c.text, breakLine: i < s.items.length - 1, paraSpaceAfter: 10, lineSpacingMultiple: 1.25 }
          }));
          sl.addText(s.heading, { x: 0.6, y: 0.5, w: slideW - 1.2, h: 0.65, fontSize: f.headline.size, fontFace: f.headline.face, color: c.text, bold: true });
          sl.addText(items, { x: 0.6, y: 1.6, w: slideW - 1.2, h: 5.0, valign: 'top' });
        } else {
          rtheme.drawChrome(sl, pres, theme, {
            slideW, slideH, slideNum, total: totalSlides, eyebrow: 'Agenda', meta: '', deckTitle
          });
          sl.addText(rtheme.upper(s.heading, theme.type.headline.upper), {
            x: theme.chrome.margins.x, y: 0.8, w: slideW - 2 * theme.chrome.margins.x, h: 0.95,
            fontFace: theme.fonts.display.face, fontSize: theme.type.headline.size,
            bold: true, color: theme.colors.ink, valign: 'bottom', margin: 0
          });
          const n = s.items.length;
          const gap = 0.22;
          const cardW = (slideW - 2 * theme.chrome.margins.x - gap * (n - 1)) / n;
          const cardY = 2.15;
          const cardH = slideH - cardY - theme.chrome.margins.bottom - 0.4;
          s.items.forEach((it, i) => {
            rtheme.drawCard(sl, pres, theme, {
              x: theme.chrome.margins.x + i * (cardW + gap),
              y: cardY, w: cardW, h: cardH, index: i,
              numeral: String(i + 1).padStart(2, '0'),
              headline: it.label, body: it.sublabel || ''
            });
          });
        }
        if (s.notes) sl.addNotes(s.notes);
        break;
      }

      // ===================================================================
      // CTA SLIDE
      // ===================================================================
      case 'cta': {
        const sl = pres.addSlide({ masterName: 'CONTENT' });
        const leftW = theme ? (slideW - 2 * theme.chrome.margins.x) * 0.45 : slideW / 2;
        if (!theme) {
          sl.addText(s.heading, { x: 0.6, y: 0.6, w: slideW - 1.2, h: 0.9, fontSize: f.headline.size, fontFace: f.headline.face, color: c.text, bold: true });
          if (s.body) sl.addText(s.body, { x: 0.6, y: 1.5, w: slideW - 1.2, h: 1.0, fontSize: f.body.size, fontFace: f.body.face, color: c.textLight });
          const items = s.steps.map((st, i) => ({ text: `${i + 1}.  ${st.title}${st.detail ? ' — ' + st.detail : ''}`, options: { fontSize: f.body.size, fontFace: f.body.face, color: c.text, breakLine: i < s.steps.length - 1, paraSpaceAfter: 8 } }));
          sl.addText(items, { x: 0.6, y: 2.8, w: slideW - 1.2, h: 4.0, valign: 'top' });
        } else {
          const m = theme.chrome.margins;
          const ctaType = { size: 34, upper: true, ...(theme.type.cta || {}) };
          const paneTop = m.top;
          const paneBot = slideH - m.bottom - 0.45;
          const paneH = paneBot - paneTop;
          const leftFill = rtheme.paletteColor(theme, 'teal', 0);
          const rightFill = rtheme.paletteColor(theme, 'orange', 1);
          const leftInk = rtheme.paletteInk(theme, 'teal', 0);
          const rightInk = rtheme.paletteInk(theme, 'orange', 1);
          rtheme.drawTablet(sl, pres, theme, { x: m.x, y: paneTop, w: leftW, h: paneH, fill: leftFill, radius: theme.chrome.radius });
          rtheme.drawTablet(sl, pres, theme, { x: m.x + leftW + 0.22, y: paneTop, w: slideW - 2 * m.x - leftW - 0.22, h: paneH, fill: rightFill, radius: theme.chrome.radius });
          sl.addText(rtheme.upper(s.heading, ctaType.upper), {
            x: m.x + 0.4, y: paneTop + 0.5, w: leftW - 0.8, h: 2.0,
            fontFace: theme.fonts.display.face, fontSize: ctaType.size, bold: true,
            color: leftInk, valign: 'top', margin: 0, fit: 'shrink'
          });
          if (s.body) {
            sl.addText(s.body, {
              x: m.x + 0.4, y: paneTop + 2.7, w: leftW - 0.8, h: paneH - 3.1,
              fontFace: theme.fonts.body.face, fontSize: 14, color: leftInk,
              valign: 'top', margin: 0, lineSpacingMultiple: 1.35
            });
          }
          const rightX = m.x + leftW + 0.62;
          const rightW = slideW - 2 * m.x - leftW - 0.82;
          const rowH = Math.min(1.35, (paneH - 0.8) / s.steps.length);
          s.steps.forEach((st, i) => {
            const y = paneTop + 0.4 + i * rowH;
            sl.addText(String(i + 1).padStart(2, '0'), {
              x: rightX, y, w: 0.75, h: 0.55,
              fontFace: theme.fonts.display.face, fontSize: 30, bold: true,
              color: rightInk, margin: 0, valign: 'top'
            });
            sl.addText(rtheme.upper(st.title, theme.type.cardHeadline.upper), {
              x: rightX + 0.8, y, w: rightW - 0.8, h: 0.5,
              fontFace: rtheme.faceFor(theme, 'cardHeadline', theme.type.cardHeadline.size),
              fontSize: theme.type.cardHeadline.size, bold: true, color: rightInk,
              margin: 0, valign: 'top'
            });
            if (st.detail) {
              sl.addText(st.detail, {
                x: rightX + 0.8, y: y + 0.45, w: rightW - 0.8, h: rowH - 0.5,
                fontFace: theme.fonts.body.face, fontSize: theme.type.cardBody.size,
                color: rightInk, margin: 0, valign: 'top', lineSpacingMultiple: 1.25
              });
            }
          });
        }
        if (s.notes) sl.addNotes(s.notes);
        break;
      }

      default:
        console.warn(`Unknown slide type: ${s.type}, skipping.`);
    }
  }

  // --- Page counters (post-pass over every emitted slide) ---
  if (theme && rtheme && theme.chrome.pageNumbers) {
    const emitted = pres.slides;
    const firstIsTitle = slides[0] && slides[0].type === 'title';
    emitted.forEach((sl, i) => {
      if (firstIsTitle && i === 0) return; // cover keeps no counter
      rtheme.drawCounter(sl, theme, {
        slideNum: i + 1,
        total: emitted.length,
        slideW,
        slideH
      });
    });
  }

  // --- Write output ---
  try {
    await pres.writeFile({ fileName: outFile });
    console.log(`PPTX written: ${outFile} (${slides.length} slides)`);
  } catch (e) {
    console.error(`Failed to write ${outFile}: ${e.message}`);
    process.exit(1);
  }
}

buildSlides().catch(e => {
  console.error('Generation failed:', e.message);
  process.exit(1);
});





