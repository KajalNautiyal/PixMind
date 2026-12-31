# PixMind — Complete Implementation Status & AI/Algorithm Audit

**Audit Date:** 2026-12-09  
**Branch Audited:** `feature/ui-enhancements` (`cb5b46d` + local unstaged changes)  
**Scope:** Feature-by-feature audit comparing historical context (`project-context/*`) and root docs (`prd.md`, `architecture.md`, `PROGRESS.md`, `README.md`) against observed source code.

---

## Status Classification Key

- **Implemented and runtime-verified** — Source code exists and observed runtime behavior/artifacts prove execution on this machine.
- **Implemented but not runtime-verified** — Source code exists end-to-end, but execution was not verified during this read-only audit.
- **Partially implemented** — Some layers or sub-features exist, while key requirements or UI/API links are missing.
- **Implemented but not integrated** — Backend/AI/UI exists, but another layer does not wire to it.
- **Implemented but currently failing** — Code exists with identifiable defects causing wrong or broken behavior.
- **Placeholder or mock implementation** — UI element or stubbed field without backing logic.
- **Planned but not implemented** — Specified in docs/context with zero code implementation.
- **Deferred or rejected** — Explicitly pushed out of current scope or dropped in historical context.
- **Unknown or insufficient evidence** — Cannot verify without runtime/external access.

---

## 1. Feature-by-Feature Implementation Matrix

