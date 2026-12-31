# PixMind — Context Handoff Document (for ChatGPT Master Chat)

- **Audit Date:** 2026-12-09 (`2026-12-09T20:45:58+05:30`)
- **Repository:** `https://github.com/KajalNautiyal/PixMind.git`
- **Local Workspace:** `c:\Users\Admin\Desktop\PixMind`
- **Checked-Out Branch:** `feature/ui-enhancements`
- **Local Commit Identifier (`HEAD`):** `cb5b46d` (`cb5b46d5019c83560e249b2487efe89fda25e4f9`, 2026-09-07)
- **Local `main`:** `97e8cdd` (1 commit ahead of cached `origin/main` at `656a260`)
- **Audit Scope & Mode:** Strict read-only inspection and audit of all accessible workspace source files, configuration templates, directory layout, Git state, historical context files, and team slide. Zero application source files modified; zero Git writes; zero database modifications.

---

## 1. Resources Analyzed

1. **Local Source Codebase:**
   - `backend/` (`server.js`, `config/db.js`, `models/*`, `routes/*`, `controllers/*`, `middleware/*`, `utils/mailer.js`, `package.json`, `.env.example`)
   - `ai-service/` (`app.py`, `config.py`, `privacy_scanner.py`, `requirements.txt`, `venv` package inventory)
   - `frontend/` (`src/App.jsx`, `services/*`, `layouts/*`, `components/*`, `pages/*`, `index.css`, `vite.config.js`, `package.json`, `.oxlintrc.json`)
2. **Root Documentation:** `README.md`, `PROGRESS.md`, `prd.md`, `architecture.md`, `design.md`, `security.md`, `review.md`, `rules.md`.
3. **Historical Context (`project-context/`, untracked):** `PIXMIND_MASTER_CONTEXT.md`, `PIXMIND_MAIN_PROJECT_CONTEXT.md`, `PIXMIND_REPORT_ANALYSIS_CONTEXT.md`, `PIXMIND_TECH_STACK_CONTEXT.md`.
4. **Team Distribution Slide:** Supplied 4-owner visual slide (`01 Kajal Nautiyal`, `02 Vaibhav Rajput`, `03 Kashish Shah`, `04 Jatin Thapliyal`).

---

## 2. Executive Summary of Findings

- **Actual Implementation State:** PixMind is a working **Phase 0 / partial Phase 1–2 vertical slice** comprising JWT Auth (OTP skipped on signup), Multer local multi-upload, MD5 exact-duplicate rejection, Sharp dimension extraction (`width`/`height` only), Soft-Delete Trash Bin UI/API, EasyOCR sensitive-document scanning (`privacy_scanner.py`) + Privacy Vault UI/PIN pad, and an InsightFace `buffalo_l` face-detection backend.
- **Zero Automated Tests:** Despite `jest`, `supertest`, `vitest`, and `pytest` being installed/declared, **no application test files exist**.
- **Critical Code & Security Defects Discovered:**
  1. `Face.aggregate` in `privacyFaceController.js` matches string `userId` against `ObjectId`, silently returning empty results and breaking face clustering + `/api/v1/faces/people`.
  2. `/uploads/*` is served publicly without authentication (`server.js` L54), exposing private Vault photos and biometric face crops; Vault PIN is enforced only via client `sessionStorage`.
  3. Frontend mixes `VITE_API_URL` (`/api/v1` vs bare origin), breaking image URLs if configured cleanly; 4 dashboard sidebar links (`/search`, `/albums`, `/memories`, `/cleanup`) route to 404; no Frontend UI exists for Faces/People.
  4. Duplicate upload skipping leaves orphaned Multer files; `upload.js` allows `image/svg+xml` (XSS risk); `emptyTrash` leaves orphaned `Face` embeddings/crops; `getPrivacyAlerts` fails to filter `isDismissed: true`.
- **Major Divergences from Historical Planning:**
  - Storage: Planned **AWS S3** or **Cloudflare R2** -> currently **Local Disk (`backend/uploads/`)**.
  - AI Stack: Planned **CLIP + YOLO + InsightFace + EasyOCR + PyTorch** -> currently **EasyOCR + InsightFace `buffalo_l` only** (`CLIP` and `YOLO`/`ultralytics` are absent from `requirements.txt` and `venv`).
  - Database: Planned **13 collections + Atlas Vector Search** -> currently **3 models (`User`, `Photo`, `Face`)**.

---

## 3. Critical Unresolved Decisions Requiring Team Confirmation

