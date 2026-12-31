# PixMind — Complete Antigravity Recovered Master Context

**Audit Date:** 2026-12-09  
**Audited Repository:** `https://github.com/KajalNautiyal/PixMind.git` (`c:\Users\Admin\Desktop\PixMind`)  
**Audited Branch & Commit:** `feature/ui-enhancements` at `cb5b46d` (+ 5 unstaged local fixes, + untracked `project-context/`)  
**Purpose:** Complete technical baseline reconstructed from actual source code, root documentation, historical `project-context/` extractions, and the supplied team-ownership slide for transfer to the central ChatGPT PixMind Master Chat.

---

## 1. Project Overview & Scope Comparison

### What PixMind Is
**PixMind** is a B.Tech final-year major project (Computer Science & Engineering, Graphic Era Hill University, Dehradun, per `PIXMIND_MASTER_CONTEXT.md`) built by a 4-member team. It is designed as a **Privacy-First Intelligent Cloud Photo & Memory Management Platform** ("Not just storing photos, but understanding your memories") combining full-stack web engineering with computer vision and OCR.

### Planned Objectives vs. Actual Implemented Capabilities

| Capability Area | Historical Objective (`project-context/`, `prd.md`) | Actual Codebase Reality (`2026-12-09`) |
|---|---|---|
| **Auth & Account Security** | Register, Gmail OTP, Login, JWT, Forgot/Reset Password, Rate Limits, Validation | Login, JWT, Zod validation, Rate Limiting, Forgot/Reset Password exist. Registration skips OTP (`isVerified: true`), while frontend still navigates to `/verify-otp`. |
| **Storage & Gallery** | Private AWS S3 / Cloudflare R2 + signed URLs + multi-upload + Gallery + Albums | Local disk uploads via Multer (`backend/uploads/`), gallery (`Home.jsx` + `PhotoManager.jsx`), lightbox (`PhotoModal.jsx`), Trash Bin (`TrashBin.jsx`). Zero S3/R2; zero Albums. |
| **Privacy Guardian** | Auto-detect Aadhaar, PAN, Passport, Cards via OCR -> user confirmation -> isolated PIN-locked vault | EasyOCR + regex scanner works (`ai-service/privacy_scanner.py`) + Vault tabs & 4-digit PIN UI exist (`PrivacyVault.jsx`, `VaultPinPad.jsx`). **Gap:** PIN enforced only in client `sessionStorage`, `/uploads` is unauthenticated static hosting, `isDismissed` not filtered. |
| **Face Recognition & People** | Face detection, alignment, embeddings, clustering, People UI, rename/merge/split | InsightFace `buffalo_l` detects faces & saves padded JPEG crops; Node stores 512-d embeddings & compares cosine similarity >= `0.6`. **Broken:** `Face.aggregate` string-vs-`ObjectId` bug breaks grouping; **zero frontend UI** for People. |
| **Duplicates, Optimization & Metadata** | Exact + perceptual (`pHash`) dedupe, Laplacian blur detection, Sharp optimization/thumbnails, full EXIF | Only exact MD5 dedupe skip (`md5-file`) + Sharp `width`/`height` read (`location` hardcoded `"Unknown"`). UI stack modal (`ReviewDuplicatesModal.jsx`) exists but cannot trigger cleanly due to `{ user, hash }` unique index + upload skip. |
| **AI Search & Object Discovery** | CLIP embeddings, YOLO object detection, MongoDB Atlas Vector Search, NL filters | **Not implemented** (sidebar links & header search box are placeholders / 404). |
| **Memories & AI Assistant** | Event clustering, timeline, LLM story generation, guarded assistant | **Not implemented** (`/dashboard/memories` is 404). |

---

## 2. Verified Technology Stack

