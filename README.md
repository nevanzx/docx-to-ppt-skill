# DOCX to PowerPoint Converter

A Claude Code skill that converts any DOCX document into a professionally styled PowerPoint (.pptx) presentation. The AI extracts the document's logical structure (topics → subtopics), expands each subtopic into slide-ready content with definitions, examples, and rich layouts, then generates the PPTX using [PptxGenJS](https://github.com/gitbrent/PptxGenJS/).

## Quick Start

```bash
# Install dependencies
npm install

# Use via Claude Code:
/docx-to-ppt path/to/your/document.docx
```

The skill will:
1. **Extract** raw text from the DOCX using mammoth (falls back to python-docx)
2. **Analyze** the document structure — detects topics and subtopics even without Word heading styles
3. **Expand** each subtopic into slide-ready content (definitions, examples, comparisons, timelines, formulas, etc.)
4. **Generate** a .pptx file in the same folder as the source document
5. **Report** the output path, slide count, and any warnings

## Features

- **Rich layout library** — definition + examples, comparison tables, pros/cons, timelines, key terms, case studies, formulas, equations with step-by-step solutions, checklists, data tables, quotes, stats callouts, agenda, closing CTA, and native charts
- **AI-powered structure detection** — doesn't rely on Word heading styles; infers hierarchy from content
- **Presenter notes** — every content slide includes detailed speaker notes with context, discussion questions, and common misconceptions
- **Pexels image integration** — optionally pull relevant background images from Pexels for each slide
- **Automatic overflow splitting** — when content exceeds one slide, the engine semantically splits at section/paragraph boundaries
- **Named themes** — `--theme <slug>` applies colors, fonts, chrome, and card styling; `--list-themes` shows what's available
- **Configurable themes** — Light, Dark, Corporate, and Minimal presets; full color and font customization via the visual configurator

## Configuration

Configuration is **optional** — the skill ships with sensible defaults (Light theme, Calibri, 16:9). To customize:

### Via the visual configurator

```bash
# Launch the configurator UI (opens in your browser)
node server.js path/to/config.json
```

The configurator lets you pick a theme preset, customize colors and fonts, enable images, and more.

### Via `config.json` directly

Create a `config.json` alongside your DOCX files:

```json
{
  "theme": "",
  "colors": {
    "background": "F8FAFC",
    "accent": "1E40AF",
    "accentLight": "DBEAFE",
    "text": "1E293B",
    "textLight": "64748B",
    "sectionBg": "1E40AF",
    "sectionText": "FFFFFF"
  },
  "fonts": {
    "title": { "face": "Calibri", "size": 40 },
    "headline": { "face": "Calibri", "size": 28 },
    "body": { "face": "Calibri", "size": 16 }
  },
  "layout": "16x9",
  "images": { "enabled": true, "pexelsKey": "YOUR_API_KEY" }
}
```

## Themes

Decks can use a named visual theme. A theme supplies colors, fonts, chrome, and
card styling; the content layouts stay the same.

```bash
node generate.js path/to/deck.slidespec.json --config config.json \
     --output path/to/deck.pptx --theme stencil-tablet
node generate.js --list-themes
```

- The AI picks a theme from the document's subject and audience; override it with `--theme <slug>`.
- A theme overrides `colors` and `fonts` in `config.json`; `layout` still applies. Images apply to unthemed decks only — themes render without photos.
- Built-in slug: `stencil-tablet`. Example imported themes committed under `themes/`: `blue-professional`, `signal`. Other drop-in themes also live in `themes/`.

## Fonts

`fonts/` bundles only the `stencil-tablet` set: Stardos Stencil, Bowlby One,
Barlow Condensed, and Inter. Install them once, per user, without admin rights:

```powershell
.\install-fonts.ps1
```

Fonts are not embedded in the `.pptx`; machines without them substitute. See
`fonts/README.md`.

Imported themes reference their own upstream fonts, which are not bundled. The
importer prints `FONTS REQUIRED:`; install those families separately for a
faithful render.

