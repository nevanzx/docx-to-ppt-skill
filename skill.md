---
name: docx-to-ppt
description: Convert a DOCX document into a professional PowerPoint (.pptx) presentation. Triggers on "/docx-to-ppt", "/docx2ppt", "convert docx to ppt", "summarize to ppt", "make presentation from", "turn into slides", "create PowerPoint from document", "docx to pptx", "generate slides from document".
argument-hint: <source.docx> [--edit]
allowed-tools: Bash(node *) Read Write WebSearch
---

# DOCX to PowerPoint Converter

Convert any DOCX document into a professionally styled .pptx presentation. AI extracts the document's logical structure (topics → subtopics), expands each subtopic into slide-ready content with definitions and examples, then generates the PPTX with PptxGenJS.

## Before You Start

- **config.json is optional.** Generate.js ships with sensible built-in defaults (Light theme, Calibri, 16:9). If no config.json is found, generation proceeds with defaults automatically — no configurator step needed.
- **To customize:** Run the conversion once (a default config.json is created), or pass `--edit` to launch the configurator:
  ```bash
  node "${CLAUDE_SKILL_DIR}/server.js" "<project-dir>/config.json"
  ```
- **Config location:** Place `config.json` in the project root (same directory as the DOCX files, or a parent). Generate.js searches via `--config`; the skill passes it explicitly.

## Themes

Decks can be generated with a named visual theme. Themes supply colors, fonts,
chrome, and card styling; the existing content layouts are unchanged.

```bash
node "${CLAUDE_SKILL_DIR}/generate.js" "<spec>" --config "config.json" \
     --output "<out>.pptx" --theme stencil-tablet
node "${CLAUDE_SKILL_DIR}/generate.js" --list-themes
```

- **AI picks the theme** from the document's subject and audience and states it
  in the Step 5 report. The user can override with `--theme <slug>`.
- `stencil-tablet` — bone paper, stencil headlines, saturated earth blocks.
  Best for archival, museum, research, heritage, manifesto, and
  cultural-institution material.
- Themes require their fonts installed. Run `.\install-fonts.ps1` once for the
  bundled `stencil-tablet` set (see `fonts/README.md`). Imported themes need
  their own upstream fonts, which the installer does not cover. Missing fonts
  are substituted by PowerPoint.
- A theme overrides `colors` and `fonts` in `config.json`; `layout` still
  applies. Images apply to unthemed decks only — themes render without photos.
- More themes can be imported from `zarazhangrui/beautiful-html-templates`:
  `node scripts/import-theme.js <slug>`.

## Process

**Important — output directory:** All output files (.raw.txt, .slidespec.json, .pptx) are placed in the **same folder as the source DOCX**. Extract the directory from the source path and use it consistently:

```bash
# Derive output dir from source path
OUTDIR=$(dirname "<source>.docx")
```

### Step 1: Extract text from the DOCX

Use `mammoth` to extract raw text (run from skill dir so mammoth resolves):
```bash
OUTDIR=$(dirname "<source>.docx")
cd "${CLAUDE_SKILL_DIR}" && node -e "
const mammoth = require('mammoth');
mammoth.extractRawText({path: process.argv[1]}).then(r => {
  process.stdout.write(r.value);
}).catch(e => { console.error(e.message); process.exit(1); });
" "<source>.docx" > "${OUTDIR}/$(basename '<source>.docx' .docx).raw.txt"
```

If mammoth fails, fall back to python-docx:
```bash
OUTDIR=$(dirname "<source>.docx")
BASENAME=$(basename "<source>.docx" .docx)
python -c "
from docx import Document
doc = Document('<source>.docx')
for p in doc.paragraphs:
    print(p.text)
" > "${OUTDIR}/${BASENAME}.raw.txt"
```

Read the extracted text.

### Step 2: AI Pass 1 — Outline

Analyze the extracted text and detect its logical hierarchy. Do NOT rely on Word heading styles — infer the structure from context.

**How to detect structure:**

1. **Find topic boundaries** — Look for:
   - Short standalone lines that read as section titles (often capitalized, bold-appearing, or separated by blank lines)
   - Numbered or bulleted sections
   - Lines that match patterns like "Topic:", "Chapter X:", "Part X —"
   - Abrupt topic shifts in content flow

2. **Group subtopics under each topic** — Read the paragraphs under a topic and identify distinct concepts. Each subtopic should be:
   - A single coherent idea that fills one slide (roughly 2-4 paragraphs of source material)
   - Self-contained enough to teach independently
   - Named with a presentation-friendly label (not just copied from a run-on heading)