- **Frontend (`frontend/`):** React `19.2.8`, Vite `8.2.2`, Tailwind CSS `4.3.3`, React Router `7.18.2`, Axios `1.20.0`, Framer Motion `13.1.1`, Lucide React `1.34.0`, `react-hot-toast` `2.6.0`. *(Declared but unused: `recharts`, `zod`, `vitest`, `@testing-library/*`).*
- **Backend (`backend/`):** Node.js (`v25.6.0` locally), Express `5.2.1`, Mongoose `9.9.4`, `jsonwebtoken` `9.0.3`, `bcrypt` `6.0.0`, `zod` `4.4.3`, `helmet` `8.3.0`, `cors` `2.8.6`, `express-rate-limit` `8.7.0`, `multer` `2.3.0`, `sharp` `0.35.4`, `md5-file` `5.0.0`, `nodemailer` `9.0.6`, `axios` `1.20.0`, `form-data` `4.0.6`, `uuid` `14.0.2`. *(Declared but unused: `jest`, `supertest`).*
- **Python AI Service (`ai-service/`):** Python `3.14.7` (`venv`), Flask `3.1.3`, `python-dotenv` `1.2.4`, `easyocr` `1.7.2` (with transitive `torch 2.14.1`, `torchvision 0.29.1`), `insightface` `2.1`, `onnxruntime` `1.31.0`, `opencv-python-headless` `5.0.0.93`, `numpy` `2.5.4`. *(Installed/declared but currently unused in `.py`: `flask-cors`, `scikit-learn`, `Pillow`, `pytest`, `ruff`, `black`).*
- **Database:** MongoDB Atlas via Mongoose (`backend/config/db.js`, currently modified locally to force Google DNS `8.8.8.8`/`8.8.4.4` + IPv4 `family: 4` for Jio DNS). Only 3 collections are modeled: `users`, `photos`, `faces` (no Vector Search index yet).
- **Storage:** Local filesystem `backend/uploads/` and `backend/uploads/faces/` (no AWS S3 or Cloudflare R2 integration).

---

## 3. System Architecture & Observed Data Flows

### Current vs. Proposed Architecture

```mermaid
flowchart LR
    Browser["React 19 + Vite SPA (:5173)"] -->|"Axios / Fetch JSON (/api/v1/*)"| NodeAPI["Node.js + Express v5 (:5000)"]
    Browser -->|"Unauthenticated <img> GET (/uploads/*)"| NodeAPI
    NodeAPI -->|"Mongoose ODM (IPv4/Google DNS)"| MongoDB[("MongoDB Atlas\nusers, photos, faces")]
    NodeAPI -->|"Multer Disk Write & Unlink"| LocalDisk[("Local Disk\nbackend/uploads/")]
    NodeAPI -->|"Fire-and-forget HTTP Multipart\n/ai/privacy-scan & /ai/detect-faces"| FlaskAI["Python Flask AI Service (:5001)\nEasyOCR + InsightFace buffalo_l"]
    FlaskAI -->|"Direct cv2.imwrite\nface_<hex>.jpg"| FaceDisk[("Local Disk\nbackend/uploads/faces/")]
    
    style FlaskAI stroke-dasharray: 3 3
```

*Contrast with Proposed Final Architecture (`architecture.md` & `PIXMIND_MASTER_CONTEXT.md`):* Proposed system adds private **Cloudflare R2 or AWS S3** with short-lived signed URLs, async **AI job queue**, **CLIP + YOLO** pipelines, **MongoDB Atlas Vector Search**, **Albums / Events / Memories / Audit Logs** collections, and **People / Search / Albums / Cleanup / Memories** UI views.

### Key Observed Workflows
1. **Auth & Route Guard Flow:**
   - `GuestRoute` checks `localStorage.getItem('pixmind_token')`.
   - `ProtectedRoute` mounts and calls `GET /api/v1/auth/me` via `authAPI.getMe()`. Any `401` triggers the Axios response interceptor in `api.js` to clear `pixmind_token`/`pixmind_user` and redirect to `/login`.