## Importing themes

Pull a theme from `zarazhangrui/beautiful-html-templates` into `themes/`:

```bash
node scripts/import-theme.js <slug>
```

## Agenda, CTA, and charts

Three layout additions round out a deck:

```json
{ "type": "agenda", "heading": "What we'll cover",
  "items": [
    { "label": "Findings", "sublabel": "Why retention fell" },
    { "label": "Model", "sublabel": "What we changed" },
    { "label": "Results", "sublabel": "What moved" }
  ] }

{ "type": "cta", "heading": "Next steps",
  "body": "Three things to unblock launch.",
  "steps": [
    { "title": "Audit onboarding", "detail": "Two weeks, three interviews" },
    { "title": "Fix the email", "detail": "Rewrite and A/B test" }
  ] }

{ "chart": { "kind": "line", "categories": ["Q1", "Q2", "Q3", "Q4"],
  "series": [ { "name": "Retention", "values": [82, 76, 71, 68] } ], "yLabel": "%" } }
```

- `agenda`: 3-6 items; at most one per deck.
- `cta`: 2-4 steps; at most one per deck.
- `chart`: a structured content field (`kind`: `line`, `bar`, or `column`); 2-8 categories, 1-3 series, values matching the category count.

## How It Works

### Architecture

```
DOCX file
    │
    ▼
┌──────────────┐
│  Step 1      │  mammoth (or python-docx fallback)
│  Extraction   │  → raw text dump
└──────┬───────┘
       │
       ▼
┌──────────────┐
│  Step 2      │  AI detects logical structure
│  Outline      │  → outline.json (topics + subtopics)
└──────┬───────┘
       │
       ▼
┌──────────────┐
│  Step 3      │  AI expands each subtopic
│  Slide Spec  │  → slidespec.json (full slide content)
└──────┬───────┘
       │
       ▼
┌──────────────┐
│  Step 4      │  PptxGenJS renders the PPTX
│  Generate    │  → presentation.pptx
└──────────────┘
```

### Files

| File | Purpose |
|------|---------|
| `skill.md` | Claude Code skill definition — the AI's instructions for the conversion pipeline |
| `generate.js` | PPTX generation engine — reads a slide spec JSON and renders via PptxGenJS |
| `themes.js` | Theme registry — built-in tokens plus drop-in `themes/*.theme.json` |
| `render/theme.js` | Theme-aware drawing helpers (chrome, tablets, numerals, cards) |
| `themes/` | Drop-in theme JSON files |
| `fonts/` + `install-fonts.ps1` | Bundled `stencil-tablet` fonts (Stardos Stencil, Bowlby One, Barlow Condensed, Inter) and the per-user installer |
| `scripts/import-theme.js` | Importer for `zarazhangrui/beautiful-html-templates` |
| `server.js` | Express server for the visual configurator UI |
| `configurator.html` | Visual configurator — theme presets, color pickers, font controls |
| `package.json` | Node.js dependencies (mammoth, pptxgenjs, express) |

## Dependencies

- **[mammoth](https://github.com/mwilliamson/mammoth.js)** — extracts text from .docx files
- **[PptxGenJS](https://github.com/gitbrent/PptxGenJS/)** — generates PowerPoint files programmatically
- **[express](https://expressjs.com/)** — serves the configurator UI and save endpoint

## Error Handling

| Scenario | Behavior |
|----------|----------|
| No DOCX provided | Prompts: "Which file should I convert?" |
| File not found | Error with path check suggestion |
| Not a .docx file | Error: "This doesn't appear to be a DOCX file." |
| Near-empty document (< 200 words) | Exits early — not enough content |
| No clear hierarchy detected | Falls back to paragraph clusters (~5 paragraphs per slide) |
| Very long document (>50 subtopics) | Warns about slide count; truncates only if the user requests a limit |
| mammoth extraction fails | Falls back to python-docx |
| generate.js fails | Shows the error; does not proceed |

## License

This project is provided as a Claude Code skill. Use and modify freely.
