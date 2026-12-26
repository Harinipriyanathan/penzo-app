# PAYNEST – Personal Salary & Finance Management System

PAYNEST is a full-stack Personal Salary and Finance Management web application built with:
- **Frontend**: React.js (Vite), JavaScript, CSS3, React Router DOM, Axios, Recharts, Lucide React, TanStack Query
- **Backend**: Python, FastAPI, SQLAlchemy ORM, Pydantic, Alembic, Uvicorn, APScheduler, ReportLab
- **Database**: MySQL (`paynest_db`)

No AI/ML features or paid external APIs are used anywhere in the application. All calculations, reports, suggestions, and reminders use deterministic, rule-based logic.

## Project Structure

```text
PAYNEST/
├── frontend/          # Independent Vite + React application
├── backend/           # Independent FastAPI application
├── database/          # SQL bootstrap scripts
├── documentation/     # Accounting rules and technical docs
└── README.md
```

## Quick Start (Windows PowerShell)

### 1. Database Setup
Ensure MySQL Server is running, then run [00_create_database.sql](database/00_create_database.sql) in MySQL Workbench or CLI:
```sql
CREATE DATABASE IF NOT EXISTS paynest_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
```

### 2. Backend Setup
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
# Edit .env with your MySQL credentials and a strong SECRET_KEY
uvicorn app.main:app --reload --port 8000
```
API docs: `http://localhost:8000/docs`  
Health check: `http://localhost:8000/api/health`

### 3. Frontend Setup
```powershell
cd frontend
npm install
Copy-Item .env.example .env
npm run dev
```
App URL: `http://localhost:5173`