2. **Upload & AI Pipeline Flow (`photoController.uploadPhoto` -> `privacyFaceController.triggerAIScan`):**
   - `POST /api/v1/photos/upload` accepts up to `10` images (`upload.array('images', 10)`), validates `ALLOWED_TYPES` & `10MB` limit.
   - Loop runs `sharp(file.path).metadata()` (`width`, `height`, `model`) and `md5File(file.path)`. If `{ hash, user }` already exists in MongoDB, logs duplicate and `continue`s (without unlinking the newly uploaded Multer file).
   - Creates `Photo` (`aiScanStatus: 'pending'`) and calls `triggerAIScan(photo._id, req.userId)` **without `await`** (returns HTTP `201` immediately).
   - `triggerAIScan` sets `aiScanStatus = 'processing'`, calls Flask `/ai/privacy-scan` (30s timeout) -> stores `privacyFindings[]`, then calls Flask `/ai/detect-faces` (60s timeout) -> saves `facesDetected`, runs `findMatchingPerson` (currently broken by `Face.aggregate` `ObjectId` mismatch), creates `Face` docs, marks `aiScanStatus = 'completed'`.
3. **Trash Soft-Delete & Hard-Delete Flow:**
   - `Home` / `PhotoModal` -> `POST /api/v1/photos/delete-bulk` sets `isDeleted: true, deletedAt: now`.
   - `TrashBin` fetches `GET /api/v1/photos/trash`, displays client-calculated `30 - elapsedDays`, supports `POST /api/v1/photos/restore` and `DELETE /api/v1/photos/empty-trash` (which deletes `Photo` + main image file, omitting `Face` cleanup).

---

## 4. Complete API Inventory (20 Backend Endpoints + 3 AI Endpoints)

### Backend REST API (`http://localhost:5000/api/v1/...`)

| Method | Path | Auth | Validation / Rate Limit | Controller | Status & Notes |
|---|---|---|---|---|---|
| `GET` | `/api/v1/health` | Public | None | inline (`server.js`) | Implemented (unverified live) |
| `POST` | `/api/v1/auth/register` | Public | `authLimiter`, `registerSchema` | `authController.register` | Skips OTP (`isVerified: true`); UI mismatch |
| `POST` | `/api/v1/auth/verify-otp` | Public | `otpLimiter`, `otpSchema` | `authController.verifyOTP` | Working logic, bypassed by `register` |
| `POST` | `/api/v1/auth/resend-otp` | Public | `otpLimiter`, `resendOTPSchema` | `authController.resendOTP` | Working logic, bypassed by `register` |
| `POST` | `/api/v1/auth/login` | Public | `authLimiter`, `loginSchema` | `authController.login` | Implemented |
| `POST` | `/api/v1/auth/forgot-password` | Public | `authLimiter`, `forgotPasswordSchema` | `authController.forgotPassword` | Implemented (uses Nodemailer SMTP) |
| `POST` | `/api/v1/auth/reset-password` | Public | `authLimiter`, `resetPasswordSchema` | `authController.resetPassword` | Implemented (`otp` lacks numeric regex) |
| `GET` | `/api/v1/auth/me` | JWT | `protect` | `authController.getMe` | Used by `ProtectedRoute` |
| `POST` | `/api/v1/auth/set-vault-pin` | JWT | `protect` *(no limiter/Zod)* | `authController.setVaultPin` | Uses loose `isNaN(pin)` check |
| `POST` | `/api/v1/auth/verify-vault-pin` | JWT | `protect`, `pinLimiter` | `authController.verifyVaultPin` | Verifies PIN, issues no server vault token |
| `GET` | `/api/v1/auth/vault-pin-status` | JWT | `protect` | `authController.checkVaultPinStatus` | Used by `VaultPinPad.jsx` |
| `POST` | `/api/v1/photos/upload` | JWT | `protect`, Multer (`10` max, `10MB`) | `photoController.uploadPhoto` | Local disk; orphaned file on duplicate skip |
| `GET` | `/api/v1/photos` | JWT | `protect` | `photoController.getAllPhotos` | Limit `100`; excludes `isPrivate` & `isDeleted` |
| `POST` | `/api/v1/photos/delete-bulk` | JWT | `protect` | `photoController.deletePhotos` | Soft delete (`isDeleted: true`) |
| `GET` | `/api/v1/photos/trash` | JWT | `protect` | `photoController.getTrashPhotos` | Implemented |
| `POST` | `/api/v1/photos/restore` | JWT | `protect` | `photoController.restorePhotos` | Implemented |
| `DELETE` | `/api/v1/photos/empty-trash` | JWT | `protect` | `photoController.emptyTrash` | Hard delete; leaks `Face` docs/crops |
| `GET` | `/api/v1/privacy/alerts` | JWT | `protect` | `privacyFaceController.getPrivacyAlerts` | Missing `isDismissed: { $ne: true }` filter |
| `GET` | `/api/v1/privacy/vault` | JWT | `protect` *(missing Vault PIN token)* | `privacyFaceController.getVaultPhotos` | Implemented |
| `PATCH` | `/api/v1/privacy/:photoId/move-to-vault` | JWT | `protect` | `privacyFaceController.moveToVault` | Implemented |
| `PATCH` | `/api/v1/privacy/:photoId/remove-from-vault` | JWT | `protect` | `privacyFaceController.removeFromVault` | Implemented |
| `PATCH` | `/api/v1/privacy/:photoId/dismiss` | JWT | `protect` | `privacyFaceController.dismissAlert` | Unused in frontend UI |
| `GET` | `/api/v1/faces/people` | JWT | `protect` | `privacyFaceController.getPeople` | **Failing (`Face.aggregate` ObjectId bug); no UI** |
| `GET` | `/api/v1/faces/person/:personId` | JWT | `protect` | `privacyFaceController.getPersonPhotos` | Implemented backend; **no UI** |
| `PATCH` | `/api/v1/faces/person/:personId/rename` | JWT | `protect` | `privacyFaceController.renamePerson` | Implemented backend; **no UI** |
| `GET` | `/uploads/*` | **NONE** | Express `static` | `server.js` | **CRITICAL:** Unauthenticated static access |