| # | Feature | Status | Historical Requirement | Actual Implementation & Evidence | Missing Components / Known Issues |
|---|---|---|---|---|---|
| 1 | **User Registration** | **Implemented but currently failing** | Register + email OTP (`prd.md`, `README.md`) | `backend/controllers/authController.js` (`register`, L9–49) creates `User` with `isVerified: true`; `Signup.jsx` calls `authAPI.register` + navigates to `/verify-otp` (L84–86). | OTP sending intentionally skipped in `register()`, breaking flow when `Signup.jsx` redirects to `/verify-otp`. |
| 2 | **Email Verification & Resend OTP** | **Implemented but not integrated** | 6-digit OTP via Gmail SMTP (`README.md`) | `authController.js` (`verifyOTP`, `resendOTP`, L55–166), `mailer.js`, `VerifyOTP.jsx`, `routes/auth.js`. | Because `register()` sets `isVerified: true`, newly registered users get `400 Email already verified` if they attempt `verify-otp` / `resend-otp`. Also `VerifyOTP.jsx` L90 routes to `/login` after saving token. |
| 3 | **Login & JWT Authentication** | **Implemented but not runtime-verified** | JWT auth, bcrypt hashing, rate limiting (`prd.md`, `security.md`) | `authController.js` (`login`, `getMe`), `middleware/auth.js` (`protect`), `middleware/validate.js` (Zod), `Login.jsx`, `ProtectedRoute.jsx`, `GuestRoute.jsx`, `services/api.js`. | No refresh tokens; `ProtectedRoute` verifies via `/auth/me` on mount; not executed in this read-only audit. |
| 4 | **Password Recovery (Forgot / Reset)** | **Implemented but not runtime-verified** | Email OTP reset flow (`authController.js`) | `forgotPassword` & `resetPassword` (`authController.js` L263–353), `ForgotPassword.jsx`, `ResetPassword.jsx`. | `ResetPassword.jsx` L70 uses blocking `alert()` instead of `toast`; `resetPasswordSchema` omits regex `/^\d+$/` check on `otp`. |
| 5 | **Multi-Photo Upload** | **Partially implemented** | Up to multi-photo upload -> S3/R2 signed URL -> async AI jobs | `routes/photo.js` (`upload.array("images", 10)`), `middleware/upload.js`, `photoController.js` (`uploadPhoto`), `UploadModal.jsx`. | Local disk storage instead of S3/R2; synchronous Sharp + MD5 loop; Multer accepts `.gif/.svg/.bmp/.tiff` while `UploadModal` accepts only `jpeg/png/webp`; `UploadModal` L93 uses `alert()`. Runtime artifacts (`5` `pixmind-*` files in `backend/uploads/`) confirm uploads ran previously. |
| 6 | **Cloud Storage (AWS S3 / Cloudflare R2)** | **Planned but not implemented** | S3 (`prd.md`, `architecture.md`) or R2 (`PIXMIND_REPORT_ANALYSIS_CONTEXT.md`) private bucket + signed URLs | No S3/R2 SDK in `backend/package.json`; `photoController.js` stores `url: /uploads/${file.filename}` on local disk. | Entire S3/R2 bucket, SDK integration, private ACL, and signed URL issuance missing. |
| 7 | **Photo Gallery & Lightbox** | **Partially implemented** | Gallery, detail modal, favorite, archive, download, search (`design.md`, `prd.md`) | `Home.jsx` grid + Lightbox `PhotoModal.jsx` (Esc/Arrow keys, delete, move to vault) + legacy `PhotoManager.jsx`. | Hardcoded `.limit(100)` without pagination; `isFavorite`/`isArchived` fields exist in `Photo.js` but have no API/UI; no Download button; `API_URL` mismatch (`VITE_API_URL` includes `/api/v1` in `api.js` vs base origin in `Home.jsx`/`PhotoModal.jsx`). |
| 8 | **Trash Bin (Soft Delete / Restore / Empty)** | **Partially implemented** | Soft deletion + 30-day retention (`PROGRESS.md`) | `photoController.js` (`deletePhotos`, `getTrashPhotos`, `restorePhotos`, `emptyTrash`), `TrashBin.jsx`. | Frontend shows "30 days left", but **no backend cron/TTL deletion exists**; `emptyTrash` leaves orphaned `Face` records & `uploads/faces/*` crop files. |
| 9 | **Privacy Scanner (EasyOCR + Regex)** | **Implemented but not runtime-verified** | Detect Aadhaar, PAN, Passport, Card, etc. (`PIXMIND_MASTER_CONTEXT.md`, `privacy.md`) | `ai-service/app.py` (`/ai/privacy-scan`), `ai-service/privacy_scanner.py`, `privacyFaceController.js` (`triggerAIScan`). | Uses regex + context keywords on CPU (`gpu=False`); educational context keywords flag false positives easily; not benchmarked or runtime-tested in this audit. |
| 10 | **Privacy Vault & PIN Protection** | **Partially implemented** | Hidden vault, alert confirmation, masked numbers, strict access control (`security.md`, `design.md`) | `routes/privacy.js`, `privacyFaceController.js`, `PrivacyVault.jsx`, `VaultPinPad.jsx`, `authController.js` (`setVaultPin`, `verifyVaultPin`, `checkVaultPinStatus`). | 1) Vault PIN is **client-side UI gate only** (`sessionStorage.setItem('vaultUnlocked', ...)`): `/api/v1/privacy/vault` only checks login JWT. 2) `getPrivacyAlerts` ignores `isDismissed: true`. 3) No Dismiss button in UI. 4) `/uploads/*` is unauthenticated static hosting. |
| 11 | **Face Detection & Alignment** | **Partially implemented** | RetinaFace/SCRFD face detection + alignment + crops (`PIXMIND_MASTER_CONTEXT.md`) | `ai-service/app.py` (`/ai/detect-faces`) uses InsightFace `buffalo_l`, saves 20px-padded JPEG crops to `backend/uploads/faces/`. Runtime evidence: 2 crop files exist in `backend/uploads/faces/`. | No minimum confidence filter on detected faces; no image deletion cleanup for face crops; Python service lacks auth/shared secret. |
| 12 | **Face Recognition & Grouping (People)** | **Implemented but currently failing** (also **Not integrated** with Frontend) | Embeddings, similarity matching / DBSCAN clustering, People page, rename/merge/split | `privacyFaceController.js` (`findMatchingPerson`, `getPeople`, `getPersonPhotos`, `renamePerson`), `routes/face.js`, `models/Face.js`. | **Critical Bug:** `Face.aggregate` in `findMatchingPerson` (L252) & `getPeople` (L308) matches `user: userId` (string) against `ObjectId`, returning empty results and breaking clustering & `/faces/people`. **Zero frontend UI** exists for People/Faces; no merge/split/delete-person API. |
| 13 | **Duplicate Detection & Cleanup** | **Partially implemented** | Exact hash + perceptual hash (`pHash`) + blur (`Laplacian`) + best shot + review UI (`PIXMIND_MASTER_CONTEXT.md`) | Exact MD5 hash (`md5-file`) skips exact duplicate during upload (`photoController.js` L30–39). `Home.jsx` & `ReviewDuplicatesModal.jsx` render hash stacks. | Upload skipping + `{ user, hash }` unique index (`Photo.js` L86) means duplicate stacks cannot occur via new uploads; `pHash` and blur/dark detection are absent; `/dashboard/cleanup` route is 404. |
| 14 | **Photo Metadata Extraction** | **Placeholder or mock implementation** | Full EXIF (camera, lens, timestamp, GPS coordinates, reverse geocoding) | `photoController.js` (L27, L49–54) saves `width`, `height`, `camera: metadata.model || "Unknown"`, `location: "Unknown"`. | Sharp `.metadata()` does not parse EXIF camera/GPS into `metadata.model` cleanly without an EXIF parser; `location` is hardcoded `"Unknown"`; no `takenAt`/EXIF date field or edit UI. |
| 15 | **Image Optimization & Thumbnails** | **Planned but not implemented** | Sharp compression, multi-size thumbnails, storage savings (`PROGRESS.md`, `PIXMIND_MASTER_CONTEXT.md`) | `sharp` is installed in `backend/`, used only for `.metadata()` read in `photoController.js` L27. | No compression, WebP/AVIF conversion, or thumbnail generation exists. |
| 16 | **Album Management** | **Planned but not implemented** | Create/edit/delete albums, add/remove photos (`prd.md`, `architecture.md`) | Sidebar link `/dashboard/albums` exists in `DashboardLayout.jsx` L90. | No `Album` model, routes, controller, or frontend page; route returns 404. |
| 17 | **AI Semantic Search & Object Detection** | **Planned but not implemented** | CLIP/SigLIP embeddings, YOLO object detection, MongoDB Atlas Vector Search (`architecture.md`) | Sidebar link `/dashboard/search` + header input placeholder in `DashboardLayout.jsx`; `Photo.js` has unused `aiTags: [String]`. | `torch`/`CLIP`/`YOLO` are not wired (nor is `clip`/`ultralytics` in `requirements.txt` or `venv`); no embeddings on `Photo`; no `/api/v1/search` route; search route is 404. |
| 18 | **Event Clustering, Memories & AI Assistant** | **Planned but not implemented** | Events, timeline, LLM memory generation, conversational AI assistant (`prd.md`, `architecture.md`) | Sidebar link `/dashboard/memories` in `DashboardLayout.jsx` L91; Landing page marketing card (`Landing.jsx` L205–221). | No models, routes, AI endpoints, or pages exist; `/dashboard/memories` returns 404. |
| 19 | **Offline Sync / Family Sharing / Audit Logs** | **Planned / Deferred** | Family groups, audit logs (`architecture.md`, `security.md`), offline mode (`PIXMIND_MASTER_CONTEXT.md`) | None. | No `audit_logs`, `family_groups`, offline IndexedDB cache, or sharing endpoints exist. |
| 20 | **Automated Test Suite** | **Planned but not implemented** | Unit, integration, E2E tests (`review.md`, `rules.md`) | Test packages declared (`jest`/`supertest`, `vitest`/`@testing-library/react`, `pytest`). | Zero application test files exist in `backend/`, `frontend/`, or `ai-service/`. |

