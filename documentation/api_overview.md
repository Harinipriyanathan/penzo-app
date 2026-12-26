# PAYNEST – API Endpoints Overview

Base URL: `http://127.0.0.1:8000/api`  
Interactive Swagger docs (when server is running): `http://127.0.0.1:8000/docs`

All endpoints except `/health`, `/auth/register`, `/auth/login`, and `/auth/recovery` require `Authorization: Bearer <session_token>`.

## Groups
- **Health**: `GET /health`
- **Auth**: `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`, `POST /auth/recovery`, `POST /auth/change-password`, `GET /auth/sessions`, `DELETE /auth/sessions/{id}`, `POST /auth/recovery-codes/regenerate`, `GET|POST /auth/passkeys`, `DELETE /auth/passkeys/{id}`
- **Dashboard**: `GET /dashboard/overview`
- **Salary**: `GET|POST /salary`, `GET|PUT|DELETE /salary/{id}`, `GET /salary/summary`
- **Income**: `GET|POST /income`, `GET|PUT|DELETE /income/{id}`, `GET /income/categories`, `GET /income/summary`
- **Expenses**: `GET|POST /expenses`, `GET|PUT|DELETE /expenses/{id}`, `GET|POST /expenses/categories`, `PUT /expenses/categories/{id}`, `GET /expenses/categories/{id}/details`, `GET /expenses/summary`
- **Transactions**: `GET|POST /transactions`, `GET|PUT|DELETE /transactions/{id}`, `GET /transactions/summary`, `POST /transactions/{id}/convert-to-expense`
- **Loans & EMI**: `GET|POST /loans`, `GET|PUT|DELETE /loans/{id}`, `GET /loans/categories`, `GET /loans/summary`, `GET|POST /emi`, `PUT|DELETE /emi/{id}`
- **Calendar & Notifications**: `GET|POST /calendar/events`, `PUT|DELETE /calendar/events/{id}`, `PUT /calendar/events/{id}/status`, `GET /calendar/notifications`, `PUT /calendar/notifications/{id}/read`, `PUT /calendar/notifications/read-all`, `POST /calendar/reminders/process`
- **Analytics & Reports**: `GET /reports/monthly`, `GET /reports/yearly`, `GET /reports/custom`, `GET /reports/export/csv`, `GET /reports/export/pdf`, `GET /analytics/expenses`, `GET /analytics/income`, `GET /analytics/savings`
- **Saving Goals**: `GET /savings/overview`, `GET|POST /savings/goals`, `PUT|DELETE /savings/goals/{id}`, `GET|POST /savings/entries`
- **Tracking**: `GET /tracking/overview`, `GET /tracking/six-month-summary`, `GET /tracking/monthly-comparison`, `GET|POST /tracking/targets`, `PUT|DELETE /tracking/targets/{id}`, `GET /tracking/suggestions`, `PUT /tracking/suggestions/{id}/status`, `GET /tracking/history`
- **Settings**: `GET|PUT /settings`, `GET|PUT /settings/profile`, `GET|PUT /settings/notifications`, `GET|POST|DELETE /settings/bank-accounts`, `GET|POST|DELETE /settings/cards`, `GET /settings/weekly-summary`, `GET /settings/backup`, `POST /settings/restore`
