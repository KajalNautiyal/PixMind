# PixMind — Complete Windows Installation, Configuration & Run Guide

**Audit Date:** 2026-12-09  
**Target OS:** Windows 10/11 (PowerShell / Command Prompt)  
**Scope:** Instructions derived strictly from inspected workspace files (`backend/`, `frontend/`, `ai-service/`) and local environment observations.

> **Important Note on Verification:** In strict audit-only mode, live startup of all three services and end-to-end runtime requests were **not** executed so as to avoid touching the live MongoDB database or modifying project files. Verified local environment facts vs. standard run commands requiring confirmation are clearly marked below.

---

## 1. Prerequisites & Verified Local Environment

| Dependency | Verified Locally | Requirement / Notes |
|---|---|---|
| **Node.js** | `v25.6.0` (`node -v`) | Required for `backend/` and `frontend/`. Historical README lists `v18+`. |
| **npm** | `11.8.0` (`npm.cmd -v`) | **Windows PowerShell Note:** Running plain `npm` in PowerShell currently fails with `UnauthorizedAccess` (`npm.ps1 cannot be loaded because running scripts is disabled`). Use **`npm.cmd`** in PowerShell or use `cmd.exe`. |
| **Python** | `Python 3.14.7` (both `ai-service\venv\Scripts\python.exe` and system check; system `python` was blocked inside sandbox, whereas `venv` Python ran cleanly) | Used in `ai-service/`. |
| **MongoDB Atlas** | URI configured in `backend/.env` | Cloud MongoDB cluster with current IP allowed in MongoDB Atlas Network Access. |
| **Gmail SMTP App Password** | Configured in `backend/.env` | Needed for `forgot-password` / `reset-password` OTP emails (`utils/mailer.js`). *(Registration OTP is currently skipped in code).* |
| **Git** | Available locally | Workspace currently on branch `feature/ui-enhancements`. |

### Pre-Installed Local State Observed
- `backend/node_modules`: **Present** (`True`)
- `frontend/node_modules`: **Present** (`True`)
- `ai-service/venv`: **Present** (`True`) with `Flask 3.1.3`, `easyocr 1.7.2`, `insightface 2.1`, `onnxruntime 1.31.0`, `opencv-python-headless 5.0.0.93`, `torch 2.14.1`, `scikit-learn 1.9.1`, etc.
- `backend/.env`: **Present** (`True`)
- `frontend/.env`: **Absent** (`False`)
- `ai-service/.env`: **Absent** (`False`)

---

## 2. Environment Variables Reference

### Backend (`backend/.env` vs `backend/.env.example`)
Verified key names present in `backend/.env` (values intentionally never read/logged):

| Variable | Template Default / Example | Required | Purpose |
|---|---|---|---|
| `PORT` | `5000` | Optional (defaults `5000`) | Express server port (`backend/server.js`) |
| `NODE_ENV` | `development` | Recommended | Controls error detail inclusion in global error handler (`server.js` L70) |
| `MONGO_URI` | `mongodb+srv://<user>:<pass>@<cluster>.mongodb.net/pixmind?retryWrites=true&w=majority` | **Yes** | MongoDB Atlas connection string (`backend/config/db.js`) |
| `JWT_SECRET` | `<random-secure-string>` | **Yes** | Signs/verifies auth JWTs (`authController.js`, `middleware/auth.js`) |
| `JWT_EXPIRES_IN` | `7d` | **Yes** | Passed to `jwt.sign` (`authController.js` L97, L200) |
| `SMTP_HOST` | `smtp.gmail.com` | Yes (for reset OTP) | Nodemailer SMTP host (`utils/mailer.js`) |
| `SMTP_PORT` | `465` | Yes (for reset OTP) | SMTP SSL port (`secure: true`) |
| `SMTP_USER` | `<your_email@gmail.com>` | Yes (for reset OTP) | Gmail username |
| `SMTP_PASS` | `<gmail_app_password>` | Yes (for reset OTP) | 16-char Gmail App Password |
| `SMTP_FROM` | `PixMind AI <your_email@gmail.com>` | Yes (for reset OTP) | Email `From` header |
| `OTP_EXPIRY_MINUTES` | `10` | Optional (defaults `10`) | Password reset / OTP expiration window |
| `AI_SERVICE_URL` | `http://localhost:5001` *(missing from `.env.example`)* | Optional (defaults `http://localhost:5001`) | URL used by `privacyFaceController.js` L9 to reach Flask |

