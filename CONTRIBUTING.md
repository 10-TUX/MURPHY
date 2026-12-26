# Contributing to MURPHY

Thanks for helping improve **MURPHY**! Contributions of all sizes—bug fixes, language parsers, UI refinements, and docs—are welcome.

## Local Setup

1. **Fork & clone** the repository, then copy the environment template:
   ```bash
   cp .env.example .env
   ```
   Add your `GOOGLE_API_KEY` inside `.env`.

2. **Backend (FastAPI + LangChain + FAISS)**:
   ```bash
   python -m venv venv
   source venv/bin/activate   # Windows PowerShell: .\venv\Scripts\Activate.ps1
   pip install -r requirements.txt
   uvicorn main:app --host 127.0.0.1 --port 8000 --reload
   ```

3. **Frontend (React 19 + TypeScript + Vite)**:
   ```bash
   npm --prefix frontend install
   npm --prefix frontend run dev
   ```

4. **Optional Docker run**:
   ```bash
   docker compose up --build
   ```

## Before Opening a Pull Request

- Run the backend test suite: `pytest -q`
- Build & lint the frontend: `npm --prefix frontend run build && npm --prefix frontend run lint`
- Create a focused feature branch (`feat/...`, `fix/...`, `docs/...`) and use concise conventional commit messages.
- Include tests for new backend services, parsers, or API endpoints.
- Never commit `.env`, API keys, `vectorstore/`, or `uploads/`.

## Good First Areas

- Adding import/symbol parsers for more languages in `app/services/architecture_service.py`
- Improving onboarding manifest detection in `app/services/onboarding_service.py`
- Expanding code-retrieval & citation evaluations in `tests/`