### Flask AI Service (`http://localhost:5001`)
- `GET /health` -> `{ status: 'ok', service: 'PixMind AI Service', version: '1.0.0' }`
- `POST /ai/privacy-scan` -> Multipart `'image'` -> EasyOCR (`['en', 'hi']`, CPU) + `scan_text_for_privacy` -> `{ is_sensitive, findings, keyword_matches, ocr_text_length, ocr_detections }`
- `POST /ai/detect-faces` -> Multipart `'image'` -> InsightFace `buffalo_l` (CPU) -> saves crop JPEGs -> `{ face_count, faces: [{ index, bbox, confidence, embedding, crop_filename }] }`

*(Missing planned APIs: `/api/v1/albums/*`, `/api/v1/search/*`, `/api/v1/cleanup/*`, `/api/v1/events/*`, `/api/v1/memories/*`, `/api/v1/assistant/*`, plus AI `/ai/create-embedding`, `/ai/analyze-image`, `/ai/cleanup-score`.)*

---

## 5. Summary of Major Audit Conclusions

1. **Solid Working Foundation Exists:** Auth, Gallery, Lightbox, Trash Bin, EasyOCR Privacy Scanner, Privacy Vault tabs/PIN UI, and InsightFace backend extraction are real code (not empty scaffolding), with 5 uploaded photos and 2 face crops on disk confirming prior local execution.
2. **Large Gap Between Documentation & Reality:** Semantic Search (CLIP), Object Detection (YOLO), Cloud Storage (R2/S3), Albums, Image Optimization, Full EXIF, Perceptual Deduplication (`pHash`), Blur Detection, Events/Memories, and Automated Tests are **not yet built**, despite sidebar links and landing page claims.
3. **Five Concrete Defects & Security Risks Need Immediate Attention:**
   - Unauthenticated `/uploads` static serving & client-side-only Vault PIN enforcement.
   - `Face.aggregate` string-vs-`ObjectId` bug breaking all face grouping & people listing.
   - SVG upload MIME XSS vector & orphan `Face`/temp-file cleanup bugs.
   - `VITE_API_URL` / `/api/v1` mismatch across frontend pages and stale OTP signup navigation.
   - Missing `isDismissed: { $ne: true }` filter in `getPrivacyAlerts`.
4. **Team Ownership Conflict Must Be Resolved:** The supplied work-distribution slide conflicts with `project-context/` regarding Vaibhav's module (`02` Auth/Upload/Storage/Albums on slide vs. Face/Privacy in `project-context/`), and root docs (`README.md`, `architecture.md`, `review.md`, `PROGRESS.md`) contain three different team-number mappings.
