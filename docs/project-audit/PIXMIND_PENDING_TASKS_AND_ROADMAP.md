# PixMind — Pending Tasks, Team Ownership Conflict & Prioritized Roadmap

**Audit Date:** 2026-12-09  
**Reference Inputs:** `PIXMIND_MASTER_CONTEXT.md`, Uploaded Team Ownership Slide, `README.md`, `PROGRESS.md`, `architecture.md`, `prd.md`, `review.md`

---

## 1. Team Ownership Conflict Report (4-Way Mismatch)

> Per audit instructions, conflicting ownership documents are documented verbatim without silently picking one over another. Team confirmation is required before locking sprint tasks.

| Source | Member 01 / 1 | Member 02 / 2 | Member 03 / 3 | Member 04 / 4 |
|---|---|---|---|---|
| **Uploaded Work-Distribution Slide** *(Explicit 4-owner mapping)* | **Kajal Nautiyal:** Duplicate detection, Image optimization, Photo metadata | **Vaibhav Rajput:** Authentication, Photo upload & cloud storage, Album management | **Kashish Shah:** AI semantic search, Object-based discovery, Search retrieval | **Jatin Thapliyal:** Face recognition, Face grouping, Privacy controls |
| **`project-context/` Historical Docs** *(Unverified other 3 members)* | Unverified | **Vaibhav Rajput** explicitly listed as owner of **Face Recognition & Privacy** | Unverified | Unverified |
| **`README.md` (L137–145) & `PROGRESS.md` (L184–192)** | **Member 1:** Core Platform & Cloud Storage (Auth, Upload, S3, Albums) | **Member 2:** AI-Powered Image Understanding (Embeddings, Semantic Search, Objects, Captioning) | **Member 3:** Computer Vision & Privacy (Face Recognition, Grouping, Privacy Protection, Sensitive Detection) — *credited in PROGRESS.md with Privacy Vault/EasyOCR* | **Member 4:** Photo Management & Optimization (Duplicate Detection, Optimization, Metadata) — *credited in PROGRESS.md with MD5 Upload & `PhotoManager.jsx`* |
| **`architecture.md` (L413–443) & `review.md` (L232–255)** | **Member 1:** Core Platform & Cloud (Auth, Users, Upload, S3, Albums, Lifecycle) | **Member 2:** AI Semantic Search (Embeddings, Semantic Search, Object Detection, Captions, Ranking) | **Member 3:** Computer Vision & Privacy (Face Recognition, People, Privacy Guardian, Smart Cleanup) | **Member 4:** Memory Intelligence (Event clustering, Timeline, Memory generation, AI Assistant) |

