# OmniGuide: Multimodal OmniPro 220 Assistant

OmniGuide is a local web app and Claude Agent SDK backend for answering technical questions about the Vulcan OmniPro 220. It is designed for the hard cases in this challenge: cable polarity, duty cycle, wire-feed setup, troubleshooting, and visual manual content.

The assistant does not only return text. Responses can include:

- exact manual citations
- rendered owner manual page images
- product images
- generated polarity diagrams
- an interactive duty-cycle calculator
- checkable troubleshooting flowcharts
- a setup workbench for MIG, Flux-Cored, TIG, and Stick
- a zoomable manual image viewer

## Run Locally

```bash
cp .env.example .env
# Put your Anthropic key in .env:
# ANTHROPIC_API_KEY=...
npm install
npm run dev
```

Open http://localhost:5173.

If no Anthropic key is present, the UI still runs in local manual-index fallback mode so the visual experience can be evaluated. With `ANTHROPIC_API_KEY` set, the `/api/chat` route uses the Claude Agent SDK with custom read-only tools.

## What To Try

- "What's the duty cycle for MIG welding at 200A on 240V?"
- "I'm getting porosity in my flux-cored welds. What should I check?"
- "What polarity setup do I need for TIG welding? Which socket does the ground clamp go in?"
- "Show me how to set wire feed tension."
- "Which manual image explains bad wire weld bead shapes?"

## Architecture

```mermaid
flowchart LR
  User["Browser UI"] --> API["Express /api/chat"]
  API --> Retrieval["Manual search + visual suggestions"]
  API --> SDK["Claude Agent SDK"]
  SDK --> Tools["In-process MCP tools"]
  Tools --> Manual["Manual text, page images, facts"]
  API --> UI["Structured multimodal response"]
  UI --> Components["Text + citations + images + diagrams + calculators"]
```

## Claude Agent SDK Tools

The backend registers an in-process MCP server named `omnipro` with these tools:

- `search_manual`: lexical retrieval over the owner manual, quick-start guide, and selection chart
- `get_manual_page`: fetches exact page text and optional rendered page image
- `list_visual_assets`: returns known manual/product visuals the UI can surface
- `get_visual_asset`: returns metadata and optional image bytes for a visual
- `get_polarity_setup`: deterministic cable/socket setup for MIG, Flux-Cored, TIG, Stick, and Spool Gun
- `calculate_duty_cycle`: rated duty-cycle points and weld/rest timing
- `diagnose_weld_issue`: structured troubleshooting flows for porosity and wire-feed problems

Claude is asked for a JSON-schema response containing `answer`, `citations`, `visuals`, `components`, and follow-ups. The UI renders those components directly instead of trying to parse free-form prose.

## Knowledge Extraction

`npm run rebuild:knowledge` regenerates the searchable manual index and page images from:

- `files/owner-manual.pdf`
- `files/quick-start-guide.pdf`
- `files/selection-chart.pdf`

Generated assets are committed under `src/data/manualIndex.json` and `public/manual-pages/` so a reviewer can run the app without installing PDF tooling. The rebuild script uses Poppler utilities (`pdftotext` and `pdftoppm`) when regeneration is needed.

The system also keeps a small deterministic fact layer for information that must never drift, such as:

- MIG 240V duty cycle: 25% at 200 A, 60% at 130 A, 100% at 115 A
- TIG polarity: torch cable in negative socket, ground clamp in positive socket
- Flux-cored polarity: wire feed power cable in negative socket, ground clamp in positive socket
- MIG solid-core polarity: wire feed power cable in positive socket, ground clamp in negative socket

## Verification

Verified locally:

```bash
npm run typecheck
npm run build
```

Also checked the running app in the browser at desktop and mobile widths, and exercised the three sample challenge questions through `/api/chat`.

---

# Prox Founding Engineer Challenge

<img src="product.webp" alt="Vulcan OmniPro 220" width="400" /> <img src="product-inside.webp" alt="Vulcan OmniPro 220 — inside panel" width="400" />

## The Product