3. **Validate the outline** — Check:
   - Every major section of the document is covered by a topic
   - No topic has only one subtopic (merge it or break it down further)
   - Topics are ordered logically (not just document order if a better flow exists)
   - The title is presentation-ready (improve vague titles like "Chapter 5" → "Chapter 5: International Trade Theories")

Save the outline as a JSON file alongside the source DOCX, then proceed to read it back. Output matching this shape:
```json
{
  "title": "Document Title (may be improved for presentation clarity)",
  "topics": [
    {
      "heading": "Topic Name",
      "subtopics": ["Subtopic A", "Subtopic B", "Subtopic C"]
    }
  ]
}
```

**Rules:**
- Topics = major sections/themes. Subtopics = individual concepts under each topic.
- If the document has no clear hierarchy, group paragraphs into logical clusters.
- Each subtopic should be a distinct concept that can fill one slide.
- Titles/subtitles should be presentation-friendly (not just copied verbatim if the source is poorly titled).

### Step 3: AI Pass 2 — Expand to Slide Spec

Take the outline and expand each subtopic into a complete slide entry. Output a JSON array in this exact shape:

```json
[
  {
    "type": "title",
    "headline": "Understanding Banking Systems",
    "subtitle": "A comprehensive overview of modern banking",
    "source": "banking101.docx",
    "date": "2026-07-05"
  },
  {
    "type": "section",
    "heading": "Introduction to Banking",
    "number": 1
  },
  {
    "type": "content",
    "topicHeading": "Introduction to Banking",
    "headline": "What is a Bank?",
    "definition": "A financial institution licensed to receive deposits and make loans. Banks pool deposited funds to provide credit, manage payments, and offer financial services to individuals and businesses.",
    "examples": [
      "When you deposit ₱10,000 in BDO, the bank pools it with other deposits to fund loans for home buyers and entrepreneurs.",
      "Banks also offer wealth management, currency exchange, and safe deposit box services."
    ],
    "bullets": [
      "The banking system is the backbone of the financial economy — without banks, savings would sit idle instead of being channeled into productive investment."
    ],
    "notes": "Emphasize the deposit-to-loan pipeline — it's the core model students need to understand. Ask the class if anyone has a savings account to make it personal.",
    "imageKeyword": "modern bank building exterior"
  },
  {
    "type": "content",
    "topicHeading": "Dispute Settlement Mechanism",
    "headline": "The 5 Stages of WTO Dispute Resolution",
    "definition": "The WTO dispute process follows a structured sequence of five stages, each with defined timelines and escalation rules.",
    "steps": [
      "Consultations — The complaining party requests formal consultations; 60 days to reach a mutually satisfactory solution.",
      "Panel — Three to five independent trade experts hear submissions and issue a report within 6–9 months.",
      "Appellate Review — Either party may appeal on points of law to the standing seven-member Appellate Body.",
      "Adoption & Implementation — The DSB adopts reports; the losing party must comply within 12–15 months.",
      "Retaliation — If the losing party fails to comply, the winning party may impose retaliatory sanctions proportional to the harm."
    ],
    "notes": "Walk through the stages. Emphasize that most disputes resolve at Stage 1 — the mere threat of litigation deters protectionism.",
    "imageKeyword": "courtroom legal proceedings"
  },
  {
    "type": "content",
    "topicHeading": "International Trade",
    "headline": "GATT vs. WTO: What's the Difference?",
    "comparison": {
      "left": {
        "heading": "GATT (1947–1994)",
        "points": ["Temporary agreement — lasted 47 years", "No legal personality or institutional framework", "No binding enforcement power", "Covered trade in goods only"]
      },
      "right": {
        "heading": "WTO (1995–Present)",
        "points": ["Permanent international organization", "Full legal personality with staff and secretariat", "Binding dispute settlement with retaliation mechanism", "Covers goods, services, and intellectual property"]
      }
    },
    "notes": "GATT's 'provisional' nature is misleading — it outlasted most permanent institutions. The ITO was supposed to be the real body but the US Congress refused to ratify it. Students often confuse the agreement (GATT) with the organization (WTO). Ask: if a temporary fix worked for 47 years, why bother creating the WTO?",
    "imageKeyword": "international trade headquarters"
  },
  {
    "type": "content",
    "topicHeading": "Banking Regulations",
    "headline": "Essential Banking Terminology",
    "keyTerms": [
      { "term": "Liquidity", "definition": "The ease with which an asset can be converted to cash without significant loss of value. Cash is the most liquid asset; real estate is illiquid." },
      { "term": "Capital Adequacy Ratio", "definition": "The ratio of a bank's capital to its risk-weighted assets, mandated at minimum 10% by the BSP to ensure banks can absorb losses and protect depositors." },
      { "term": "Non-Performing Loan (NPL)", "definition": "A loan where the borrower has failed to make scheduled interest or principal payments for 90 days or more, signaling credit risk in the bank's portfolio." }
    ],
    "notes": "These three terms are foundational — students will encounter them repeatedly. CAR is the most commonly examined in quizzes. NPL is particularly relevant in the Philippine context given post-pandemic loan quality concerns. BSP monitors NPL ratios across all banks monthly.",
    "imageKeyword": "banking finance documents"
  },
  {
    "type": "content",
    "topicHeading": "Banking Regulations",
    "headline": "History of the Bangko Sentral ng Pilipinas",
    "timeline": [
      { "date": "1949", "description": "Central Bank of the Philippines established under Republic Act 265, assuming central banking functions from the Philippine National Bank." },
      { "date": "1972", "description": "CB charter amended; expanded regulatory and supervisory powers over the entire Philippine banking system." },
      { "date": "1993", "description": "Bangko Sentral ng Pilipinas created under RA 7653 (New Central Bank Act), replacing the old Central Bank with enhanced independence." },
      { "date": "2019", "description": "RA 11211 further amended the BSP charter, increasing capitalization to ₱200 billion and strengthening supervisory powers." }
    ],
    "notes": "The 1993 restructuring was critical — the old Central Bank had become insolvent. RA 7653 gave BSP fiscal and administrative independence from the national government, a key governance reform. The 2019 amendments were the most significant update in 26 years. Ask students: why does central bank independence matter?",
    "imageKeyword": "philippine central bank building"
  },
  {
    "type": "content",
    "topicHeading": "International Trade",
    "headline": "Adam Smith on Free Trade",
    "quote": {
      "text": "It is not from the benevolence of the butcher, the brewer, or the baker that we expect our dinner, but from their regard to their own interest.",
      "attribution": "Adam Smith, The Wealth of Nations (1776)"
    },
    "bullets": [
      "Smith argued that self-interest, channeled through free markets, produces outcomes that benefit society as a whole — the 'invisible hand.'"
    ],
    "notes": "This is arguably the most cited passage in economics. Students should understand that Smith was not endorsing greed — he was making an observation about how markets coordinate behavior without central planning. The 'invisible hand' appears only once in The Wealth of Nations. Ask: does self-interest always lead to good outcomes, or are there exceptions?",
    "imageKeyword": "adam smith economics book"
  },
  {
    "type": "content",
    "topicHeading": "Monetary Policy",
    "headline": "The Money Multiplier",
    "formula": {
      "expression": "m = 1 / RRR",
      "label": "Where m = money multiplier, RRR = reserve requirement ratio. Example: if RRR = 10% (0.10), then m = 1/0.10 = 10. A ₱1,000 deposit can create up to ₱10,000 in new money through the banking system."
    },
    "explanation": "The money multiplier describes how an initial deposit can expand the money supply through repeated lending. When a bank receives a deposit, it keeps a fraction as reserves (the RRR) and lends out the rest — which gets deposited elsewhere and lent again, creating a multiplier effect.",
    "notes": "Students often think the multiplier is automatic — it's not. It assumes banks lend out all excess reserves and borrowers redeposit all funds. In reality, leakage occurs. The BSP's current RRR is among the highest in the world. Discuss: what happens to the multiplier during a financial crisis when banks hoard liquidity?",
    "imageKeyword": "banking money finance calculator"
  },
  {
    "type": "content",
    "topicHeading": "Interest Calculations",
    "headline": "Computing Simple Interest on a Loan",
    "equation": {
      "expression": "I = P × R × T",
      "label": "Simple Interest Formula — used for short-term loans and promissory notes",
      "variables": [
        { "symbol": "I", "name": "Interest amount (₱)" },
        { "symbol": "P", "name": "Principal or loan amount (₱)" },
        { "symbol": "R", "name": "Annual interest rate (decimal)" },
        { "symbol": "T", "name": "Time period (years)" }
      ],
      "steps": [
        { "step": "Identify the given values", "detail": "P = ₱50,000 (loan amount), R = 12% = 0.12 (annual rate), T = 2 years (loan term)" },
        { "step": "Substitute into the formula", "detail": "I = ₱50,000 × 0.12 × 2" },
        { "step": "Multiply: Principal × Rate", "detail": "₱50,000 × 0.12 = ₱6,000 (interest for one year)" },
        { "step": "Multiply by time period", "detail": "₱6,000 × 2 = ₱12,000 (total interest for two years)" }
      ],
      "answer": "The total interest on the ₱50,000 loan over 2 years is ₱12,000. The borrower must repay ₱62,000 in total."
    },
    "notes": "Walk through each step slowly — students often confuse the decimal conversion (12% → 0.12). Emphasize that T must be in years: if the loan is for 6 months, T = 0.5. Philippine banks typically use a 360-day year convention for commercial loans (BSP Circular No. 730). Ask: what happens to the interest if the rate is compounded instead of simple?",
    "imageKeyword": "calculator financial math"
  },
  {
    "type": "content",
    "topicHeading": "International Trade",
    "headline": "Types of Tariffs",
    "classification": [
      { "category": "Ad Valorem Tariff", "description": "Levied as a percentage of the assessed value of the imported good. Example: a 10% ad valorem tariff on a car valued at ₱1M results in a ₱100,000 duty. This is the most common type worldwide." },
      { "category": "Specific Tariff", "description": "A fixed amount per physical unit of the good, regardless of value. Example: ₱50 per kilogram of imported rice. Specific tariffs are easier to administer but can be regressive." },
      { "category": "Compound Tariff", "description": "A combination of ad valorem and specific tariffs applied simultaneously. Example: 5% of the value PLUS ₱20 per unit. Common for goods where both value and quantity matter." }
    ],
    "notes": "The Philippines primarily uses ad valorem tariffs under the ASEAN Trade in Goods Agreement (ATIGA). Specific tariffs are more common for agricultural products where prices fluctuate. Ask students: which type of tariff is more transparent to consumers?",
    "imageKeyword": "cargo shipping port containers"
  },
  {
    "type": "content",
    "topicHeading": "International Trade",
    "headline": "Requirements for WTO Accession",
    "checklist": [
      "Submit complete tariff schedules and concessions covering all product categories",
      "Pass domestic legislation aligning national trade laws with WTO agreements",
      "Negotiate bilateral market access agreements with existing WTO members",
      "Secure approval from the General Council by at least a two-thirds majority vote"
    ],
    "notes": "WTO accession is a lengthy process — the fastest was Kyrgyz Republic at 2.5 years; some countries negotiate for over a decade. The bilateral negotiation phase is the most political: powerful members extract concessions. The Philippines was a GATT contracting party since 1979 and automatically became a WTO member in 1995.",
    "imageKeyword": "world trade organization geneva"
  },
  {
    "type": "section",
    "heading": "Banking Regulations",
    "number": 2
  },
  {
    "type": "content",
    "topicHeading": "Banking Regulations",
    "headline": "The Role of the Bangko Sentral ng Pilipinas",
    "definition": "The BSP is the central bank of the Philippines, responsible for price stability, financial stability, and an efficient payments system.",
    "examples": [
      "When BSP raises the policy rate to 6.5%, commercial banks raise their loan rates too — making borrowing more expensive and cooling inflation.",
      "BSP also supervises banks, issues currency, and manages the country's foreign reserves."
    ],
    "bullets": [
      "The BSP was established in 1993 under the New Central Bank Act."
    ],
    "notes": "Emphasize BSP's three pillars: price stability, financial stability, and efficient payments. Ask students how recent BSP rate changes have affected their families' loans or savings.",
    "imageKeyword": "bangko sentral ng pilipinas"
  },
  {
    "type": "takeaways",
    "headline": "Key Takeaways",
    "bullets": [
      "Banks connect savers with borrowers through financial intermediation",
      "Central banks like BSP regulate the system through monetary policy",
      "Deposits are insured by PDIC up to ₱500,000 per depositor"
    ]
  }
]
```