### Key Observation on the Conflict
1. **User's Role Discrepancy (`Vaibhav Rajput`):**
   - `project-context/*` documents (`PIXMIND_MASTER_CONTEXT.md` L6, etc.) state Vaibhav Rajput's individual module is **Face Recognition and Privacy**.
   - The **uploaded slide** assigns **Vaibhav Rajput (`02`)** to **Authentication, Photo upload & cloud storage, Album management**, and assigns **Jatin Thapliyal (`04`)** to **Face recognition, Face grouping, Privacy controls**.
   - Meanwhile, [PROGRESS.md](file:///c:/Users/Admin/Desktop/PixMind/PROGRESS.md#L184-L192) tracks *Member 3* building Privacy Vault + EasyOCR and *Member 4* building Photo Management + Duplicates (which matches the slide's *functional split* if Kajal = Member 4 and Jatin = Member 3, while `architecture.md`/`review.md` had Member 4 on Memory Intelligence).
2. **Action Required:** Confirm with the team whether the **Uploaded Slide** is now the authoritative assignment for final evaluation/viva, or whether Vaibhav remains owner of Face Recognition & Privacy.

---

## 2. Prioritized Project Roadmap (`P0` – `P3`)

*(Pending owner confirmation of module assignment above; owner tags show both slide-based and context-based possibilities where relevant.)*

### P0 — Critical Blockers & Security/Data-Integrity Fixes (Fix Before Adding Features)

| ID | Task | Reason | Module / Files | Dependencies | Owner | Expected Outcome & Acceptance Criteria |
|---|---|---|---|---|---|---|
| **P0-1** | Fix `Face.aggregate` `ObjectId` casting in `findMatchingPerson` & `getPeople` | String `userId` vs `ObjectId` causes `$match` to return `[]`, breaking person clustering & `/faces/people`. | Face Recognition (`backend/controllers/privacyFaceController.js` L252, L308) | None | Face/Privacy Owner | Use `new mongoose.Types.ObjectId(userId)`; same person across 2 photos groups under 1 `personId` and appears in `GET /api/v1/faces/people`. |
| **P0-2** | Secure `/uploads` & enforce Vault PIN on backend | All user photos, Vault docs, and face crops are currently exposed unauthenticated at `/uploads/*`; Vault PIN is `sessionStorage`-only. | Storage & Security (`server.js` L54, `routes/privacy.js`, `authController.js`, `VaultPinPad.jsx`) | `P0-1` optional | Platform + Privacy Owners | Serve media through authenticated ownership-checked route (or short-lived signed R2/S3 URLs); `/api/v1/privacy/vault` requires valid short-lived signed Vault JWT; `set-vault-pin` rate-limited + `/^\d{4}$/`. |
| **P0-3** | Reconcile `VITE_API_URL` convention across frontend | Mixing `/api/v1` base URL in `api.js` with bare origin in `Home.jsx`, `PhotoModal.jsx`, `PrivacyVault.jsx`, `TrashBin.jsx`, `PhotoManager.jsx` breaks non-localhost setups. | Frontend Infra (`frontend/src/services/api.js`, `Home.jsx`, `PhotoModal.jsx`, `PrivacyVault.jsx`, `TrashBin.jsx`, `PhotoManager.jsx`) | None | Platform Owner | Single `API_ORIGIN` helper + `API_BASE_URL`; images and API calls work with custom `.env` `VITE_API_URL`. |
| **P0-4** | Clean up upload duplicate temp files, remove `image/svg+xml` upload MIME, & cascade-delete `Face` data on `emptyTrash` | Duplicate skip leaves orphaned Multer files; SVG allows Stored XSS; `emptyTrash` leaves orphaned `Face` embeddings & face crops. | Upload / Privacy (`upload.js`, `photoController.js`) | None | Upload + Privacy Owners | SVG rejected; skipped duplicates unlinked in `uploadPhoto`; `emptyTrash` deletes matching `Face` docs and `uploads/faces/*` files. |
| **P0-5** | Fix Privacy Alert dismissal & Auth OTP mismatch | `getPrivacyAlerts` ignores `isDismissed: true`; `register()` skips OTP while `Signup.jsx` still redirects to `/verify-otp`. | Privacy & Auth (`privacyFaceController.js` L24, `authController.js` L28, `Signup.jsx` L86) | None | Auth + Privacy Owners | Dismissed alerts stay hidden; registration either enforces email OTP (via `.env` toggle) or redirects cleanly to `/login`/`/dashboard`. |
| **P0-6** | Freeze team ownership & R2 vs S3 storage decision in root docs | Prevents duplicate/conflicting architecture & viva answers. | Docs (`README.md`, `architecture.md`, `review.md`, `PROGRESS.md`, `rules.md`) | Team meeting | All 4 Members | Single consistent ownership matrix & storage decision across all root docs. |

### P1 — Essential Core Functionality (MVP & Core Modules)

| ID | Task | Reason | Module / Files | Dependencies | Owner (Slide) | Expected Outcome & Acceptance Criteria |
|---|---|---|---|---|---|---|
| **P1-1** | Integrate Cloud Storage (Cloudflare R2 or AWS S3) + private signed URLs | Planned core requirement; currently local-disk only. | Storage (`backend/config/`, `photoController.js`, `privacyFaceController.js`) | `P0-6` | Vaibhav (02) | Uploads stored in private R2/S3 bucket; thumbnails/originals served via expiring signed URLs; `ai-service` fetches or reads cleanly. |
| **P1-2** | Implement Album Management (`Album` model, CRUD API, `/dashboard/albums` UI) | Sidebar link `/dashboard/albums` currently returns 404. | Albums (`backend/models/Album.js`, `routes/album.js`, `frontend/src/pages/Dashboard/Albums.jsx`) | `P0-3` | Vaibhav (02) | Create, rename, delete albums; add/remove owned photos; sidebar link renders working UI. |
| **P1-3** | Implement Near-Duplicate (`pHash`) & Sharp Optimization + EXIF Metadata | Exact MD5 skipping makes `ReviewDuplicatesModal` unreachable; Sharp isn't compressing or generating thumbnails; `location` is hardcoded `"Unknown"`. | Photo Optimization (`photoController.js`, `ai-service/`, `/dashboard/cleanup`) | `P0-4` | Kajal (01) | Extract EXIF date/camera/GPS; generate optimized thumbnail + compressed variant; compute `pHash` to detect near-duplicates & surface real stacks in `/dashboard/cleanup` & `ReviewDuplicatesModal`. |
| **P1-4** | Implement CLIP Semantic Embeddings, YOLO Object Detection & `/dashboard/search` | Core PixMind AI search capability; currently 0% implemented (`DashboardLayout` search bar & `/dashboard/search` dead). | Semantic Search (`ai-service/app.py`, `Photo.js`, `routes/search.js`, `frontend/src/pages/Dashboard/Search.jsx`) | `P1-1` optional | Kashish (03) | `ai-service` exposes `/ai/create-embedding` & object detection; MongoDB Atlas Vector Search (or user-filtered vector similarity) returns matching owned photos from natural language queries + object tags. |
| **P1-5** | Build Frontend People/Faces UI (`/dashboard/people`) & Upgrade Face Matching | Face API routes exist on backend (`/api/v1/faces/*`) with zero UI and single-prototype matching. | Face Recognition (`frontend/src/pages/Dashboard/People.jsx`, `DashboardLayout.jsx`, `App.jsx`, `privacyFaceController.js`) | `P0-1`, `P0-2` | Jatin (04) *(or Vaibhav per context)* | People clusters page displays face crop avatars, photo counts, person gallery, rename person, and manual split/merge/delete controls. |
| **P1-6** | Baseline Automated Test Suite (`Jest` + `Vitest` + `Pytest`) | Zero tests currently exist despite installed frameworks. | All services (`backend/tests/`, `ai-service/tests/`, `frontend/src/**/*.test.jsx`) | `P0-1`..`P0-5` | All 4 Members | Auth, IDOR ownership, Vault access control, upload validation, `privacy_scanner.py`, and face similarity unit/integration tests pass. |

### P2 — Important Quality, Reliability & Privacy Improvements

| ID | Task | Reason | Module / Files | Dependencies | Expected Outcome & Acceptance Criteria |
|---|---|---|---|---|---|
| **P2-1** | Asynchronous AI Job Queue / Retry (`ai_jobs` collection or BullMQ) | Currently `triggerAIScan` is in-process fire-and-forget; crashes leave `aiScanStatus: 'processing'`. | Backend + AI (`Photo.js`, new `AiJob` model/worker) | `P1-1` | Retry failed OCR/Face/CLIP jobs, show live scan progress & retry button in UI. |
| **P2-2** | 30-Day Trash Auto-Purge Worker & Security Audit Logging | `TrashBin.jsx` promises 30-day auto-delete; `security.md` requires `audit_logs`. | Backend (`server.js` cron/worker, `AuditLog.js`) | `P0-4` | Expired trash items purge cleanly with `Face`/storage cleanup; security events logged without PII. |
| **P2-3** | Blur Detection (Laplacian Variance) & Storage Savings Calculator | Required in `prd.md` Phase 2 Cleanup & `PIXMIND_MASTER_CONTEXT.md`. | `ai-service/`, `/dashboard/cleanup` | `P1-3` | Flags blurry/low-quality shots for non-destructive review and estimates MB reclaimable. |
| **P2-4** | Harden `privacy_scanner.py` & Add Consent/Dismiss UX | Reduce Passport/Voter ID/Educational false positives; expose Dismiss button in `PrivacyVault.jsx` & `PhotoModal.jsx`; add user consent setting for face indexing. | `privacy_scanner.py`, `User.js`, `PrivacyVault.jsx` | `P0-5` | Documented precision/recall on consented test set; user can dismiss alerts and opt out of face indexing. |
| **P2-5** | Internal Auth Secret for `ai-service` & Upload Rate Limits | Prevent unauthorized use of Flask endpoints and CPU DoS via upload floods. | `ai-service/app.py`, `privacyFaceController.js`, `routes/photo.js` | None | Flask validates `X-Internal-Secret`; `/photos/upload` rate-limited. |

### P3 — Optional Enhancements & Phase 3 Scope

| ID | Task | Module | Acceptance Criteria |
|---|---|---|---|
| **P3-1** | Event Clustering & Memory Generation (`/dashboard/memories`) | Memories | Groups photos by timestamp/GPS/embeddings into editable trip/event cards. |
| **P3-2** | Guarded Conversational AI Assistant | AI Assistant | Read-only NL queries + confirmation-gated album/cleanup suggestions (`security.md` Section 11). |
| **P3-3** | Favorites, Archive, Download Original, Pagination, Offline PWA Cache | Gallery | Complete `design.md` PhotoCard actions and paginated gallery (`page`/`limit`). |

---

## 3. Dedicated Prioritized Roadmap: Face Recognition & Privacy Module

Because your primary individual responsibility in `project-context/` is **Face Recognition and Privacy** (pending reconciliation with the team slide assigning Jatin to Face/Privacy and Vaibhav to Auth/Upload/Storage/Albums), here is the exact module-specific roadmap:

1. **Immediate Bug & Security Fixes (`P0`)**
   - Fix `mongoose.Types.ObjectId(userId)` in `Face.aggregate` (`findMatchingPerson` L252, `getPeople` L308) and test multi-photo grouping per user.
   - Secure `/uploads/faces/*` and `/uploads/*` behind JWT + ownership check (or signed URLs).
   - Add server-side Vault session token (e.g. `POST /api/v1/auth/verify-vault-pin` issues a short-lived `vaultToken` header validated by middleware on `/api/v1/privacy/vault` and move/remove routes).
   - Fix `getPrivacyAlerts` (`isDismissed: { $ne: true }`), add Dismiss button in `PrivacyVault.jsx` & `PhotoModal.jsx`, and enforce strict `/^\d{4}$/` + `pinLimiter` on `set-vault-pin`.
   - Cascade-delete `Face` docs and face crop files on photo hard delete.
2. **Core Module Completion (`P1`)**
   - Build Frontend **People Page** (`/dashboard/people` + sidebar link in `DashboardLayout.jsx`) showing named & unknown clusters (`personId`), face crop thumbnails, photo counts, and inline person renaming (`PATCH /api/v1/faces/person/:personId/rename`).
   - Add endpoints & UI for **wrong-match correction** (`PATCH /api/v1/faces/:faceId/reassign` or split/merge people) and **delete person profile / clear biometric data** (`DELETE /api/v1/faces/person/:personId`).
   - Filter low-confidence detections (e.g. `det_score < 0.6`) and add `modelVersion` (`buffalo_l`) + `ocrTextLength` metadata without storing raw sensitive strings.
3. **Algorithm Calibration & Evaluation (`P2`)**
   - Evaluate `FACE_SIMILARITY_THRESHOLD` (`0.6` default in `config.py` / `privacyFaceController.js`) against a consented test image set (record False Accept Rate / False Reject Rate, precision/recall, CPU latency).
   - Compare centroid/DBSCAN clustering (`scikit-learn` is already installed in `ai-service/venv`) vs single-prototype `$first` matching to stop identity drift.
   - Add user biometric consent flag (`User.biometricConsent` / opt-out) and refine `privacy_scanner.py` context checks (`passport`, `voter_id`, `educational_document`).

---

## 4. Safe Runtime & Testing Plan (Requires User Approval Before Running)

*(Nothing below has been executed yet to keep the workspace, database, and filesystem untouched.)*

1. **Non-Destructive Static Checks (Write-Safe):** Run `frontend/node_modules/.bin/oxlint.cmd frontend/src` (verify lint rules) and `ai-service/venv/Scripts/python.exe -m ruff check ai-service --no-cache` (verify Python lint without cache files).
2. **Offline Unit Tests (To Be Created):**
   - `pytest` for `ai-service/privacy_scanner.py` regex & redaction cases (zero network, zero model downloads).
   - `jest` unit tests for `validate.js`, `cosineSimilarity`, and auth middleware with mocked DB.
3. **Live Integration Verification (Requires Approval — Hits Local Ports & MongoDB Atlas):**
   - Start Flask (`5001`), Node (`5000`), Vite (`5173`), check `/health` & `/api/v1/health`, test register/login + single consented upload -> inspect `aiScanStatus`, `privacyFindings`, `Face` grouping, Vault PIN lock, and trash restore/empty.
