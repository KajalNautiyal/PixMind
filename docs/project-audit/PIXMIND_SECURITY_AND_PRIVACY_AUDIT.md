# PixMind — Security & Privacy Audit

**Audit Date:** 2026-12-09  
**Mode:** Static Security Audit (Read-Only; no fixes applied, no live exploitation, no credentials printed)  
**Baseline Reference:** [security.md](file:///c:/Users/Admin/Desktop/PixMind/security.md), [PIXMIND_MASTER_CONTEXT.md](file:///c:/Users/Admin/Desktop/PixMind/project-context/PIXMIND_MASTER_CONTEXT.md) (Section 4)

---

## 1. Security Findings Register (Severity-Ranked)

### Critical Severity

1. **Unauthenticated Public Access to All Uploaded Media & Face Crops (`/uploads`)**
   - **Evidence:** `backend/server.js` L54 mounts `app.use('/uploads', express.static(path.join(__dirname, 'uploads')))` with zero authentication or ownership verification.
   - **Impact:** Any user or unauthenticated party who obtains or guesses a file path (`/uploads/pixmind-...jpg` or `/uploads/faces/face_....jpg`) can download private photos, Privacy Vault documents (Aadhaar, PAN, cards), and extracted biometric face crops without logging in. Directly violates `security.md` ("private-by-default", "No public-read objects", IDOR protection).

2. **Privacy Vault PIN Enforcement Is Client-Side Only (Trivial Server Bypass)**
   - **Evidence:**
     - `VaultPinPad.jsx` L111–115 calls `POST /api/v1/auth/verify-vault-pin` and writes `sessionStorage.setItem('vaultUnlocked', ...)` locally in the browser.
     - `backend/routes/privacy.js` L7–15 only checks `protect` (normal login JWT). `GET /api/v1/privacy/vault`, `PATCH /:photoId/move-to-vault`, and `PATCH /:photoId/remove-from-vault` never require a vault unlock token or PIN verification.
   - **Impact:** Anyone with the user's standard auth token (or by inspecting DevTools / calling `/api/v1/privacy/vault` directly) bypasses the 4-digit Privacy Vault PIN completely.

### High Severity

3. **Broken User Isolation Bug (`Face.aggregate` String `userId` vs `ObjectId`)**
   - **Evidence:** `privacyFaceController.js` L252 (`findMatchingPerson`) and L308 (`getPeople`) run `Face.aggregate([{ $match: { user: req.userId / userId } }])`. `Face.user` is `ObjectId`, while JWT `req.userId` is a string; Mongoose does not auto-cast in `.aggregate()`.
   - **Impact:** Person grouping fails completely and `/api/v1/faces/people` returns empty results. *(Note: `Face.find` in `getPersonPhotos` L335 DOES auto-cast, so cross-user leakage did not occur there, though aggregation failure breaks biometric data retrieval/management).*

4. **Stored XSS Vector via Allowed SVG Uploads (`image/svg+xml`)**
   - **Evidence:** `backend/middleware/upload.js` L28 includes `'image/svg+xml'` in `ALLOWED_TYPES`. Uploaded files are saved cleanly with `.svg` extension (L21 `path.extname(safeName)`) and served raw via `express.static('/uploads')` (`server.js` L54). `UploadModal.jsx` L45 restricts client-side to JPEG/PNG/WEBP, but Multer accepts `.svg` via direct API calls.
   - **Impact:** An uploaded `.svg` containing embedded `<script>` executes arbitrary JavaScript in the backend origin context when navigated to directly.

5. **Python AI Service Has Zero Authentication & Saves Uncleaned Face Crops**
   - **Evidence:** `ai-service/app.py` (`@app.route('/ai/privacy-scan')`, `/ai/detect-faces`) has no API key, shared secret, or IP restriction. `app.py` runs on `host='0.0.0.0'` (L190). Additionally, `emptyTrash` in `photoController.js` L218–230 deletes `Photo` records and original files, **leaving `Face` embeddings and `uploads/faces/*.jpg` files orphaned on disk and in MongoDB**.
   - **Impact:** Violates `security.md` Section 10 ("Allow deleting a person/face profile", "Provide a way to remove associated recognition data") and Section 14 ("Secure Deletion").

6. **Dismissed Privacy Alerts Not Filtered Out**
   - **Evidence:** `privacy.js` L14 sets `isDismissed = true`, yet `getPrivacyAlerts` (`privacyFaceController.js` L21–26) omits `isDismissed: { $ne: true }` in the MongoDB filter.
   - **Impact:** Users cannot permanently dismiss false-positive sensitive document alerts.

### Medium Severity

7. **Missing Rate Limiting & Strict Validation on `set-vault-pin` / Weak PIN Checks**
   - **Evidence:** `backend/routes/auth.js` L46 (`POST /set-vault-pin`) omits `pinLimiter` and Zod validation. `authController.js` L362 and L386 validate with `!pin || String(pin).length !== 4 || isNaN(pin)`, which allows non-digit strings of length 4 like `"12.3"`, `"1e20"`, `"+123"`, or `" 123"`.

8. **MIME-Type Spoofing Risk (No Magic-Byte Inspection)**
   - **Evidence:** `backend/middleware/upload.js` L30–36 checks only `file.mimetype` (client-supplied Content-Type header), though `sharp(file.path).metadata()` downstream in `photoController.js` L27 will throw on non-image payloads *after* Multer already wrote them to `uploads/`. Failed Sharp runs or duplicate-hash skips leave files orphaned in `backend/uploads/`.

9. **Registration OTP Verification Bypassed in Production Path**
   - **Evidence:** `authController.js` L28 hardcodes `isVerified: true` ("Skip OTP verification") with `Signup.jsx` still navigating to `/verify-otp`.
   - **Impact:** Any valid-format email on the 13 allowed domains can register and log in immediately without proving email ownership.

10. **Missing Rate Limits on Photo Uploads, AI Scans & Gallery Queries**
    - **Evidence:** `routes/photo.js`, `routes/privacy.js`, and `routes/face.js` have **zero rate limiting** (`express-rate-limit` is only on `routes/auth.js`), contradicting `security.md` Section 13 ("Rate-limit: uploads, expensive AI endpoints"). Each upload spawns CPU-heavy EasyOCR + InsightFace calls.

11. **Missing Token Revocation / Audit Logging**
    - **Evidence:** `security.md` Section 15 requires `audit_logs` for `LOGIN_SUCCESS`, `LOGIN_FAILED`, `PHOTO_UPLOADED`, `PHOTO_DELETED`, `PRIVACY_FINDING_*`, `PASSWORD_CHANGED`. Zero audit logs exist in code; JWTs remain valid for 7 days (`JWT_EXPIRES_IN=7d`) after password reset.

12. **Information Leakage in Development Error Responses & Raw `matched_text` Return**
    - **Evidence:** `authController.js`, `photoController.js`, `privacy_scanner.py` L122 (`'matched_text': matched_text` returned over HTTP from Flask to Node before Node drops it). `photoController.js` L78 returns raw `error: error.message` unconditionally regardless of `NODE_ENV`.

### Low / Informational

13. **Dependency / Runtime & Config Observations**
    - **Secrets hygiene:** `.gitignore` and `backend/.gitignore` properly exclude `.env`. No hardcoded DB URIs, JWT secrets, or SMTP passwords were found in source files. *(Values in local `backend/.env` were NOT read or printed).*
    - **CORS configuration:** Restricted to `localhost:5173`, `localhost:5174`, `localhost:3000` (`server.js` L29) — safe for local dev, needs env configurability for production.
    - **Unrestricted `resetPasswordSchema` OTP regex:** `validate.js` L50 omits `.regex(/^\d+$/)` on `resetPasswordSchema.otp` (unlike `otpSchema` on L37).
    - **Dependency vulnerability audit (`npm audit` / `pip-audit`):** Not executed due to offline sandbox and strict read-only audit constraints.

---

## 2. Biometric & Privacy Audit (Face Recognition & Privacy Module)

Evaluating the current `Face` and `Privacy` implementation against `security.md` (Sections 9–10) and `PIXMIND_MASTER_CONTEXT.md` (Section 4):

| Requirement | Current Implementation | Gap / Risk |
|---|---|---|
| **User Consent & Opt-Out** | Auto-runs face detection & OCR on **every uploaded image** in `triggerAIScan` (`photoController.js` L63). | No user consent toggle or opt-out for biometric processing (`Face` embeddings). |
| **Biometric Embedding Storage** | Stored as plaintext `512`-float arrays in `Face.embedding` (`Face.js` L25–28). | No encryption at rest beyond Atlas storage defaults; no `modelVersion` recorded on `Face` records (`architecture.md` requires `model version`). |
| **API Leakage of Embeddings** | `getPeople`, `getPersonPhotos` do not return `embedding` arrays in JSON responses (`privacyFaceController.js`). | **Good:** Embeddings are not leaked to frontend. *However*, `/uploads/faces/*` crop JPEGs ARE publicly reachable without auth! |
| **User-Level Isolation** | `getPersonPhotos` & `renamePerson` scope by `{ user: req.userId }`. `findMatchingPerson` & `getPeople` attempt `{ user: userId }` in `Face.aggregate`. | Broken `ObjectId` cast in `Face.aggregate` breaks grouping and people listing. |
| **Right to Delete / Cascade Deletion** | `emptyTrash` deletes `Photo` only. No `DELETE /api/v1/faces/person/:personId` endpoint exists. | Orphaned biometric embeddings and face crop JPEGs remain after photo deletion. |
| **Sensitive Document Masking & Advisory Language** | `privacy_scanner.py` masks detected numbers (`XXXX XXXX 1234`, `XXXXX1234X`) before DB storage; `PhotoModal` & `PrivacyVault` require explicit click to vault. | `PhotoModal.jsx` and `PrivacyVault.jsx` display full un-masked thumbnails on hover/open (`group-hover:blur-0`), and `/uploads/...` bypasses vault privacy completely. |
| **Prompt Injection / OCR Trust** | No LLM currently consumes OCR text (`ai-service` only runs regex). | Safe today; sanitize OCR text strictly before adding Phase 3 LLM captions/assistant. |
