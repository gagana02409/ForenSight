# ForenSight

**ForenSight** is a local digital forensics investigation workspace designed to help investigators organize cases, manage digital evidence, review forensic findings, and produce investigation reports.

The project combines a React and TypeScript frontend with an Express and TypeScript API, PostgreSQL, Prisma, and an optional local AI assistant powered by Ollama.

## Features

- **Investigation management** — create and manage forensic investigations.
- **Evidence management** — upload and organize evidence associated with an investigation.
- **Evidence integrity** — calculate and verify SHA-256 hashes and record integrity-related audit events.
- **Evidence prioritization** — apply rule-based suggested priorities and allow investigators to add or remove manual priority overrides.
- **Interactive timeline** — review investigation activity, audit events, and imported Autopsy findings.
- **Autopsy CSV import** — import supported CSV findings, review import history, and retain finding metadata.
- **Audit trail** — record important investigation and evidence actions.
- **PDF reports** — generate investigation reports containing relevant investigation, evidence, findings, and audit information.
- **Local AI assistant** — ask questions about investigation records using a locally running Ollama model.

> **Important:** Suggested evidence priorities are rule-based triage aids, not machine-learning conclusions. AI-generated text is an assistant-generated interpretation and must be independently checked. The database-backed facts and original evidence should be treated as the authoritative sources.

## Technology stack

| Area | Technologies |
|---|---|
| Frontend | React, Vite, TypeScript |
| Backend | Node.js, Express, TypeScript |
| Database | PostgreSQL |
| ORM | Prisma |
| Forensic integration | Autopsy CSV findings import |
| Evidence integrity | SHA-256 |
| Local AI | Ollama with `qwen2.5:1.5b` |

## Project structure

```text
ForenSight/
├── apps/
│   ├── api/       # Express API, Prisma schema and migrations
│   └── web/       # React + Vite frontend
├── .gitignore
└── README.md
```

## Prerequisites

Install the following before running the application:

- Node.js and npm
- PostgreSQL
- Git
- Ollama (optional; required only for the local AI assistant)

The project was developed and tested on Windows using PowerShell.

## Local setup

### 1. Clone the repository

```powershell
git clone <YOUR-GITHUB-REPOSITORY-URL>
cd ForenSight
```

Replace the placeholder URL with the repository URL from GitHub.

### 2. Configure PostgreSQL

Create a PostgreSQL database for the application, for example:

```sql
CREATE DATABASE forensight;
```

Configure the API's environment file with the connection string expected by Prisma. The usual Prisma PostgreSQL format is:

```env
DATABASE_URL="postgresql://USERNAME:PASSWORD@localhost:5432/forensight?schema=public"
```

Replace `USERNAME` and `PASSWORD` with your local PostgreSQL credentials. Do not commit real credentials or `.env` files.

### 3. Install and configure the API

Open PowerShell in the API folder:

```powershell
cd apps/api
npm install
```

Create `apps/api/.env` and configure `DATABASE_URL` as described above. If you want to use the local AI assistant, also configure:

```env
OLLAMA_URL="http://localhost:11434"
OLLAMA_MODEL="qwen2.5:1.5b"
```

Apply the Prisma migrations:

```powershell
npx prisma migrate deploy
```

Generate the Prisma client if needed:

```powershell
npx prisma generate
```

Build the API:

```powershell
npm run build
```

Start the API in development mode:

```powershell
npm run dev
```

The API is configured to run locally on port `4000`. Its health endpoint is:

```text
http://localhost:4000/api/v1/health
```

### 4. Install and run the frontend

Open a **second** PowerShell terminal. From the repository root, run:

```powershell
cd apps/web
npm install
```

Create `apps/web/.env` with the API URL:

```env
VITE_API_URL=http://localhost:4000/api/v1
```

Start the frontend:

```powershell
npm run dev
```

Vite will display the local frontend URL in the terminal (commonly `http://localhost:5173`).

Keep both the API and frontend terminals running while using the application.

## Optional: Set up the local AI assistant

1. Install [Ollama](https://ollama.com/).
2. Open PowerShell and download the model:

   ```powershell
   ollama pull qwen2.5:1.5b
   ```

3. Ensure Ollama is running locally.
4. Set `OLLAMA_URL` and `OLLAMA_MODEL` in `apps/api/.env` as shown above.
5. Restart the API.

The AI assistant uses locally hosted Ollama inference. Model output can be inaccurate; verify any interpretation against the underlying investigation records and evidence.

## Autopsy findings

ForenSight supports importing forensic findings from CSV exports in the format accepted by its Autopsy import workflow.

- Export findings from Autopsy as a CSV file.
- Open the relevant investigation in ForenSight.
- Use the Autopsy Import section to select and import the CSV.
- Review the import result and findings in the application.

Import only data you are authorized to examine. Keep original forensic images and evidence files in secure storage; do not add them to the Git repository.

## Development checks

Run these commands from the relevant application folder.

API TypeScript check:

```powershell
cd apps/api
npx tsc --noEmit
```

API production build:

```powershell
cd apps/api
npm run build
```

Frontend TypeScript check:

```powershell
cd apps/web
npx tsc --noEmit
```

Frontend production build:

```powershell
cd apps/web
npm run build
```

## Security and evidence-handling notes

- Never commit passwords, API keys, database credentials, or `.env` files.
- Do not commit forensic disk images, raw evidence, private case files, or other sensitive investigation material.
- Preserve original evidence and follow your organization's evidence-handling and chain-of-custody procedures.
- A matching hash supports integrity verification; it does not by itself establish the authenticity or meaning of evidence.
- Review AI-generated content before relying on it in an investigation or report.

## Project status

ForenSight is an educational and development project. It is intended as an investigation-workspace prototype and should not be treated as a certified forensic tool or as a replacement for validated forensic procedures.

## License

No license has been specified yet. All rights are reserved by default unless a license is added to this repository.
