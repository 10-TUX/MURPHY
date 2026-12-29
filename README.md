# MURPHY — AI Codebase Assistant

> Understand, map, and contribute to unfamiliar repositories using hybrid RAG, live streaming citations, static architecture graphs, and open-source contributor tooling.

---

## Features

| Area | What it does |
| --- | --- |
| **Repository Intake** | Ingest a `.ZIP` archive, local directory path, shallow-cloned public GitHub URL, or the built-in one-click demo repository. Skips lockfiles, minified bundles, and files over 512 KB for fast indexing. |
| **Chat (`CHAT`)** | Hybrid **BM25 + FAISS** retrieval fused with Reciprocal Rank Fusion (RRF), **SSE token streaming**, strict 1-based line-range citations, and per-session conversation history. |
| **IDE Explorer (`EXPLORER`)** | VS Code-style collapsible file tree with syntax-highlighted source preview drawer, citation line highlighting, and **drag-and-drop file attachments** into chat. |
| **Flow Diagram (`FLOW DIAGRAM`)** | Static dependency graph supporting **Python, JS/TS, C/C++, Go, Rust, and Java**, with smooth wheel-to-pan & pinch-to-zoom, **1-hop / 2-hop blast-radius highlighting**, and **SVG / 2× PNG export**. |
| **Onboarding (`ONBOARDING`)** | Zero-LLM extractor that reads `README`, `package.json`, `Makefile`, `CMakeLists.txt`, and GitHub Actions workflows into setup, run, test, and lint commands — exportable as Markdown. |
| **Issue Planner (`ISSUE PLAN`)** | Paste a public GitHub issue URL or bug report to identify target files, related tests, and a grounded step-by-step PR checklist. |
| **PR Reviewer (`PR REVIEW`)** | Review a public GitHub PR URL or pasted `git diff` against the indexed repository, surfacing change summaries, edge-case risks, and missing test coverage. |
| **Persistent Sessions** | Disk-backed session registry (`vectorstore/sessions/registry.json`) that restores indexed workspaces across server restarts and cleans up on delete. |
| **Mobile-Ready UI** | Responsive layout with `100dvh`, safe-area insets, touch pinch-zoom diagrams, and a slide-over `EXPLORER` drawer. |

---

## Architecture

```text
  Home Console (React 19 + Vite)          Workspace Tabs
  ┌──────────────────────────────┐        ┌────────────────────────────────────────┐
  │ .ZIP / Local Path / GitHub   │───────▶│ CHAT · FLOW DIAGRAM · ONBOARDING       │
  │ Demo Repo / Saved Sessions   │        │ ISSUE PLAN · PR REVIEW · EXPLORER      │
  └──────────────┬───────────────┘        └───────────────────┬────────────────────┘
                 │                                            │ REST + SSE
                 ▼                                            ▼
  FastAPI Backend (main.py)
  ├── /api/repo/upload · /api/repo/demo     → Repository scanner, filtering & shallow git clone
  ├── Parsing & Chunking                    → Python AST + generic parser (line-span preserving)
  ├── Indexing & Retrieval                  → FAISS vector store + BM25 index (RRF hybrid search)
  ├── /api/query · /api/query/stream        → Repository overview + grounded Gemini SSE streaming
  ├── /api/architecture                     → 6-language import/symbol graph & layer layout
  ├── /api/onboarding                       → Zero-LLM setup / run / test / lint extractor
  ├── /api/issue-plan · /api/pr-review      → Contributor issue planning & diff review
  └── /api/files · /api/history · /api/sessions · /api/status
```

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| **Backend** | Python 3.12+, FastAPI, Uvicorn, Pydantic Settings |
| **AI & RAG** | LangChain, Google Gemini (`gemini-3.5-flash-lite`), pure-Python BM25 + RRF |
| **Embeddings & Vector Store** | HuggingFace `sentence-transformers/all-MiniLM-L6-v2` (local CPU default) or Gemini Embeddings, FAISS CPU |
| **Frontend** | React 19, TypeScript, Vite 8, React Router, Lucide Icons, Prism syntax highlighting |
| **Testing & CI** | Pytest (169 collected tests), ESLint, TypeScript (`tsc -b`), GitHub Actions |
| **Deployment** | Docker & Docker Compose |

---

## Quick Start

### Prerequisites