The [Vulcan OmniPro 220](https://www.harborfreight.com/omnipro-220-industrial-multiprocess-welder-with-120240v-input-57812.html) is a multiprocess welding system sold by Harbor Freight. It supports four welding processes (MIG, Flux-Cored, TIG, and Stick), runs on both 120V and 240V input, and has an LCD-based synergic control system.

Its owner's manual is 48 pages of dense technical content. Duty cycle matrices across multiple voltages and amperages, polarity setup procedures that differ per welding process, wire feed mechanisms with specific tensioner calibrations, wiring schematics, troubleshooting matrices, weld diagnosis diagrams, and a full parts list.

This is exactly the kind of product Prox exists for. Nobody knows how to use this machine straight out of the box but has time to read 48 page manual, but a complicated machine needs expert-level support.

Additional video: https://www.youtube.com/watch?v=kxGDoGcnhBw

## Your Job

Build a multimodal reasoning agent for the Vulcan OmniPro 220 using the Claude Agent SDK. The agent must be able to answer deep technical questions about this product accurately, helpfully, and not just in text.

The manuals are in the `files/` directory.

**There is no limit to how far you can go.** You can integrate voice. You can build a full interactive experience. Sky is the limit. The more ambitious and polished, the better.

## What We're Testing

### 1. Deep Technical Accuracy

Your agent needs to answer questions like these correctly:

- "What's the duty cycle for MIG welding at 200A on 240V?"
- "I'm getting porosity in my flux-cored welds. What should I check?"
- "What polarity setup do I need for TIG welding? Which socket does the ground clamp go in?"

We will test with questions that require cross-referencing multiple manual sections, understanding visual content (diagrams, schematics, charts), and handling ambiguous questions that need clarification from the user.

### 2. Multimodal Responses

This is the most important part. Your agent must not be text-only.

- If someone asks about polarity setup, the agent should draw or show a diagram of which cable goes in which socket, not just describe it.
- If the answer relates to a specific image in the manual (the wire feed mechanism, the front panel controls, the weld diagnosis examples), the agent should surface that image.
- If a question is complex enough, the agent should generate interactive content: a duty cycle calculator, a troubleshooting flowchart, a settings configurator that takes process + material + thickness and outputs recommended wire speed and voltage.

When something is too cognitively hard to explain in words, the agent should draw it. Real-time diagrams, interactive schematics, visual walkthroughs generated through code.

For your agent to handle these responses well you need to reverse engineer Claude artifacts. Here are two places where you can start:
- https://claude.ai/artifacts (see how Claude renders interactive artifacts in chat)
- https://www.reidbarber.com/blog/reverse-engineering-claude-artifacts

### 3. Tone and Helpfulness

Imagine your user just bought this welder and is standing in their garage trying to set it up. They're not an idiot, but they're not a professional welder either.

### 4. Knowledge Extraction Quality

The manual has a mix of text, tables, labeled diagrams, schematics, and decision matrices. Some critical information exists only in images (the welding process selection chart, the weld diagnosis photos, the wiring schematic). We want to see that your agent understands and presents the visual content, not just the text.

## Tech Requirements

- Use the [Anthropic Claude Agent SDK](https://docs.anthropic.com) as the foundation for your agent.
- The project must run locally with a single API key provided via `.env`.
- You are responsible for your own API costs during development.

## How to Present Your Work

**This matters.** Your submission is not just the code — it's how you present it.

- **Build a frontend.** The best way for us to evaluate your agent is if it has a clean, simple UI we can run immediately. This is realistically the only way to properly demo an agent like this.
- **Hosting is a plus.** If you host it somewhere we can access without cloning, that's a strong signal. Not required, but it removes friction and shows initiative.
- **Write a clear README.** Explain how your agent works, what design decisions you made, how knowledge is extracted and represented, and how to run it. Your documentation will be evaluated — we want to see how you think and communicate, not just how you code.
- **Video walkthrough is a huge plus.** Record yourself demoing the agent and explaining your approach. Walk through the hard questions, show how it handles multimodal responses, explain your architecture. This gives us a much richer picture of your work than code alone.

We should be running your agent within 2 minutes of cloning your repo:

```bash
git clone <your-fork>
cd <your-fork>
cp .env.example .env   # we plug in our own Anthropic API key
# your install command (npm install, uv install, etc.)
# your run command (npm run dev, python app.py, etc.)
```

If it takes longer than that to set up, that's a problem.

## What to Submit

1. Fork this repo.
2. Build your solution.
3. Submit your fork URL through the form at [useprox.com/join/challenge](https://useprox.com/join/challenge).

## What Happens Next

We review submissions on a rolling basis and respond to every single one within a few days. Good luck.