**Content types — pick the right fields for each slide:**

| Slide pattern | Fields to use | Example |
|--------------|---------------|---------|
| Definition + examples | `definition` + `examples` + `bullets` | "What is a Bank?" |
| Explanation + examples | `explanation` + `examples` + `bullets` | "How Monetary Policy Works" |
| Process / sequence | `definition` + `steps` | "5 Stages of Dispute Resolution" |
| Comparison (side-by-side) | `comparison` | "GATT vs. WTO" |
| Pros & Cons | `prosCons` | "Floating Exchange Rate: Advantages & Disadvantages" |
| Key Terms / Vocabulary | `keyTerms` | "Essential Banking Terminology" |
| Classification / Types | `classification` | "Types of Tariffs" |
| Timeline | `timeline` | "History of the Philippine Banking System" |
| Notable Quote | `quote` + `bullets` | "Adam Smith on the Invisible Hand" |
| Statistics / Data Points | `stats` + `bullets` | "Philippine Banking by the Numbers" |
| Case Study | `caseStudy` | "Case Study: Banco Filipino Closure" |
| Formula / Equation | `formula` + `explanation` | "The Money Multiplier Formula" |
| Equation / Problem Solving | `equation` | "Computing Simple Interest" |
| Checklist / Requirements | `checklist` | "Requirements for WTO Membership" |
| Data Table / Matrix | `table` | "The Four Pillars of Effective Copy" |
| Agenda / TOC | `type: "agenda"` + `items` | "What we'll cover" (3-6 items) |
| Chart | `chart` | "Retention over four quarters" |
| Closing / next steps | `type: "cta"` + `steps` | "Next steps" (2-4 actions) |
| Concept overview | `definition` only + `bullets` | "Overview of Trade Agreements" |