- Python **3.10+** (3.12 recommended; matches `Dockerfile`)
- Node.js **20+** & npm
- `git` (for shallow-cloning public GitHub URLs)
- A [Google Gemini API key](https://aistudio.google.com/apikey)

### 1. Clone & configure environment

```bash
git clone https://github.com/10-TUX/MURPHY.git
cd MURPHY
cp .env.example .env
# Edit .env and set GOOGLE_API_KEY
```

### 2. Run the backend (FastAPI)

```bash
python -m venv venv
# Windows PowerShell: .\venv\Scripts\Activate.ps1
# macOS / Linux:      source venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```

Interactive OpenAPI docs: **http://localhost:8000/docs**

### 3. Run the frontend (React + Vite)

```bash
npm --prefix frontend install
npm --prefix frontend run dev
```

App UI: **http://localhost:5173/**

> **Testing on your phone (same Wi-Fi):** run both servers with `--host 0.0.0.0` (e.g. `npm --prefix frontend run dev -- --host 0.0.0.0`) and open `http://<YOUR_LAN_IP>:5173/`. The frontend automatically targets port `8000` on the same hostname unless `VITE_API_BASE_URL` is set.

### Optional: Docker Compose

```bash
docker compose up --build
```

Starts the backend on **http://localhost:8000** and the built frontend on **http://localhost:5173**, persisting `vectorstore/` and `uploads/` via bind mounts.

---

## API Overview

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/` | Health check |
| `POST` | `/api/repo/upload` | Ingest a `.ZIP`, local directory path, or public GitHub URL |
| `POST` | `/api/repo/demo` | Load the built-in sample repository |
| `GET` | `/api/status` | Check indexing status for a session |
| `GET` | `/api/sessions` | List available & persisted sessions |
| `DELETE` | `/api/session` | Delete a session and its stored files/index |
| `GET` | `/api/files` | List indexed files for a session |
| `GET` | `/api/file` | Read source contents of a single indexed file |
| `POST` | `/api/query` | Ask a question (non-streaming JSON response) |
| `POST` | `/api/query/stream` | Ask a question (SSE token streaming) |
| `GET` | `/api/history` | Retrieve session conversation history |
| `GET` | `/api/architecture` | Generate layered dependency flow graph |
| `GET` | `/api/onboarding` | Extract setup, run, test, and lint commands |
| `POST` | `/api/issue-plan` | Generate a fix checklist from an issue URL or text |
| `POST` | `/api/pr-review` | Review a GitHub PR URL or pasted git diff |

---

## Environment Variables

See [.env.example](.env.example) for the complete template:

- `GOOGLE_API_KEY` — required for Gemini chat (and Gemini embeddings if enabled)
- `GEMINI_MODEL` — defaults to `gemini-3.5-flash-lite`
- `GEMINI_TEMPERATURE` — defaults to `0.2`
- `EMBEDDING_PROVIDER` — `huggingface` (free local CPU default) or `gemini`
- `HUGGINGFACE_EMBEDDING_MODEL` — defaults to `sentence-transformers/all-MiniLM-L6-v2`
- `RAG_TOP_K` / `RAG_BROAD_TOP_K` — defaults to `8` / `14`
- `PERSIST_SESSIONS` — defaults to `true` (`vectorstore/sessions/registry.json`)
- `VECTORSTORE_PATH` / `UPLOAD_DIR` / `MAX_UPLOAD_SIZE_MB`

---

## Project Structure

```text
MURPHY/
├── main.py                      # FastAPI entry point & lifespan session restore
├── requirements.txt             # Python dependencies
├── Dockerfile                   # Backend container image (python:3.12-slim + git)
├── docker-compose.yml           # Local full-stack Docker setup
├── .env.example                 # Environment variable template
├── .github/workflows/ci.yml     # CI checks (pytest + frontend build/lint)
├── app/
│   ├── api/                     # Route handlers (repo, query, architecture, onboarding, PR/issue, sessions)
│   ├── core/                    # Config & Pydantic settings
│   ├── models/                  # Request/response schemas & data models
│   ├── services/                # Ingestion, AST/generic parsing, chunking, BM25+FAISS RAG, graph & OSS services
│   └── utils/                   # Shared helpers
├── frontend/                    # React 19 + TypeScript + Vite application
│   └── src/
│       ├── components/          # Intro blueprint, CRT console, home scroll sections, workspace panels
│       ├── pages/               # HomePage & RepositoryPage
│       └── services/            # API client & SSE stream reader
├── prompts/                     # Grounded LLM prompt templates
├── tests/                       # Pytest test suite (169 collected tests)
├── docs/                        # Additional documentation
└── scripts/                     # Utility scripts
```

---

## Running Checks Locally

```bash
# Backend tests
pytest -q

# Frontend type-check, build, and lint
npm --prefix frontend run build
npm --prefix frontend run lint
```

GitHub Actions (`.github/workflows/ci.yml`) runs both suites automatically on pushes and pull requests to `main`.

---

## Contributing

Contributions are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md) for local setup, PR checklist, and good first areas.

## License

This project is currently provided for educational and portfolio purposes.