---

## 2. Technology Stack Verification

| Layer | Technology | Role & Where Used | Integration Status | Matches Historical Plan? |
|---|---|---|---|---|
| **Frontend Core** | React `19.2.8`, Vite `8.2.2`, React Router `7.18.2` | SPA runtime & routing (`frontend/package.json`, `src/App.jsx`) | **Actively Integrated** | Yes |
| **Styling & Motion** | Tailwind CSS `4.3.3` (`@tailwindcss/vite`), Framer Motion `13.1.1`, Lucide React `1.34.0` | Styling, animations, icons across `frontend/src/` | **Actively Integrated** | Yes |
| **UI Feedback / Forms** | `react-hot-toast` `2.6.0`, Axios `1.20.0`, Zod `4.4.3` (frontend) | Notifications (`Home`, `PrivacyVault`, `TrashBin`) & HTTP client (`api.js`). *Note:* Frontend `zod` is installed in `package.json` but **unused** in `src/` | Axios/Toast **Integrated**; Frontend `zod` **Unused** | Partially (Zod used only in backend) |
| **Charts** | `recharts` `3.10.1` | Installed in `frontend/package.json` | **Unused** (zero imports in `src/`) | Planned for analytics |
| **Backend Core** | Node.js (`v25.6.0` locally), Express `5.2.1`, Mongoose `9.9.4` | REST API & MongoDB ODM (`backend/server.js`, `models/*`) | **Actively Integrated** | Yes |
| **Security Middleware** | `helmet` `8.3.0`, `cors` `2.8.6`, `express-rate-limit` `8.7.0`, `zod` `4.4.3`, `bcrypt` `6.0.0`, `jsonwebtoken` `9.0.3` | HTTP security, rate limits, auth validation (`server.js`, `routes/auth.js`, `validate.js`, `User.js`, `auth.js`) | **Actively Integrated** (gaps on Vault & `/uploads`) | Yes |
| **Media & Email** | `multer` `2.3.0`, `sharp` `0.35.4`, `md5-file` `5.0.0`, `nodemailer` `9.0.6`, `axios` `1.20.0`, `form-data` `4.0.6`, `uuid` `14.0.2` | Local upload, dimension read, MD5 dedupe, OTP email, HTTP multipart to Flask, person UUIDs | **Integrated** (`sharp` metadata-only, no optimization) | Partial (local disk instead of S3/R2) |
| **Python Runtime & Web** | Python `3.14.7` (`ai-service/venv`), Flask `3.1.3`, `flask-cors` `6.0.5`, `python-dotenv` `1.2.4` | Flask app (`app.py`, `config.py`). *Note:* `flask-cors` is listed in `requirements.txt` & installed, **not imported** in `app.py` | Flask/dotenv **Integrated**; `flask-cors` **Unused** | Yes |
| **OCR & Privacy** | `easyocr` `1.7.2` (pulls `torch 2.14.1`, `torchvision 0.29.1`, `scikit-image`, `scipy`), `re` | `app.py` (`get_ocr_reader`), `privacy_scanner.py` | **Actively Integrated** | Yes |
| **Face CV** | `insightface` `2.1`, `onnxruntime` `1.31.0`, `opencv-python-headless` `5.0.0.93` (+ `opencv-python`), `numpy` `2.5.4` | `app.py` (`get_face_app` loading `buffalo_l` on CPU) | **Partially Integrated** (broken Mongo aggregation downstream) | Yes |
| **Clustering / Imaging** | `scikit-learn` `1.9.1`, `pillow` `12.3.0` | Declared in `ai-service/requirements.txt` & installed in `venv`, **not imported** in `app.py` or `privacy_scanner.py` | **Unused** | Planned (DBSCAN, Pillow metadata/hashing) |
| **Missing AI Models** | `CLIP`, `YOLO` / `ultralytics`, `imagehash` | Referenced in `README.md`, `PROGRESS.md`, `project-context/` | **Not Installed / Not Implemented** | Divergence from plan |
| **Testing / Formatting Tools** | `jest`, `supertest`, `eslint`, `prettier`, `vitest`, `jsdom`, `@testing-library/*`, `oxlint`, `pytest`, `ruff`, `black` | Declared in `package.json` / `requirements.txt` | **Installed Only** (no test suites written) | Behind plan |

