# MURPHY

**Understand any codebase before writing your first line of code.**

MURPHY is an AI-powered workspace for developers and open-source contributors who need to get up to speed on an unfamiliar repository quickly. Drop in a `.ZIP`, point to a local folder, or paste a public GitHub URL — MURPHY indexes the source code, maps how the files connect, extracts setup commands, and answers questions with exact line-number citations.

![MURPHY blueprint intro to CRT console](docs/assets/intro.gif)

---

## The Problem

Jumping into a new repository usually means hours of guesswork:
- Reading dozens of files just to trace how a single request or feature flows.
- Hunting through `README`, `package.json`, `Makefile`, and CI files to figure out how to run and test the project.
- Guessing which files are affected by a bug report or pull request — and hoping you didn't miss an edge case or test.

Generic AI chat tools don't solve this well on their own: they hallucinate file paths, lose track of exact lines, and miss the broader structure of the project.

## How MURPHY Works

MURPHY breaks codebase exploration into three steps:

1. **Ingest & Parse** — Scans your repository (skipping noise like `node_modules`, lockfiles, minified bundles, and oversized vendored files) and parses source code into chunks that preserve **exact 1-based line ranges**.
2. **Map & Index** — Builds two things in parallel:
   - A **hybrid search index** combining keyword matching (BM25) with semantic similarity (FAISS) so both exact symbol lookups *and* conceptual questions ("how does auth work?") find the right code.
   - A **static dependency graph** tracing imports and symbols across Python, JavaScript/TypeScript, C/C++, Go, Rust, and Java — with zero LLM calls required.
3. **Explore & Contribute** — Opens everything inside one workspace where every answer streams live and links back to the actual source lines.

---

## What You Can Do

### Ask questions backed by real code
Chat with the repository over live streaming responses. Every answer cites the specific files and line ranges it came from — click a citation to open the file right at those lines. You can also drag any file from the collapsible IDE-style **Explorer** directly into your message when you want to focus on specific code.

![MURPHY Chat and IDE Explorer workspace](docs/assets/workspace-chat.png)

### See how the whole repo connects
Open the **Flow Diagram** tab for a layered, interactive map of the project's modules and imports. Pan and pinch-zoom smoothly, click any module to highlight its **1-hop / 2-hop blast radius** (what depends on it and what it depends on), and export the graph as **SVG** or **2× PNG**.

![MURPHY interactive architecture flow diagram](docs/assets/workspace-flow.png)

### Onboard without burning tokens
The **Onboarding** tab inspects your repository's README, manifests, and CI workflows statically — no LLM call needed — and gives you copy-ready setup, run, test, and lint commands that you can download as Markdown.

![MURPHY zero-LLM onboarding pack](docs/assets/workspace-onboarding.png)

### Four layers, zero black boxes
Scroll through the home page to unfold the entire architecture from an assembled hardware unit into its four transparent layers — ingestion, hybrid parser/index, streaming RAG engine, and React UI.

![MURPHY assembled to exploded stack anatomy](docs/assets/anatomy-unfold.gif)

### Plan fixes & review PRs
- **Issue Plan** — Paste a public GitHub issue URL or bug description to pinpoint relevant files, detect related tests, and generate a concrete step-by-step fix checklist.
- **PR Review** — Paste a public GitHub PR URL or `git diff` to get a summary of changes, potential edge-case risks, and missing test coverage warnings grounded in the indexed repo.

### Pick up where you left off
Indexed sessions are persisted on disk so you don't have to re-index the same repository every time you restart the server. Don't have a repo handy? Load the built-in sample project in one click.

---

## Key Design Decisions

Rather than stacking buzzwords, each piece of the stack solves a specific problem:

- **BM25 + FAISS (Hybrid Retrieval):** Vector search alone struggles with exact function names, error codes, and config keys; keyword search alone misses conceptual questions. Fusing both with Reciprocal Rank Fusion handles both cleanly.
- **Local Embeddings by Default:** Uses `all-MiniLM-L6-v2` on CPU out of the box so indexing works without paying for embedding API calls (you can switch to Gemini embeddings in `.env` anytime).
- **Static Analysis Where Possible:** Dependency graphs and onboarding commands are parsed deterministically without an LLM — making them fast, reproducible, and free to run.
- **Strict Grounding & Streaming:** Prompts require line-range citations from retrieved snippets, and responses stream over Server-Sent Events (SSE) so answers feel immediate.

---

## Getting Started

**Requirements:** Python 3.10+ (3.12 recommended), Node.js 20+, `git`, and a [Google Gemini API key](https://aistudio.google.com/apikey).

```bash
git clone https://github.com/10-TUX/MURPHY.git
cd MURPHY
cp .env.example .env
# Add your GOOGLE_API_KEY in .env
```

**Start the backend:**

```bash
python -m venv venv
# Windows PowerShell: .\venv\Scripts\Activate.ps1
# macOS / Linux:      source venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```

**Start the frontend:**

```bash
npm --prefix frontend install
npm --prefix frontend run dev
```

Open **http://localhost:5173/** to use MURPHY, or **http://localhost:8000/docs** for the interactive API reference.

> **Prefer Docker?** Run `docker compose up --build` to start both services with persistent `vectorstore/` and `uploads/` mounts.
>
> **Configuration:** All optional settings (model, temperature, embedding provider, retrieval depth, persistence) are documented in [.env.example](.env.example).

---

## Development & Contributing

```bash
pytest -q                                                # Backend tests
npm --prefix frontend run build && npm --prefix frontend run lint
```

GitHub Actions runs both checks on every push and pull request to `main`. See [CONTRIBUTING.md](CONTRIBUTING.md) if you'd like to help out.

## License

Currently provided for educational and portfolio purposes.