**Field reference — full schema for every content field:**

```json
// === SIMPLE TEXT FIELDS (inline, can combine on one slide) ===

// definition — what a concept IS (strict: omit if source is not a real definition)
"definition": "A financial institution licensed to receive deposits and make loans.",

// explanation — how/why something works (use when the source explains but doesn't define)
"explanation": "Central banks use three main tools to influence money supply: open market operations, reserve requirements, and the policy rate. When BSP tightens policy, it sells government securities to absorb liquidity.",

// examples — concrete, specific, real-world illustrations (omit if vague/hypothetical)
"examples": [
  "When you deposit ₱10,000 in BDO, the bank pools it to fund loans.",
  "BDO also offers wealth management and safe deposit box services."
],

// steps — ordered sequence (1-6 items, numbered 1. 2. 3.)
"steps": [
  "Consultations — 60 days to reach a mutually satisfactory solution.",
  "Panel — Independent experts issue a report within 6–9 months."
],

// bullets — supporting points (0-3 items, plain paragraphs)
"bullets": [
  "The banking system channels savings into productive investment."
],

// === STRUCTURED OBJECT FIELDS (richer layout, pick ONE per slide) ===

// comparison — two-column side-by-side with headers
"comparison": {
  "left": {
    "heading": "GATT (1947)",
    "points": ["Temporary agreement with no legal personality", "No enforcement power", "Applied to goods only"]
  },
  "right": {
    "heading": "WTO (1995)",
    "points": ["Permanent institution with legal personality", "Binding dispute resolution", "Covers goods, services, and IP"]
  }
},

// prosCons — two-column with green/red tint
"prosCons": {
  "pros": ["Automatic adjustment to external shocks", "Independent monetary policy", "No need to hold large reserves"],
  "cons": ["Exchange rate volatility", "Speculative currency attacks", "Imported inflation risk"]
},

// keyTerms — glossary-style term→definition pairs (3-6 terms)
"keyTerms": [
  { "term": "Liquidity", "definition": "The ease with which an asset can be converted to cash without loss of value." },
  { "term": "Capital Adequacy Ratio", "definition": "The ratio of a bank's capital to its risk-weighted assets, used to protect depositors." },
  { "term": "Non-Performing Loan", "definition": "A loan where the borrower has not made scheduled payments for 90+ days." }
],

// classification — category/subtype breakdown (2-5 categories)
"classification": [
  { "category": "Ad Valorem Tariff", "description": "A percentage of the assessed value of the imported good. Example: 10% on all imported vehicles." },
  { "category": "Specific Tariff", "description": "A fixed amount per physical unit. Example: ₱50 per kilogram of imported rice." },
  { "category": "Compound Tariff", "description": "A combination of ad valorem and specific. Example: 5% + ₱20 per unit." }
],

// timeline — chronological events (3-8 entries)
"timeline": [
  { "date": "1949", "description": "Central Bank of the Philippines established under RA 265." },
  { "date": "1972", "description": "CB charter amended; expanded regulatory powers over the banking system." },
  { "date": "1993", "description": "Bangko Sentral ng Pilipinas created under RA 7653 (New Central Bank Act)." },
  { "date": "2019", "description": "BSP charter further amended; increased capitalization and oversight powers." }
],

// quote — notable quotation with attribution (use for direct citations from authorities)
"quote": {
  "text": "It is not from the benevolence of the butcher, the brewer, or the baker that we expect our dinner, but from their regard to their own interest.",
  "attribution": "Adam Smith, The Wealth of Nations (1776)"
},

// stats — large number callouts (2-4 items)
"stats": [
  { "value": "₱20.5T", "label": "Total Banking Assets (2024)" },
  { "value": "45", "label": "Universal & Commercial Banks" },
  { "value": "₱500K", "label": "PDIC Maximum Deposit Insurance" }
],

// caseStudy — structured case format
"caseStudy": {
  "caseName": "Banco Filipino Closure (2011)",
  "background": "Banco Filipino operated for 46 years before being ordered closed by the BSP due to insolvency and unsafe banking practices.",
  "findings": ["PDIC paid depositors up to ₱500,000 each", "Total payouts reached ₱9.6 billion", "Investigation revealed years of mismanagement"],
  "implications": "The case underscored PDIC's role as deposit insurer and led to stricter BSP supervisory standards."
},

// formula — mathematical or conceptual expression
"formula": {
  "expression": "m = 1 / RRR",
  "label": "Where m = money multiplier, RRR = reserve requirement ratio (e.g., RRR = 10% → m = 10)"
},

// equation — step-by-step problem solving with formula, variables, and worked solution
"equation": {
  "expression": "I = P × R × T",
  "label": "Simple Interest Formula — used for short-term loans and promissory notes",
  "variables": [
    { "symbol": "I", "name": "Interest amount (₱)" },
    { "symbol": "P", "name": "Principal or loan amount (₱)" },
    { "symbol": "R", "name": "Annual interest rate (decimal)" },
    { "symbol": "T", "name": "Time period (years)" }
  ],
  "steps": [
    { "step": "Identify the given values", "detail": "P = ₱50,000, R = 12% = 0.12, T = 2 years" },
    { "step": "Substitute into the formula", "detail": "I = ₱50,000 × 0.12 × 2" },
    { "step": "Multiply: Principal × Rate", "detail": "₱50,000 × 0.12 = ₱6,000" },
    { "step": "Multiply by time period", "detail": "₱6,000 × 2 = ₱12,000" }
  ],
  "answer": "The total interest over 2 years is ₱12,000. The borrower must repay ₱62,000 in total."
},

// checklist — requirement/criteria items (render with checkmark bullets)
"checklist": [
  "Submit complete tariff schedules covering all products",
  "Pass domestic legislation aligning national laws with WTO agreements",
  "Negotiate bilateral market access agreements with existing members",
  "Secure approval from at least two-thirds of the General Council"
],

// table — structured data grid with header row and alternating row shading
"table": {
  "headers": ["Pillar", "Definition", "Example"],
  "rows": [
    ["Clarity", "Understood on first encounter", "Short sentences in conversational Filipino"],
    ["Relevance", "Addresses a genuine consumer need", "Tapping pamilya and bayanihan values"],
    ["Distinctiveness", "Cuts through category clutter", "Jollibee's Kwentong Jollibee storytelling"]
  ]
},

// chart — native, editable PowerPoint chart (structured field; kind: line | bar | column)
"chart": {
  "kind": "line",
  "categories": ["Q1", "Q2", "Q3", "Q4"],
  "series": [ { "name": "Retention", "values": [82, 76, 71, 68] } ],
  "yLabel": "%"
}

// === TOP-LEVEL SLIDE TYPES (not content slides) ===

// agenda — table-of-contents slide (3-6 items, at most one per deck)
{ "type": "agenda",
  "heading": "What we'll cover",
  "items": [
    { "label": "Findings", "sublabel": "Why retention fell" },
    { "label": "Model", "sublabel": "What we changed" },
    { "label": "Results", "sublabel": "What moved" }
  ] }

// cta — closing / next-steps slide (2-4 steps, at most one per deck)
{ "type": "cta",
  "heading": "Next steps",
  "body": "Optional one-liner",
  "steps": [
    { "title": "Audit onboarding", "detail": "Two weeks, 3 interviews" },
    { "title": "Fix the email", "detail": "Rewrite and A/B test" }
  ] }
```