---

## 3. Detailed AI/ML & Computer Vision Algorithm Audit

### A. Sensitive Document OCR & Pattern Scanner
- **Models & Algorithms:** `EasyOCR` (`easyocr.Reader(['en', 'hi'], gpu=False)`) + Python `re` regexes + context keyword matching (`privacy_scanner.py`).
- **Implementation:** `ai-service/app.py` (L26–34, L66–110) and `ai-service/privacy_scanner.py` (L1–139).
- **Working Principle:** Decodes uploaded image bytes with OpenCV `cv2.imdecode` -> passes image matrix to `reader.readtext(img)` -> joins all detected text blocks with `' '` -> runs `scan_text_for_privacy(full_text)`:
  - Checks `educational_document` keywords (`statement of marks`, `board of`, `university`, `roll no`, `examination`, `passing certificate`, `degree`) with confidence `0.90`.
  - Runs regexes with negative lookbehinds/lookaheads for `aadhaar` (`\d{4}\s?\d{4}\s?\d{4}`), `aadhaar_vid` (`4x4` digits + `aadhaar` context), `pan` (`[A-Z]{5}\d{4}[A-Z]`), `credit_card` (`4x4` digits + bank context), `passport` (`[A-Z]\d{7}`), `driving_license` (`[A-Z]{2}\d{2}\s?\d{11}`), `voter_id` (`[A-Z]{3}\d{7}`) at hardcoded `confidence: 0.95`.
