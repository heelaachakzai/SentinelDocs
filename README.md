# SentinelDocs — Secure Document Management System

CS3002 Information Security | FAST-NUCES Chiniot–Faisalabad Campus

A local-first document workspace built with React, FastAPI and PostgreSQL. Files are encrypted on the server with AES-256-GCM. Authentication uses Argon2id password hashes and HTTP-only session cookies. Document owners control sharing; viewer access is read-only and editor access includes replacing document contents. Security events are recorded in a keyed HMAC audit chain.

## Requirements

- Windows 10/11 with PowerShell
- Python 3.11–3.13 installed and available as `python`
- Node.js LTS and npm
- PostgreSQL running locally on port 5432, plus pgAdmin (optional)
- An **empty** PostgreSQL database, preferably `sdms_fresh`, and a login with privileges to create tables in its `public` schema

## First-time installation

1. Extract the ZIP. Open **the folder containing `SETUP_WINDOWS.ps1`** in VS Code. Do not open the parent ZIP/extraction folder.
2. In pgAdmin, create a PostgreSQL database named `sdms_fresh` and a user `sdms_user` with a password. Set the database owner to `sdms_user` or grant it `USAGE, CREATE` on the `public` schema. If your existing `sdms_fresh` already contains the application's tables, reuse it; don't recreate it.
3. In the VS Code terminal, run:

   ```powershell
   powershell -ExecutionPolicy Bypass -File .\SETUP_WINDOWS.ps1
   ```

4. When prompted, enter **database name** `sdms_fresh`, **username** `sdms_user`, and your PostgreSQL user's password. The setup creates `backend/.env` with two randomly generated encryption/audit keys, creates a Python virtual environment, installs Python/npm packages, and checks database connectivity. It **does not overwrite** an existing `.env`.
5. If the connection check fails, inspect `backend/.env` **locally** for correct `DATABASE_URL`. Never send the contents of this file to anyone. If your password contains special URL characters, it must be URL encoded (setup does this for you).

## Start the application (every time)

**Terminal 1 — backend:**

```powershell
powershell -ExecutionPolicy Bypass -File .\START_BACKEND.ps1
```

Wait for `Application startup complete.` Backend: http://127.0.0.1:8000/docs

**Terminal 2 — frontend:**

```powershell
powershell -ExecutionPolicy Bypass -File .\START_FRONTEND.ps1
```

Wait for Vite to report ready. Open http://localhost:5173

Both commands must run from the project root containing the `.ps1` files. If PowerShell reports the file is missing, run `Get-ChildItem` to find the actual extracted project folder. Stop servers with `Ctrl+C`.

## Moving from an earlier version

- Stop both old servers before launching this version (ports 8000 and 5173).
- Copy `backend/.env` from the old project **only if** you want to keep the same database and keys. Never replace existing keys for encrypted documents.
- If retaining existing documents, also copy `backend/private_storage/` (includes encrypted files **and audit receipts**) from the old project to the same path in the new project.
- Back up the PostgreSQL database before migrating. `create_all` is for a local prototype, **not** a schema migration tool.
- Do not commit `.env`, `private_storage`, or `.venv` to GitHub.

## Normal workflow

1. Register a test account with a password of at least 12 characters; then sign in.
2. Upload a small PDF or TXT file. The backend encrypts the file before writing it to `backend/private_storage/documents/`.
3. Open **Encryption details**, choose the document and select **Inspect real ciphertext**. The preview is a short hexadecimal excerpt from the stored ciphertext, not a fabricated example. Click **Verify integrity** to authenticate the ciphertext, or download the decrypted file.
4. Create a second account in a separate/incognito browser. From the first account, share a file as `viewer` or `editor`. Viewer can download/verify. Editor can also replace content (circular-arrow action); only the owner can share, revoke or delete.
5. Open **Activity log** and use **Verify audit chain** to check recorded event integrity.

## Security testing — seven required scenarios

Perform these **only with local test accounts and dummy files**. Record threat, asset, steps, expected/actual behavior, screenshot, and limitation for each.