1. **Team Ownership Matrix Conflict:**
   - The supplied slide assigns **Vaibhav Rajput (`02`)** -> Authentication, Upload & Cloud Storage, Albums; **Jatin Thapliyal (`04`)** -> Face Recognition, Face Grouping, Privacy Controls.
   - `project-context/*` docs state **Vaibhav Rajput** owns **Face Recognition and Privacy**.
   - Root docs (`README.md`, `architecture.md`, `review.md`, `PROGRESS.md`) themselves disagree on Member 4 (Optimization/Metadata vs. Memory Intelligence).
   - **Action:** Confirm which ownership split is final and update all docs to match.
2. **Cloud Object Storage Provider:** Finalize **Cloudflare R2** (latest report drafts) vs. **AWS S3** (`README.md`, `prd.md`, `architecture.md`) before writing upload/signed-URL code.
3. **OTP Policy on Registration:** Decide whether registration OTP via Gmail SMTP (`authController.register`) should be re-enabled for demo/production or whether `/verify-otp` navigation in `Signup.jsx` should be removed.
4. **Academic MVP Scope Boundary:** Decide whether Phase 3 (Events, Memories, LLM Assistant) remains out-of-scope for current release or mandatory for final-year viva.

---

## 4. Missing Information & Runtime Verification Limitations

- **No Live GitHub Network Access in Sandbox:** `git ls-remote origin` failed (`Could not resolve host: github.com`). Remote comparison reflects cached `origin/*` refs (`origin/main` at `656a260`, `origin/feature/ui-enhancements` at `cb5b46d`), not live GitHub state today.
- **No Live Execution / Test Run Performed:** Per strict audit-only instructions, Node (`5000`), Flask (`5001`), and Vite (`5173`) were not started, MongoDB Atlas queries were not run, and EasyOCR/InsightFace accuracy/latency metrics were not measured.
- **Unavailable External Artifacts:** Final report PDF (`PixMind_Final_Dataset_Corrected_Phase2_Spacing_TableColorChanged.pdf`) and any uncommitted work on teammates' local machines were not present in the workspace.
- **Unexamined Stash:** `stash@{0}: WIP on main: dfd3f88` exists locally and was left untouched.

---

## 5. Generated Audit Documentation Inventory (`docs/project-audit/`)

1. `PIXMIND_ANTIGRAVITY_MASTER_CONTEXT.md` — Comprehensive baseline, stack, architecture + Mermaid diagrams, API contract, conclusions.
2. `PIXMIND_CODEBASE_MAP.md` — Full directory map, backend/AI/frontend inventory, dead/disconnected code register.
3. `PIXMIND_IMPLEMENTATION_STATUS.md` — 20-feature status matrix (9-level taxonomy), technology verification, AI/CV algorithm deep-dive.
4. `PIXMIND_SETUP_AND_RUN_GUIDE.md` — Windows installation, `.env` keys (no secrets), `npm.cmd` PowerShell note, 3-terminal run commands, troubleshooting.
5. `PIXMIND_SECURITY_AND_PRIVACY_AUDIT.md` — 13 security/privacy findings ranked by severity + biometric face-data privacy review.
6. `PIXMIND_PENDING_TASKS_AND_ROADMAP.md` — Ownership conflict table, P0–P3 roadmap, dedicated Face Recognition & Privacy roadmap, safe testing plan.
7. `PIXMIND_GIT_AND_CHANGE_HISTORY.md` — Branches, full commit log (`f452105` -> `cb5b46d`), uncommitted diffs, stash & remote check limitations.
8. `PIXMIND_CONTEXT_HANDOFF.md` — This structured transfer manifest.

---

## 6. Instructions for Receiving AI Assistant (ChatGPT Master Chat)

When consolidating these documents with `PIXMIND_MASTER_CONTEXT.md`:
1. **Treat source-code observations in `docs/project-audit/*` as ground truth for what is currently built**, superseding older guesses or unverified chat claims.
2. **Preserve status distinctions:** Separate *implemented & observed in code*, *runtime-verified*, *planned in PRD/report*, and *not yet implemented*. Never mark features complete because they appear in `PROGRESS.md`, `README.md`, or `Landing.jsx`.
3. **Do not silently resolve conflicts:** Prompt the user to confirm (a) Team Ownership (Slide vs `project-context/`), (b) Cloudflare R2 vs AWS S3, and (c) Registration OTP enforcement before writing implementation code for those areas.
4. **Prioritize `P0` defects first** (`Face.aggregate` `ObjectId` fix, `/uploads` + Vault PIN security, `VITE_API_URL` standardization, alert dismissal, orphan file cleanup) before implementing `P1` features.
5. **Respect safety & accuracy:** Never fabricate model accuracy numbers, dataset results, or test pass counts. Require user approval before modifying files, DB state, or Git branches.