- **Observations & Limitations:**
  - `CONFIDENCE` values (`0.90` / `0.95`) are **hardcoded constants**, not OCR character probabilities (`result[2]` is discarded on `app.py` L96).
  - Running `easyocr` on CPU (`gpu=False`) downloads ~200MB weights on first call and can exceed the 30s Axios timeout (`privacyFaceController.js` L172) on cold start or large images.
  - Educational document rule matches any photo/meme containing a single word like `"university"` or `"degree"`.
  - Passport (`[A-Z]\d{7}`) and Voter ID (`[A-Z]{3}\d{7}`) do not check context keywords, risking false positives on serial numbers, product SKUs, or random alphanumeric labels.
  - `privacy_scanner.py` returns `matched_text` (unredacted string) in JSON alongside `redacted_text`, though `privacyFaceController.js` L176–181 drops `matched_text` before persisting to `Photo.privacyFindings`.

### B. Face Detection, Alignment, Embedding & Matching
- **Model Pack:** InsightFace `FaceAnalysis(name='buffalo_l', providers=['CPUExecutionProvider'])` prepared with `ctx_id=0, det_size=(640, 640)` (`ai-service/app.py` L43–47). *(Within InsightFace's standard `buffalo_l` pack, detection/alignment typically wraps SCRFD and recognition uses a ResNet-based ArcFace ONNX model; exact sub-model filenames in downloaded cache were not verified).*
- **Working Principle:**
  1. `ai-service` `/ai/detect-faces` receives multipart `'image'`, decodes via `cv2.imdecode`, calls `face_app.get(img)`.
  2. For each detected face, crops `img` with `pad = 20` px (`app.py` L150–155), writes JPEG to `backend/uploads/faces/face_<12hex>.jpg`, returns `{ index, bbox: [x1,y1,x2,y2], confidence: float(face.det_score), embedding: face.embedding.tolist(), crop_filename }`.
  3. Node backend (`privacyFaceController.js` L198–221) iterates detected faces, calls `findMatchingPerson(userId, faceData.embedding)` -> creates `Face` doc.
  4. `findMatchingPerson` (`privacyFaceController.js` L247–273) computes brute-force cosine similarity against 1 representative embedding (`$first`) per `personId` using `THRESHOLD = 0.6` (strictly matching `Config.FACE_SIMILARITY_THRESHOLD = 0.6`). If none >= `0.6`, assigns `person_${uuidv4().slice(0, 8)}`.
- **Critical Defects & Limitations:**
  - **Broken User Scope in `Face.aggregate`:** Both `findMatchingPerson` (L252) and `getPeople` (L308) pass string `userId` / `req.userId` to `$match: { user: ... }` without `new mongoose.Types.ObjectId(...)`. Because `Face.user` is `ObjectId`, `$match` yields `[]` in MongoDB! Therefore every face receives a brand-new `personId` and `/api/v1/faces/people` returns `count: 0`.
  - **No Detection Threshold / Quality Filter:** Low-score false detections (e.g., `det_score < 0.5`) or tiny blurry faces are stored and cropped without filtering.
  - **Single-Prototype Greedy Matching:** Comparing only against `$first` embedding rather than centroid or DBSCAN (`scikit-learn` is installed in `ai-service` but unused) causes cluster drift/splitting across poses and lighting.
  - **No Accuracy Evaluation:** No LFW/self-collected precision, recall, FAR, FRR, or F1 metrics have been measured; do not assume any threshold benchmark without testing.

### C. Deduplication & Hashing
- **Algorithm:** Exact byte-level MD5 hashing via `md5-file` (`photoController.js` L30).
- **Status:** Works only to reject identical byte-for-byte re-uploads by the same user (`Photo.js` unique index `{ user: 1, hash: 1 }`).
- **Missing:** Perceptual hashing (`pHash` / `dHash` / `imagehash`), near-duplicate similarity grouping (WhatsApp re-compressed copies, crops, edited variants), Laplacian blur score, dark/exposure detection, and best-shot selection.

### D. Planned AI Models Currently Absent
- **CLIP / SigLIP** (semantic text-to-image & image-to-image vector embeddings) — **0% implemented**.
- **YOLO / Ultralytics** (object detection labels) — **0% implemented**.
- **LLM Memory Captioning / Narrative / Assistant** — **0% implemented**.
- **MongoDB Atlas Vector Search Index** — **0% implemented** (no vector field on `Photo.js`, no search index).