**Content rules — field-level validation:**

- `definition`: Only include if the source text IS a definition — a concise, declarative statement explaining what a concept IS (e.g., "A bank is a financial institution licensed to receive deposits and make loans"). **DO NOT include** if the text is a process description, historical background, how-to explanation, list of characteristics/features, or general commentary. If the source lacks a real definition, **omit the field entirely.**

- `explanation`: Use when the source text **explains how/why** something works but is NOT a definition. Common in: process descriptions, how-it-works sections, cause-and-effect chains, theoretical elaborations. An explanation is typically longer than a definition (2-5 sentences) and describes mechanisms, relationships, or reasoning. **DO NOT use both `definition` and `explanation` on the same slide** — pick the one that matches the source text. If the source has both, prefer `definition` + omit the explanation part.

- `examples`: Only include if the text contains **concrete, specific illustrations** — real brand campaigns, named companies/people, actual events with dates or measurable results. **DO NOT include** if the text is theoretical elaboration, vague hypotheticals without specifics ("For example, a brand might..."), or general statements dressed up as examples. If the source has no real-world named examples, **omit the field entirely.**

- `steps`: 1-6 items for ordered processes or sequences. These render as **numbered** 1., 2., 3. Use ONLY for sequential/ordered content, not for unrelated examples. Each step should be one concise sentence (ideally under 120 chars).

