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

- **17 slide layout types** — definition + examples, comparison tables, pros/cons, timelines, key terms, case studies, formulas, equations with step-by-step solutions, checklists, data tables, quotes, stats callouts, and more
- **AI-powered structure detection** — doesn't rely on Word heading styles; infers hierarchy from content
- **Presenter notes** — every content slide includes detailed speaker notes with context, discussion questions, and common misconceptions
- **Pexels image integration** — optionally pull relevant background images from Pexels for each slide
- **Automatic overflow splitting** — when content exceeds one slide, the engine semantically splits at section/paragraph boundaries
- **Configurable themes** — Light, Dark, Corporate, and Minimal presets; full color and font customization via the visual configurator

## Configuration

Configuration is **optional** — the skill ships with sensible defaults (Light theme, Calibri, 16:9). To customize:

### Via the visual configurator

```bash
# Launch the configurator UI (opens in your browser)
node server.js path/to/config.json
```

The configurator lets you pick a theme preset, customize colors and fonts, enable images, set max slides, and more.

### Via `config.json` directly

Create a `config.json` alongside your DOCX files:

```json
{
  "theme": "modern",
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
  "images": { "enabled": true, "pexelsKey": "YOUR_API_KEY" },
  "logo": null,
  "maxSlides": 0
}
```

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
| Very long document (>50 subtopics) | Warns about slide count; truncates if maxSlides is set |
| mammoth extraction fails | Falls back to python-docx |
| generate.js fails | Shows the error; does not proceed |

## License

This project is provided as a Claude Code skill. Use and modify freely.
