# CLAUDE.md — AI Instructions for DOCX-to-PPT Skill

## What This Skill Does

Converts any `.docx` document into a professionally styled `.pptx` PowerPoint presentation. The AI reads the document, detects its logical structure, expands each subtopic into rich slide content, and generates the PPTX using PptxGenJS.

## How to Use This Skill

### Invocation

The skill triggers when the user says any of:
- `/docx-to-ppt <file.docx>`
- `/docx2ppt <file.docx>`
- "convert this docx to ppt"
- "make a presentation from this document"
- "summarize to ppt"
- "turn into slides"
- "create PowerPoint from document"
- "generate slides from document"

### Required Tools

When executing this skill, you need access to:
- `Bash` — for running node/python extraction commands and the generate.js script
- `Read` — for reading extracted text and intermediate JSON files
- `Write` — for writing outline.json, slidespec.json intermediate files
- `WebSearch` — (optional) for looking up context to enrich slide content

### Pipeline (follow exactly)

See `skill.md` for the full step-by-step pipeline. High-level flow:

1. **Extract text** from DOCX via mammoth (`node -e "const mammoth = require('mammoth'); ..."`)
   - Fall back to `python-docx` if mammoth fails
   - Save as `<basename>.raw.txt` in the same folder as the source DOCX

2. **AI Pass 1 — Outline** — Read the extracted text and detect structure
   - Infer hierarchy from context (NOT just Word heading styles)
   - Output: `outline.json` with `{ title, topics: [{ heading, subtopics: [...] }] }`
   - Each subtopic should map to one slide's worth of content

3. **AI Pass 2 — Slide Spec** — Expand each subtopic into a full slide entry
   - Output: `slidespec.json` — an array of slide objects
   - See `skill.md` for the complete schema (content layouts plus agenda, CTA, and chart)
   - Each content slide picks ONE structured layout or combines simple text fields
   - Include `notes` (presenter notes) and `imageKeyword` on every content slide

4. **Generate PPTX** — Run:
   ```bash
   node "${CLAUDE_SKILL_DIR}/generate.js" "<path>/<basename>.slidespec.json" --config "<path>/config.json" --output "<path>/<basename>.pptx" --theme stencil-tablet
   ```
   Omit `--theme` for the plain config look; `--list-themes` shows the available slugs.

5. **Report** — Tell the user the output path, slide count breakdown (including agenda/CTA), the theme chosen and why (user can override with `--theme`), and any warnings

## Slide Layout Types

The skill supports the layout types below. Pick the right one per slide:

| Pattern | Field | Use When |
|---------|-------|----------|
| Definition + examples | `definition` + `examples` | Source defines a concept |
| Explanation | `explanation` + `examples` | Source explains how/why, not defines |
| Steps/Process | `definition` + `steps` | Ordered sequence (1-6 steps) |
| Comparison | `comparison` | Two things contrasted side-by-side |
| Pros & Cons | `prosCons` | Advantages and disadvantages |
| Key Terms | `keyTerms` | 3-6 vocabulary definitions |
| Classification | `classification` | Types/categories of a concept |
| Timeline | `timeline` | Chronological events with dates |
| Quote | `quote` + `bullets` | Direct quotation from authority |
| Statistics | `stats` + `bullets` | Numerical data points |
| Case Study | `caseStudy` | Named real-world example |
| Formula | `formula` + `explanation` | Mathematical expression |
| Equation/Solution | `equation` | Step-by-step problem solving |
| Checklist | `checklist` | Requirements or prerequisites |
| Data Table | `table` | Structured row/column data |
| Agenda / TOC | `type: "agenda"` + `items` | 3-6 topics; at most one per deck |
| Chart | `chart` | Trend/comparison; 2-8 categories, 1-3 series |
| Closing / next steps | `type: "cta"` + `steps` | 2-4 actions; at most one per deck |

## Content Quality Rules

- **definition**: Only include if the source IS a definition. Don't fabricate.
- **explanation**: Use for process/how-it-works content. Don't use BOTH definition AND explanation on the same slide.
- **examples**: Must be concrete and specific. No vague hypotheticals.
- **notes**: 3-5 sentences with historical context, data, misconceptions, discussion questions
- **imageKeyword**: Specific, visual, Pexels-friendly. Leave empty for abstract concepts.
- **steps**: 1-6 items, numbered. Use only for sequential content.
- **bullets**: 0-3 supporting points max. Don't cram.
- **agenda**: 3-6 items (label required, sublabel optional). At most one per deck.
- **cta**: 2-4 steps (title required, detail optional). At most one per deck.
- **chart**: `kind` line/bar/column; 2-8 categories; 1-3 series with numeric values matching the category count.

## Config

- `config.json` is **optional** — generate.js uses built-in defaults if not found
- Config location: same directory as the DOCX file, or a parent
- To customize: run the conversion once (creates a default config), or pass `--edit`

## Themes

- `node generate.js <spec> --config <config.json> --output <out.pptx> --theme <slug>`
- `node generate.js --list-themes` lists available slugs; `--theme` is optional
- `stencil-tablet` — bone paper, stencil headlines, saturated earth blocks; best for archival, museum, research, heritage, and cultural-institution material
- **AI picks the theme** from subject/audience and states it in the report; the user can override with `--theme`
- A theme overrides `colors` and `fonts`; `layout` still applies. Images apply to unthemed decks only — themes render without photos
- **Prerequisite:** run `.\install-fonts.ps1` once for the bundled `stencil-tablet` fonts (see `fonts/README.md`); imported themes need their own upstream fonts; missing fonts are substituted by PowerPoint
- Import more themes: `node scripts/import-theme.js <slug>` (from `zarazhangrui/beautiful-html-templates`)

## Edge Cases

| Situation | Action |
|-----------|--------|
| No DOCX provided | Ask: "Which file should I convert?" |
| File not found | Report error with path |
| Not a .docx | Report: not a DOCX file |
| < 200 words | Exit: not enough content |
| No hierarchy found | Fall back to paragraph clusters |
| > 50 subtopics | Warn; truncate only if the user asks for a limit |
| mammoth fails | Fall back to python-docx |
| generate.js fails | Show error; don't proceed |

## Output Location

All output files (`.raw.txt`, `.slidespec.json`, `.pptx`) go in the **same folder as the source DOCX**.