- `comparison`: Use when the source presents **two things contrasted side-by-side** — two theories, two eras, two policies, two countries, before/after. Each side gets a heading and 2-5 points. The two columns render side-by-side. **Only use when the source explicitly compares/contrasts two entities.** Do NOT force a comparison if the source only describes one thing.

- `prosCons`: Use when the source lists **advantages and disadvantages** of a single concept. Like comparison but with green-tinted pros and red-tinted cons. 2-5 items per side. **Only use if the source explicitly discusses both sides.** If only one side is discussed, use `bullets` instead.

- `keyTerms`: Use when the source introduces **3-6 defined vocabulary terms** in close proximity (e.g., a glossary section, or a passage that defines multiple technical terms). Each term-definition pair renders with the term in bold accent and definition below. **Sentence-case the terms** (not ALL CAPS).

- `classification`: Use when the source describes **distinct types, categories, or classifications** of a concept (e.g., "There are three types of tariffs...", "Banks can be classified into..."). 2-5 categories, each with a short name and a 1-2 sentence description. Categories render as sub-headings with descriptions.

- `timeline`: Use when the source covers **chronological events with dates** — the history of an institution, evolution of a policy, sequence of amendments. 3-8 entries, each with a year/date and a one-line description. Renders as a vertical timeline with dots.