Safe `backend/.env` placeholder template:
```env
PORT=5000
NODE_ENV=development
MONGO_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/pixmind?retryWrites=true&w=majority
JWT_SECRET=replace_with_a_long_random_secret
JWT_EXPIRES_IN=7d
SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_USER=your_email@gmail.com
SMTP_PASS=your_16_char_gmail_app_password
SMTP_FROM=PixMind AI <your_email@gmail.com>
OTP_EXPIRY_MINUTES=10
AI_SERVICE_URL=http://localhost:5001
```

### AI Service (`ai-service/.env` — optional)
Currently absent; `ai-service/config.py` defaults cleanly if omitted:
```env
AI_PORT=5001
AI_DEBUG=True
```

### Frontend (`frontend/.env` — optional, CAUTION!)
Currently absent. **Do NOT blindly set `VITE_API_URL=http://localhost:5000/api/v1` without fixing the frontend URL bug first!**
- `frontend/src/services/api.js` expects `VITE_API_URL` to end with `/api/v1` (fallback: `http://localhost:5000/api/v1`).
- `Home.jsx`, `PhotoModal.jsx`, `PrivacyVault.jsx`, `TrashBin.jsx`, and `ReviewDuplicatesModal.jsx` expect `VITE_API_URL` to be the bare server origin (`http://localhost:5000`) because they build `${API_URL}${photo.url}` and `${API_URL}/api/v1/...`.
- Leaving `frontend/.env` unset lets **both** fallbacks work locally on `localhost:5000`.

---

## 3. Step-by-Step Installation (Fresh Machine / Teammate Setup)

### Step 1: Clone & Enter Repository
```powershell
git clone https://github.com/KajalNautiyal/PixMind.git
cd PixMind
```

### Step 2: Backend Setup
Working directory: `c:\Users\Admin\Desktop\PixMind\backend`
```powershell
cd c:\Users\Admin\Desktop\PixMind\backend
npm.cmd install
copy .env.example .env
# Edit .env and fill MONGO_URI, JWT_SECRET, SMTP_* credentials
```
*(Already installed in this workspace: `backend/node_modules` exists.)*

### Step 3: Python AI Service Setup
Working directory: `c:\Users\Admin\Desktop\PixMind\ai-service`
```powershell
cd c:\Users\Admin\Desktop\PixMind\ai-service
python -m venv venv
.\venv\Scripts\python.exe -m pip install -r requirements.txt
```
*(Already installed in this workspace: `ai-service/venv` exists.)*

> **AI Model Download Warning:** `EasyOCR` (`['en', 'hi']`, ~200MB+) and `InsightFace` (`buffalo_l`, ~300MB+) download pretrained model weights **on the first `/ai/privacy-scan` and `/ai/detect-faces` HTTP requests**, not at server startup. Ensure active internet connectivity and allow 1–5 minutes on the very first photo upload; note the backend's 30s (`privacy-scan`) / 60s (`detect-faces`) Axios timeout may trigger on first cold download.

### Step 4: Frontend Setup
Working directory: `c:\Users\Admin\Desktop\PixMind\frontend`
```powershell
cd c:\Users\Admin\Desktop\PixMind\frontend
npm.cmd install
```
*(Already installed in this workspace: `frontend/node_modules` exists.)*

---

## 4. Running the Application (Startup Order & Commands)

Open **3 separate terminal windows** in PowerShell (or Command Prompt). Recommended startup order: **AI Service -> Backend API -> Frontend**.

