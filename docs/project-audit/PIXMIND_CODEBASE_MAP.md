# PixMind — Complete Codebase Map

**Audit Date:** 2026-12-09  
**Branch Audited:** `feature/ui-enhancements` (HEAD `cb5b46d`, plus 5 uncommitted modified files and untracked `project-context/`)  
**Mode:** Strict Read-Only Discovery & Static Code Audit

---

## 1. Complete Workspace Directory Structure

> Excluded from recursive inspection: `node_modules/`, `ai-service/venv/`, `.git/`, and binary image contents inside `backend/uploads/` (file names and byte lengths were inspected).

```text
c:/Users/Admin/Desktop/PixMind/
├── .gitignore                          # Root ignore rules (env, logs, node_modules, venv, test scripts, .claude, .agents, strix_tools, root package files)
├── package.json                        # Root-level package file (only lists nodemailer ^9.0.6; gitignored by `/package.json`)
├── package-lock.json                   # Root lockfile (gitignored by `/package-lock.json`)
├── README.md                           # Project overview, setup, team ownership, release roadmap
├── PROGRESS.md                         # Team progress tracker & session log (last dated 2026-09-07)
├── prd.md                              # Product Requirements Document (MVP, Phase 2, Phase 3, Stretch)
├── architecture.md                     # Planned system architecture (AWS S3, 13 MongoDB collections, Atlas Vector Search)
├── design.md                           # Product & UI/UX design guidelines
├── security.md                         # Security & privacy baseline specification
├── review.md                           # Code, architecture, security & viva review checklist
├── rules.md                            # Engineering, Git, DB & AI rules (contains legacy "memora-ai/" naming)
│
├── project-context/                    # UNTRACKED reference context docs (DO NOT modify or commit without approval)
│   ├── PIXMIND_MASTER_CONTEXT.md       # Consolidated baseline v1.0 + lossless archive (8,857 lines)
│   ├── PIXMIND_MAIN_PROJECT_CONTEXT.md # Extraction of main planning chat (3,733 lines)
│   ├── PIXMIND_REPORT_ANALYSIS_CONTEXT.md # Extraction of report analysis & viva prep chat (2,986 lines)
│   └── PIXMIND_TECH_STACK_CONTEXT.md   # Extraction of tech stack recommendation chat (1,612 lines)
│
├── backend/                            # Node.js + Express v5 + Mongoose v9 REST API (port 5000)
│   ├── .env                            # Local environment variables (gitignored; keys verified, values withheld)
│   ├── .env.example                    # Safe environment variable template
│   ├── .gitignore                      # Ignores node_modules, .env, *.log, uploads/
│   ├── package.json                    # Backend scripts and dependencies
│   ├── package-lock.json               # Backend lockfile
│   ├── server.js                       # Express app entrypoint, middleware, routes, static /uploads, error handler
│   ├── config/
│   │   └── db.js                       # MongoDB Atlas connection (uncommitted DNS/IPv4 override present locally)
│   ├── middleware/
│   │   ├── auth.js                     # `protect` JWT Bearer verification middleware
│   │   ├── upload.js                   # Multer diskStorage configuration & 10MB image MIME filter
│   │   └── validate.js                 # Zod schemas & `validate()` middleware factory
│   ├── models/
│   │   ├── User.js                     # User account, OTP subdocument, bcrypt password hook, vaultPin
│   │   ├── Photo.js                    # Photo metadata, hash, privacyFindings, facesDetected, trash/vault flags
│   │   └── Face.js                     # Face bounding box, 512-d embedding array, cropFilename, personId/personName
│   ├── routes/
│   │   ├── auth.js                     # /api/v1/auth/* routes + express-rate-limit limiters
│   │   ├── photo.js                    # /api/v1/photos/* routes (protected, Multer upload)
│   │   ├── privacy.js                  # /api/v1/privacy/* routes (protected)
│   │   └── face.js                     # /api/v1/faces/* routes (protected; NOT wired to frontend)
│   ├── controllers/
│   │   ├── authController.js           # Auth, OTP, password reset, Vault PIN CRUD/verify
│   │   ├── photoController.js          # Multi-upload, MD5 hash check, gallery fetch, trash/restore/empty
│   │   └── privacyFaceController.js    # Privacy alerts/vault, internal AI orchestrator `triggerAIScan`, face matching/people APIs
│   ├── utils/
│   │   └── mailer.js                   # Nodemailer SMTP transporter & HTML OTP email sender
│   └── uploads/                        # Local media storage (gitignored; currently contains 5 photos + 2 face crops)
│       └── faces/                      # Cropped face JPEGs written directly by ai-service
│
├── ai-service/                         # Python + Flask AI microservice (port 5001)
│   ├── .gitignore                      # Ignores __pycache__/, *.pyc, venv/, .env
│   ├── requirements.txt                # Declared Python dependencies (13 packages)
│   ├── config.py                       # Config class (port, folders, 10MB max, OCR_LANGUAGES, FACE_SIMILARITY_THRESHOLD)
│   ├── app.py                          # Flask app, lazy EasyOCR & InsightFace loaders, /health, /ai/privacy-scan, /ai/detect-faces
│   ├── privacy_scanner.py              # Regex + context keyword matcher & redactor for Indian/financial IDs
│   └── venv/                           # Local Python 3.14.7 virtual environment (excluded from git)
│
├── frontend/                           # React 19 + Vite 8 + Tailwind CSS v4 SPA (port 5173)
│   ├── .gitignore                      # Frontend ignore rules (also lists backend/uploads/, backend/.env, frontend/.env)
│   ├── .oxlintrc.json                  # Oxlint config (react/rules-of-hooks, react/only-export-components)
│   ├── index.html                      # Root HTML shell (title currently "frontend")
│   ├── package.json                    # Scripts and dependencies (React 19, Vite 8, Tailwind v4, Framer Motion, Zod, etc.)
│   ├── package-lock.json               # Frontend lockfile
│   ├── README.md                       # Default Vite/React readme template
│   ├── vite.config.js                  # Vite plugins (`react()`, `tailwindcss()`)
│   ├── public/
│   │   ├── favicon.svg
│   │   └── icons.svg                   # Gitignored by root .gitignore
│   └── src/
│       ├── main.jsx                    # React root with StrictMode & BrowserRouter
│       ├── App.jsx                     # Route table + react-hot-toast Toaster
│       ├── App.css                     # Unused Vite template CSS (184 lines; gitignored by root .gitignore)
│       ├── index.css                   # Google Inter font + Tailwind v4 import + keyframe animations
│       ├── assets/                     # hero.png, react.svg, vite.svg (svgs gitignored by root .gitignore)
│       ├── services/
│       │   ├── api.js                  # Axios client, auth & photo API helpers, 401 redirect interceptor
│       │   └── photoService.js         # Legacy/minimal `getPhotos()` helper used only by PhotoManager.jsx
│       ├── layouts/
│       │   ├── LandingLayout.jsx       # Sticky top navbar + Outlet + footer linking to GitHub repo
│       │   ├── AuthLayout.jsx          # Split auth page layout with animated visual preview panel
│       │   └── DashboardLayout.jsx     # Responsive sidebar, search placeholder, + Upload button, logout, Outlet
│       ├── components/
│       │   ├── GuestRoute.jsx          # Redirects to /dashboard if `pixmind_token` exists in localStorage
│       │   ├── ProtectedRoute.jsx      # Verifies JWT via `authAPI.getMe()` before rendering dashboard
│       │   ├── UploadModal.jsx         # Drag-and-drop multi-upload modal (up to 10 images, <= 10MB)
│       │   └── ui/
│       │       ├── Button.jsx          # Reusable button with variants/sizes/loading spinner
│       │       ├── Input.jsx           # Reusable input with password toggle & error display
│       │       ├── Logo.jsx            # PixMind SVG/Lucide BrainCircuit brand mark
│       │       ├── PhotoModal.jsx      # Lightbox viewer, keyboard navigation, details, Trash & Move-to-Vault buttons
│       │       ├── ReviewDuplicatesModal.jsx # Modal to inspect & trash duplicate stacks
│       │       └── VaultPinPad.jsx     # 4-digit PIN setup & verification UI using `/auth/*-vault-pin*`
│       └── pages/
│           ├── Landing/Landing.jsx     # Marketing landing page with Bento grid (describes planned features)
│           ├── PhotoManager.jsx        # Older gallery view (/dashboard/photos) showing resolution/size/MD5 duplicate badge
│           ├── Auth/
│           │   ├── Login.jsx           # Email domain-validated login form
│           │   ├── Signup.jsx          # Registration form with strength meter (still redirects to /verify-otp)
│           │   ├── VerifyOTP.jsx       # 6-digit OTP verification & resend page
│           │   ├── ForgotPassword.jsx  # Password reset OTP request page
│           │   └── ResetPassword.jsx   # Password reset OTP + new password page
│           └── Dashboard/
│               ├── Home.jsx            # Main dashboard: Smart Cleanup & Privacy Alerts cards, photo grid, bulk trash, duplicate stacks
│               ├── PrivacyVault.jsx    # Active Alerts & PIN-gated Secured Vault tabs
│               └── TrashBin.jsx        # Trashed photos view, 30-day countdown display, restore, delete selected, empty trash
│
├── docs/                               # Created strictly for this audit (`docs/project-audit/`)
├── .agents/, .claude/                  # AI agent workspace rules & skills (non-application tooling)
└── strix_tools/                        # Local binary tools (gitignored; non-application tooling)
```

---

## 2. Backend Module Inventory (`backend/`)

### Entry Point: `backend/server.js`
- Configures `helmet({ crossOriginResourcePolicy: false })` so cross-origin `<img>` tags from port `5173` can load `/uploads/*`.
- Configures `cors` allowlist: `['http://localhost:5173', 'http://localhost:5174', 'http://localhost:3000']` with `credentials: true`.
- Registers JSON body limit `'10mb'` and `express.urlencoded({ extended: true })`.
- Mounts health check `GET /api/v1/health`.
- Mounts route modules:
  - `/api/v1/auth` -> `routes/auth.js`
  - `/api/v1/photos` -> `routes/photo.js`
  - `/api/v1/privacy` -> `routes/privacy.js`
  - `/api/v1/faces` -> `routes/face.js`
- Serves local files statically at `/uploads` -> `express.static(path.join(__dirname, 'uploads'))` **(no authentication)**.
- Ends with 404 JSON fallback and global error handler (exposes `err.message` when `NODE_ENV === 'development'`).

### Database Configuration: `backend/config/db.js`
- Exports `connectDB()` connecting via `mongoose.connect(process.env.MONGO_URI, { family: 4 })`.
- **Uncommitted local edit:** Forces `dns.setServers(['8.8.8.8', '8.8.4.4'])`, `dns.setDefaultResultOrder('ipv4first')`, and IPv4 `family: 4` with comment: `Force Google DNS and IPv4 — Jio IPv6 DNS blocks MongoDB SRV lookups`.

### Mongoose Models (`backend/models/`)
1. **`User.js`**:
   - Fields: `name` (2..50), `email` (unique, lowercase), `password` (`minlength: 6`, `select: false`, bcrypt salt 12 `pre('save')` hook), `vaultPin` (`String`, `select: false`), `isVerified` (`Boolean`, default `false`), `otp: { code, expiresAt }` (`select: false`), `profilePic`, `timestamps`.
   - Method: `comparePassword(candidatePassword)`.
2. **`Photo.js`**:
   - Fields: `user` (ObjectId ref `User`, required), `filename`, `url`, `mimetype`, `size`, `hash`, `metadata: { width, height, camera, location }`, `aiTags: [String]`, `isArchived`, `isDeleted`, `deletedAt`, `isFavorite`, `isPrivate`, `isDismissed`, `privacyFindings: [{ type, label, confidence, redacted_text }]`, `facesDetected` (`Number`, default `0`), `aiScanStatus` (`pending|processing|completed|failed`), `timestamps`.
   - Indexes: `{ user: 1, hash: 1 }` (`unique: true`), `{ user: 1, isPrivate: 1, createdAt: -1 }`.
3. **`Face.js`**:
   - Fields: `user` (ObjectId ref `User`, indexed), `photo` (ObjectId ref `Photo`), `personId` (`String`, indexed, default `null`), `personName` (`String`, default `'Unknown'`), `embedding` (`[Number]`, required), `bbox: { x1, y1, x2, y2 }`, `confidence` (`Number`, required), `cropFilename` (`String`), `isLabeled` (`Boolean`, default `false`), `timestamps`.
   - Index: `{ user: 1, personId: 1 }`.

### Middleware (`backend/middleware/`)
- **`auth.js` (`protect`)**: Extracts `Authorization: Bearer <token>`, verifies with `process.env.JWT_SECRET`, sets `req.userId = decoded.userId`.
- **`upload.js`**: Multer `diskStorage` writing to `backend/uploads/` as `pixmind-<timestamp>-<rand><ext>`. Allows MIME types `image/jpeg`, `image/png`, `image/gif`, `image/webp`, `image/svg+xml`, `image/bmp`, `image/tiff`; 10MB limit.
- **`validate.js`**: Zod validation (`ALLOWED_DOMAINS` whitelist of 13 consumer email domains; strong password policy >= 8 chars with upper/lower/digit/special; schemas `registerSchema`, `loginSchema`, `otpSchema`, `resendOTPSchema`, `forgotPasswordSchema`, `resetPasswordSchema`).

### Controllers & Utilities (`backend/controllers/`, `backend/utils/`)
- **`authController.js`**: `register`, `verifyOTP`, `resendOTP`, `login`, `getMe`, `forgotPassword`, `resetPassword`, `setVaultPin`, `verifyVaultPin`, `checkVaultPinStatus`.
- **`photoController.js`**: `uploadPhoto` (calls `sharp(file.path).metadata()`, `md5File`, creates `Photo`, invokes `triggerAIScan` fire-and-forget), `getAllPhotos` (returns up to 100 non-private, non-deleted photos sorted descending + computes `isDuplicate`), `deletePhotos` (soft delete `isDeleted: true`), `getTrashPhotos`, `restorePhotos`, `emptyTrash` (deletes `Photo` doc & unlinks image file).
- **`privacyFaceController.js`**: `getPrivacyAlerts`, `getVaultPhotos`, `moveToVault`, `removeFromVault`, `dismissAlert`, `triggerAIScan` (calls `AI_SERVICE_URL` `/ai/privacy-scan` and `/ai/detect-faces`), `findMatchingPerson` (cosine similarity >= `0.6`), `cosineSimilarity`, `getPeople`, `getPersonPhotos`, `renamePerson`.
- **`utils/mailer.js`**: Creates Nodemailer SMTP transporter (`secure: true`) and exports `generateOTP()` and `sendOTPEmail(to, otp, name)`.

---

## 3. Python AI Service Inventory (`ai-service/`)

- **`config.py` (`Config`)**:
  - `PORT = int(os.getenv('AI_PORT', 5001))`
  - `DEBUG = os.getenv('AI_DEBUG', 'True').lower() == 'true'`
  - `UPLOAD_FOLDER = ../backend/uploads`
  - `FACE_CROP_FOLDER = ../backend/uploads/faces`
  - `MAX_CONTENT_LENGTH = 10 * 1024 * 1024`
  - `OCR_LANGUAGES = ['en', 'hi']`
  - `FACE_SIMILARITY_THRESHOLD = 0.6` (defined in config, though matching currently runs inside Node.js `privacyFaceController.js` with hardcoded `THRESHOLD = 0.6`)
- **`app.py`**:
  - Lazy-loads `easyocr.Reader(['en', 'hi'], gpu=False)` via `get_ocr_reader()`.
  - Lazy-loads `insightface.app.FaceAnalysis(name='buffalo_l', providers=['CPUExecutionProvider'])` with `det_size=(640, 640)` via `get_face_app()`.
  - Endpoints: `GET /health`, `POST /ai/privacy-scan`, `POST /ai/detect-faces`.
  - Saves 20px-padded face crop JPEGs (`face_<12hex>.jpg`) directly into `Config.FACE_CROP_FOLDER` (`../backend/uploads/faces`).
- **`privacy_scanner.py`**:
  - Exports `scan_text_for_privacy(text)` and `check_context(text_lower, context_type)`.
  - Context keyword lists for `credit_card`, `aadhaar`, `pan`, `educational_document`.
  - Regex + masking functions for `aadhaar`, `aadhaar_vid`, `pan`, `credit_card`, `passport`, `driving_license`, `voter_id`.
- **Uncommitted local edit in `ai-service/app.py`**: Replaced `🧠` emoji with `[AI]` in startup print statement (avoids Windows console encoding crash).

---

## 4. Frontend Inventory (`frontend/src/`)

- **Routing (`App.jsx`)**:
  - `GuestRoute` (`localStorage.getItem('pixmind_token')` check): `/` (`Landing`), `/login`, `/signup`, `/verify-otp`, `/forgot-password`, `/reset-password`.
  - `ProtectedRoute` (`authAPI.getMe()` verification): `/dashboard` (`Home`), `/dashboard/photos` (`PhotoManager`), `/dashboard/privacy` (`PrivacyVault`), `/dashboard/trash` (`TrashBin`).
  - Wildcard `*`: `404 - Page Not Found`.
- **Services (`services/`)**:
  - `api.js`: Axios instance with `baseURL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1'`, Bearer token request interceptor, global 401 redirect interceptor. Exports `authAPI` and `photoAPI`. (`VaultPinPad` and `PrivacyVault` / `TrashBin` import default `api` directly; `PhotoModal` uses raw `fetch`.)
  - `photoService.js`: Exports `getPhotos()` calling `api.get('/photos')`; used only by `PhotoManager.jsx`.

---

## 5. Dead, Disconnected, Duplicate, or Unused Code & Artifacts

| Item | Location | Classification | Details |
| :--- | :--- | :--- | :--- |
| **4 Sidebar / Dashboard 404 Links** | `DashboardLayout.jsx` (L89–100), `Home.jsx` (L155) | **Disconnected UI** | Links to `/dashboard/search`, `/dashboard/albums`, `/dashboard/memories`, `/dashboard/cleanup` all hit the 404 route in `App.jsx`. |
| **Header Search Bar** | `DashboardLayout.jsx` (L143–150) | **Placeholder UI** | `<input placeholder="Ask anything about your photos..." />` has no `value`, `onChange`, or form submit handler. |
| **Face/People Backend API** | `backend/routes/face.js`, `privacyFaceController.js` | **Disconnected Backend** | `/api/v1/faces/people`, `/person/:personId`, `/person/:personId/rename` have zero frontend callers or UI routes. |
| **`PATCH /api/v1/privacy/:photoId/dismiss`** | `backend/routes/privacy.js` (L14) | **Disconnected & Incomplete** | Endpoint has no frontend UI button, and `getPrivacyAlerts` never excludes `isDismissed: true`. |
| **`PhotoManager.jsx` + `photoService.js`** | `frontend/src/pages/PhotoManager.jsx` | **Partially Obsolete / Redundant** | Older gallery page vs `Home.jsx`; hardcodes `http://localhost:5000`, lacks Lightbox/Trash/Privacy Vault actions, lacks `ReviewDuplicatesModal`. |
| **Registration OTP Flow** | `authController.js` (`register`), `VerifyOTP.jsx`, `Signup.jsx` | **Bypassed Backend / Stale Frontend** | `register()` creates verified users without OTP, yet `Signup.jsx` navigates to `/verify-otp` and `VerifyOTP.jsx` renders an unreachable activation step. |
| **`Home.jsx` / `ReviewDuplicatesModal.jsx` Duplicate Stacks** | `Home.jsx` (L81–96), `Photo.js` (L86), `photoController.js` (L33–39) | **Unreachable for New Uploads** | Unique `{ user, hash }` index + upload duplicate-skipping prevent two identical-hash docs per user from existing unless legacy data exists. |
| **`App.css` & Vite SVGs** | `frontend/src/App.css`, `react.svg`, `vite.svg` | **Unused Boilerplate** | Never imported in `App.jsx` or `main.jsx`; root `.gitignore` ignores them, though `App.css` remains on disk. |
| **Root `package.json`** | `c:/Users/Admin/Desktop/PixMind/package.json` | **Unused Artifact** | Only lists `nodemailer`; gitignored by root `.gitignore` (`/package.json`). |
| **`TODO` / `FIXME` Comments** | Scanned `backend/`, `ai-service/`, `frontend/src/` | **None Found** | `Select-String` scan for `TODO|FIXME|HACK|XXX` returned zero matches across `.js`, `.jsx`, `.py` source files. |
| **Automated Test Files** | Entire workspace (excluding `node_modules`/`venv`/`.agents`) | **None Found** | Zero `*.test.*`, `*.spec.*`, or `test_*.py` application test files exist. |