- `quote`: Use when the source contains a **direct quotation** from a named authority, law, or seminal work. Include the full quote text and attribution. Render as an italic blockquote with a left accent bar. **Only for direct quotes** — do not fabricate or paraphrase.

- `stats`: Use when the source contains **2-4 specific numerical data points** — totals, percentages, rankings, monetary amounts. Each stat has a large `value` (the number with units) and a short `label`. Renders as large accent-colored callout numbers. **Values must come from the source** — do not invent statistics.

- `caseStudy`: Use when the source presents a **named real-world case or example** with structured detail — background, specific findings, and implications. The `caseName` should be the recognized name of the case. Renders as a structured panel with sub-headings.

- `formula`: Use when the source contains a **mathematical or conceptual formula/equation**. The `expression` is the formula itself (use plain text, not LaTeX). The optional `label` explains the variables. Renders centered in monospace. **Use sparingly** — most slides don't need formulas. For step-by-step problem solving, use `equation` instead.

- `equation`: Use when the source **walks through solving a problem step by step** — a formula with worked-out computation, variable definitions, and a final answer. Common in: interest calculations, ratio analysis, depreciation schedules, breakeven analysis, loan amortization, and other financial math. The `expression` is the formula in plain text (not LaTeX). The optional `label` gives the formula name or context. `variables` defines each symbol (2-6 entries, each with `symbol` and `name`). `steps` walks through the solution (2-6 steps, each with a short `step` title and optional computation `detail`). `answer` is the final result — render it prominently. **Only use when the source contains a worked-out computation** — for simple formula display without solving, use `formula` instead.

- `checklist`: Use when the source lists **requirements, criteria, or prerequisites** (e.g., "To qualify, a country must...", "The following conditions must be met..."). 2-6 items. Renders with checkmark (✓) bullets.

- `table`: Use when the source presents **structured data in rows and columns** — comparison matrices, feature grids, or any data best viewed in tabular format. Requires `headers` (array of column labels) and `rows` (array of arrays, one per data row). First column is bolded for label-style tables; alternating rows get subtle background shading. Best for 2-5 columns and 2-8 data rows.

- `chart`: Use when the source presents a **trend or comparison across categories** and the numbers are the point — quarterly retention, revenue by segment, growth over time. `kind` is `line`, `bar`, or `column`; `categories` needs 2-8 labels; `series` needs 1-3 entries, each with numeric `values` matching the category count. `yLabel` is optional (e.g. `"%"`). Renders as a native, editable PowerPoint chart. Counts as a structured field, so the one-per-slide rule applies.

- `agenda`: Use as a **table-of-contents slide** after the title or first section. 3-6 items, each with a `label` (the topic) and an optional `sublabel` (the promise). At most one agenda slide per deck.

