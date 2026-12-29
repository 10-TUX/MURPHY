<div align="center">

<h1>MURPHY</h1>

<p><strong>Understand any codebase before writing your first line of code.</strong></p>

<p>
  An AI workspace for developers and open-source contributors.<br>
  Drop in a <code>.ZIP</code>, point to a local folder, or paste a public GitHub URL —<br>
  MURPHY indexes the code, maps dependencies, extracts setup commands, and answers with exact line citations.
</p>

<p>
  <a href="https://github.com/10-TUX/MURPHY/actions/workflows/ci.yml">
    <img src="https://github.com/10-TUX/MURPHY/actions/workflows/ci.yml/badge.svg" alt="CI Status">
  </a>
</p>

<p>
  <a href="#how-it-works">How It Works</a> &nbsp;·&nbsp;
  <a href="#inside-the-workspace">Workspace</a> &nbsp;·&nbsp;
  <a href="#design-decisions">Design Decisions</a> &nbsp;·&nbsp;
  <a href="#getting-started">Getting Started</a> &nbsp;·&nbsp;
  <a href="CONTRIBUTING.md">Contributing</a>
</p>

<br>

<img src="docs/assets/intro.gif" alt="MURPHY blueprint intro to CRT console" width="94%">

<br>
<sub>Blueprint wireframe intro tuning into the dead-front repository console.</sub>

</div>

<br>

---

## Why MURPHY

Jumping into an unfamiliar repository usually means hours of guesswork before you can make a single safe change:

- Tracing dozens of files just to understand how one request or feature moves through the codebase.
- Hunting through `README`, `package.json`, `Makefile`, and CI workflows to learn how to run and test locally.
- Guessing which modules or tests are affected by an issue or pull request.

General-purpose AI chat tools help, but on their own they frequently invent file paths, lose track of exact lines, and miss how modules connect as a whole. MURPHY pairs deterministic code analysis with grounded retrieval so every answer stays tied to real source code.

<br>

---

## How It Works

MURPHY turns a raw repository into an explorable workspace in three steps:

1. **Ingest & Parse**  
   Scans your repository — automatically skipping noise like `node_modules`, lockfiles, minified bundles, runtime data (`uploads/`, `vectorstore/`), and oversized vendored files — then splits source files into chunks preserving **exact 1-based line ranges**.

2. **Map & Index**  
   Builds two complementary representations side by side:
   - A **hybrid search index** combining keyword matching (BM25) with semantic vectors (FAISS), so both exact symbol lookups and conceptual questions find the right code.
   - A **static dependency graph** parsing imports and symbols across Python, JavaScript/TypeScript, C/C++, Go, Rust, and Java — with zero LLM calls required.

3. **Explore & Contribute**  
   Serves everything inside one workspace where answers stream live over Server-Sent Events (SSE) and link straight back to the source lines they came from.

<br>

---

## Inside the Workspace

### Grounded Chat & IDE Explorer

Ask questions in plain English and watch answers stream token by token with clickable file-and-line citations. Drag any file from the collapsible **Explorer** tree directly into the prompt bar to focus the response on specific code.

<p align="center">
  <img src="docs/assets/workspace-chat.png" alt="MURPHY Chat and IDE Explorer workspace" width="94%">
  <br>
  <sub><b>CHAT</b> terminal paired with the collapsible, drag-and-drop <b>EXPLORER</b> tree.</sub>
</p>

<br>

### Interactive Flow Diagram

Explore a layered map of every module and import relationship across six languages. Pan with the scroll wheel, pinch to zoom, click any node to inspect its **1-hop / 2-hop blast radius**, and export crisp **SVG** or **2× PNG** diagrams.

<p align="center">
  <img src="docs/assets/workspace-flow.png" alt="MURPHY interactive architecture flow diagram" width="94%">
  <br>
  <sub>Static dependency & layer graph with live upstream/downstream impact highlighting.</sub>
</p>

<br>

### Zero-LLM Onboarding Pack

Before spending a single API token, **Onboarding** inspects the repository's README, manifests, and CI workflows to produce copy-ready setup, run, test, and lint commands — downloadable as Markdown.

<p align="center">
  <img src="docs/assets/workspace-onboarding.png" alt="MURPHY zero-LLM onboarding pack" width="94%">
  <br>
  <sub>Deterministic quickstart commands, tech stack badges, starter files, and contribution notes.</sub>
</p>

<br>

### Issue Planning & PR Review

- **Issue Plan** — Paste a public GitHub issue URL or bug description to surface relevant files, detect related tests, and draft a grounded step-by-step fix checklist.
- **PR Review** — Paste a public GitHub PR URL or `git diff` to review what changed, spot potential edge-case risks, and flag missing test coverage.
- **Persistent Sessions** — Indexed workspaces persist on disk across restarts, so you never have to re-index the same repository twice.

<br>

### Four Layers, Zero Black Boxes

<p align="center">
  <img src="docs/assets/anatomy-unfold.gif" alt="MURPHY assembled to exploded stack anatomy" width="94%">
  <br>
  <sub>Scroll-driven teardown: ingestion, hybrid parser & index, streaming RAG engine, and React UI.</sub>
</p>

<br>

---

## Design Decisions

Every component in MURPHY exists to solve a concrete problem:

| Choice | Why |
| --- | --- |
| **BM25 + FAISS (RRF)** | Vector search alone struggles with exact symbol names and config keys; keyword search alone misses conceptual questions. Fusing both handles both reliably. |
| **Local MiniLM Embeddings** | Runs `all-MiniLM-L6-v2` on CPU by default so indexing works free without embedding API bills. Gemini embeddings remain one flag away in `.env`. |
| **Static Graph & Onboarding** | Dependency maps and setup commands are parsed deterministically without an LLM — faster, reproducible, and free to run. |
| **Strict Citations + SSE** | Prompt templates enforce exact line-range citations from retrieved chunks, streamed over SSE so answers start appearing immediately. |

<br>

---

## Getting Started

**Prerequisites:** Python 3.10+ (3.12 recommended), Node.js 20+, `git`, and a [Google Gemini API key](https://aistudio.google.com/apikey).

### 1. Clone & configure

```bash
git clone https://github.com/10-TUX/MURPHY.git
cd MURPHY
cp .env.example .env
# Add your GOOGLE_API_KEY inside .env
```

### 2. Start the backend

```bash
python -m venv venv
# Windows PowerShell: .\venv\Scripts\Activate.ps1
# macOS / Linux:      source venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```

### 3. Start the frontend

```bash
npm --prefix frontend install
npm --prefix frontend run dev
```

Open **http://localhost:5173/** to launch MURPHY, or **http://localhost:8000/docs** for the interactive API docs.

<details>
<summary><strong>Optional: Run with Docker Compose</strong></summary>

<br>

```bash
docker compose up --build
```

Starts both services with persistent `vectorstore/` and `uploads/` mounts. Optional settings (model, temperature, embedding provider, retrieval depth, persistence) are documented in [`.env.example`](.env.example).

</details>

<br>

---

## Development & Contributing

```bash
pytest -q
npm --prefix frontend run build && npm --prefix frontend run lint
```

GitHub Actions runs both suites on every push and pull request to `main`.  
Read [CONTRIBUTING.md](CONTRIBUTING.md) for local setup notes, PR guidelines, and good first areas.

<br>

<div align="center">
  <sub>Released under the <a href="LICENSE">MIT License</a>.</sub>
</div>