| Scenario | Procedure | Expected result |
|---|---|---|
| Unauthorized access | User A uploads a private file. User B requests its download API URL. | HTTP 403; no plaintext returned |
| Identifier manipulation | While authenticated as B, change a document ID in a download URL to A's ID. | HTTP 403; backend checks document permission |
| Storage exposure | Inspect the raw bytes under `backend/private_storage/documents/`. | Ciphertext is not the original PDF; storage alone doesn't contain plaintext |
| Document modification | **Back up** a test ciphertext file, flip one byte, run Verify integrity/download, then restore backup. | Integrity check fails; download is rejected |
| Privilege misuse | Share a file to B as viewer; attempt a `PUT /documents/{id}/content` or `DELETE /documents/{id}` as B. | HTTP 403; no change |
| Revocation | Share with B, confirm download, revoke, retry B's download. | Future downloads denied; already downloaded copies remain |
| Audit tampering | Back up DB and `audit_receipts.jsonl`; change a test event `detail` in pgAdmin, then use Activity log → Verify audit chain. | Verification reports chain failure. Restore backups afterward. |

Use browser DevTools → Network for request/response evidence, or FastAPI Swagger (`/docs`) with a logged-in browser. If Swagger uses a different host from the login origin, cookie authentication may not carry over; use the same `localhost` host as the frontend or browser DevTools.

### Sample SQL (read-only)

```sql
SELECT id, email, role FROM users ORDER BY created_at DESC;
SELECT id, filename, owner_id, size FROM documents ORDER BY created_at DESC;
SELECT id, action, actor_id, document_id, detail FROM audit_events ORDER BY id DESC LIMIT 30;
```

### Controlled audit tampering (test database only)

Back up first. Select a specific test event ID, then in pgAdmin run:

```sql
UPDATE audit_events SET detail='MODIFIED FOR CONTROLLED TEST' WHERE id=YOUR_TEST_EVENT_ID;
```

Verify in the app; restore the original database from backup afterward. Never tamper with real user data.

## Design decisions and limitations

1. **Storage:** ciphertext stored separately on disk; filename, ownership, nonces and wrapped keys in PostgreSQL. Metadata may be exposed by database compromise.
2. **Cryptography:** per-document random AES-256-GCM data key; wrapped with AES-256-GCM master key. Nonces are random 96-bit values; document ID is authenticated associated data. Server controls keys, so server compromise can expose plaintext.
3. **Identity and access:** Argon2id password hashes, HTTP-only SameSite cookies, server-side owner/viewer/editor permissions. Session theft remains a risk; local HTTP is for development only.
4. **Sharing:** explicit per-document grants to registered users, checked on each request; revocation affects future access but cannot erase prior downloads.
5. **Audit:** HMAC-SHA256 chained database events and separate local receipt file. Tampering can be detected while keys and receipts remain trusted. A privileged attacker able to delete both DB and receipts or steal the HMAC key can undermine this prototype. Production needs external immutable logging.

This is a **course prototype**, not a production-hardened security service. Additional production work includes HTTPS, CSRF defense beyond SameSite/origin checks, rate limiting, malware scanning, migrations, secure backup/recovery, robust transaction/outbox processing for audit receipts, and external key management. An administrator can inspect audit events but is **not** automatically granted document decryption access by the API.

## Report and submission checklist

Prepare architecture and data-flow diagram, threat model, database/storage design, cryptographic/key lifecycle design, permission matrix, seven test case results with screenshots, and five design decision records. Cite external libraries and references. Include GitHub repository, screenshots and non-sensitive test data. Submit a `.docx` report with the university-specified roll-number filename plus a ZIP containing this source and README. Deadline: **29 November 2026**.

## Project structure

```text
SentinelDocs_Final_Project/
  SETUP_WINDOWS.ps1
  START_BACKEND.ps1
  START_FRONTEND.ps1
  README.md
  backend/
    .env.example
    requirements.txt
    test_db.py
    app/
      routes/
      crypto.py
      audit.py
      models.py
  frontend/
    package.json
    index.html
    src/
      App.jsx
      style.css
```

## Open-source acknowledgements

FastAPI (https://fastapi.tiangolo.com/), SQLAlchemy (https://www.sqlalchemy.org/), cryptography / AESGCM (https://cryptography.io/), argon2-cffi (https://argon2-cffi.readthedocs.io/), React (https://react.dev/), Vite (https://vite.dev/), lucide-react (https://lucide.dev/), PostgreSQL (https://www.postgresql.org/). Consult OWASP ASVS and NIST SP 800-38D for security rationale.