### Terminal 1 — Python AI Service (Port `5001`)
Working directory: `c:\Users\Admin\Desktop\PixMind\ai-service`
```powershell
cd c:\Users\Admin\Desktop\PixMind\ai-service
.\venv\Scripts\python.exe app.py
```
- **Expected output:** `[AI] PixMind AI Service starting on port 5001...`
- **Verify:** Open `http://localhost:5001/health` -> expected JSON `{ "status": "ok", "service": "PixMind AI Service", "version": "1.0.0" }`.

### Terminal 2 — Node.js Backend API (Port `5000`)
Working directory: `c:\Users\Admin\Desktop\PixMind\backend`
```powershell
cd c:\Users\Admin\Desktop\PixMind\backend
npm.cmd run dev
```
*(Or production start: `npm.cmd start` running `node server.js`)*
- **Expected output:**
  - `MongoDB Connected: <atlas-host>`
  - `PixMind API running on http://localhost:5000`
- **Verify:** Open `http://localhost:5000/api/v1/health` -> expected JSON with `"success": true, "message": "PixMind API is running 🚀"`.

### Terminal 3 — React Vite Frontend (Port `5173`)
Working directory: `c:\Users\Admin\Desktop\PixMind\frontend`
```powershell
cd c:\Users\Admin\Desktop\PixMind\frontend
npm.cmd run dev
```
- **Local App URL:** `http://localhost:5173`

---

## 5. Stopping & Restarting All Services

- **Stop:** Press `Ctrl + C` in each of the 3 terminal windows (confirm `Y` if prompted on batch job termination).
- **Verify ports freed (PowerShell):**
  ```powershell
  Get-NetTCPConnection -LocalPort 5000,5001,5173 -ErrorAction SilentlyContinue
  ```
- **Restart:** Re-run the three commands above in `ai-service` -> `backend` -> `frontend`.

---

## 6. Known Windows Issues, Blockers & Troubleshooting

1. **PowerShell blocks `npm` (`npm.ps1 cannot be loaded`)**
   - **Observed locally:** `npm -v` failed with `PSSecurityException`.
   - **Workaround:** Always use `npm.cmd` (e.g., `npm.cmd run dev`, `npm.cmd install`), switch to `cmd.exe`, or set `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` (user-approved).
2. **Jio / Indian ISP IPv6 DNS blocks MongoDB `mongodb+srv://` SRV lookups**
   - **Observed in uncommitted `backend/config/db.js`:** Local uncommitted edits already add `dns.setServers(['8.8.8.8', '8.8.4.4'])`, `dns.setDefaultResultOrder('ipv4first')`, and `family: 4`. Do not discard `backend/config/db.js` changes if on an ISP with SRV/IPv6 DNS issues; also ensure MongoDB Atlas IP Access List allows your current IP.
3. **Windows CP1252 Console Crash on Unicode Emojis in Python**
   - **Observed in uncommitted `ai-service/app.py`:** Changing `🧠` to `[AI]` prevents Windows terminal `UnicodeEncodeError`. Note `backend/utils/mailer.js`, `server.js`, and `ai-service/privacy_scanner.py` still contain emoji strings in console/data payloads (`privacy_scanner.py` only sends emojis over JSON, not stdout, so `app.py` stdout fix covers startup).
4. **First Upload AI Timeout (`[AI Scan] Privacy scan failed: timeout of 30000ms exceeded`)**
   - **Cause:** EasyOCR (~200MB) and InsightFace `buffalo_l` (~300MB) lazy-download models on the first scan request.
   - **Mitigation:** Pre-warm `get_ocr_reader()` / `get_face_app()` or upload one small test image and allow model weights to finish caching in `~/.EasyOCR/` and `~/.insightface/` before re-uploading.
5. **Cloud Storage Not Required Yet**
   - AWS S3 / Cloudflare R2 keys are **not** needed to run the current codebase because uploads store locally in `backend/uploads/`.
6. **Verified vs. Unverified Command Status**
   - **Verified commands in this session:** `node -v`, `npm.cmd -v`, `ai-service\venv\Scripts\python.exe --version`, `ai-service\venv\Scripts\python.exe -m pip list`.
   - **Suggested (not runtime-executed in audit-only mode):** `npm.cmd run dev`, `.\venv\Scripts\python.exe app.py`, health URL checks.