- `cta`: Use as a **closing / next-steps slide** — 2-4 concrete actions, each with a `title` and optional `detail`. An optional `body` one-liner sets the frame. At most one CTA slide per deck.

- `bullets`: 0-3 additional supporting points. These render as plain paragraphs at body font size. Use sparingly as reinforcement, not to cram extra content.

- `notes`: Additional information for the presenter — context, facts, and background that complement the slide but aren't on it. 3-5 sentences covering:
  - Historical context or background the slide doesn't show
  - Key data points or statistics that support the slide's claims
  - Common student misconceptions to watch for
  - Philippine-specific context that makes the concept relevant
  - A discussion question to engage the class

**Example:**
```
The word "provisional" undersells it — GATT lasted 47 years, longer than most permanent institutions. The ITO was supposed to be the real organization, but the US Congress refused to ratify it in 1950. Students often confuse GATT (the agreement) with the WTO (the organization) — the distinction is that GATT had no legal personality, no staff, and no enforcement power. The Philippines joined GATT in 1979 under Presidential Decree 1485. Ask the class: if a temporary solution works, why make it permanent?
```

- `imageKeyword`: a specific Pexels-friendly search term. Focus on tangible, visual concepts. Leave empty string if the concept is too abstract.

**Slide-type rules:**
- `type: "title"` — one entry at the start. Improve the document title for presentation clarity. Use today's date.
- `type: "section"` — one per topic. Number sequentially from 1.
- `type: "content"` — the standard slide. **Pick ONE structured object field** (`comparison`, `prosCons`, `keyTerms`, `classification`, `timeline`, `quote`, `stats`, `caseStudy`, `formula`, `equation`, `checklist`, `table`, `chart`) OR combine simple text fields (`definition`/`explanation` + `examples` + `steps` + `bullets`). Do not mix structured objects with each other — one per slide.
- `type: "agenda"` — optional, at most one per deck. Place it after the title or first section so the audience sees the path.
- `type: "cta"` — optional, at most one per deck. Place it at the very end when the document calls for action or next steps.
- `type: "takeaways"` — one entry at the end. Synthesize 2-5 key points from the entire document.

### Step 4: Generate the PPTX

Write the slide spec to a temp file alongside the source DOCX, then run generate.js:

```bash
OUTDIR=$(dirname "<source>.docx")
BASENAME=$(basename "<source>.docx" .docx)
node "${CLAUDE_SKILL_DIR}/generate.js" "${OUTDIR}/${BASENAME}.slidespec.json" --config "config.json" --output "${OUTDIR}/${BASENAME}.pptx" --theme stencil-tablet
```

Replace `stencil-tablet` with the chosen slug; omit `--theme` entirely to use the unthemed `config.json` colors and fonts. A theme overrides `colors` and `fonts`, while `layout` still applies. Images apply to unthemed decks only — themes render without photos.

To regenerate only specific slides (e.g., after tweaking content for slides 5-7):
```bash
# Regenerate slides 5 through 7 only
node "${CLAUDE_SKILL_DIR}/generate.js" "${OUTDIR}/${BASENAME}.slidespec.json" --config "config.json" --output "${OUTDIR}/${BASENAME}-partial.pptx" --slides 5-7
```

Then clean up temp files (also in the source directory):
```bash
OUTDIR=$(dirname "<source>.docx")
BASENAME=$(basename "<source>.docx" .docx)
rm "${OUTDIR}/${BASENAME}.raw.txt" "${OUTDIR}/${BASENAME}.slidespec.json"
```

### Step 5: Report

Tell the user:
- Output file path
- Number of slides (broken down: title, N sections, N content, N agenda, N CTA, takeaways)
- The theme chosen and why (subject + audience). State the slug; note that the user can override it with `--theme <slug>` or drop it for the plain config look.
- Any warnings (missing images, skipped slides, missing fonts, etc.)
- Reminder: open in PowerPoint/Keynote/Google Slides

## Error Handling

| Scenario | Action |
|----------|--------|
| No DOCX provided | Ask: "Which file should I convert?" |
| File not found | Error: "File X not found. Check the path." |
| File is not .docx | Error: "This doesn't appear to be a DOCX file." |
| DOCX near-empty (<200 words) | "Only N words — not enough content for meaningful slides." Exit. |
| No hierarchy detected | Fall back to paragraph clusters (~5 paragraphs per slide). Warn user. |
| Very long DOCX (>50 subtopics) | Warn about slide count. Truncate only if the user asks for a limit. |
| generate.js fails | Show the error. Do not proceed. |
| mammoth fails | Fall back to python-docx (see Step 1). |
