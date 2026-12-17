# Nithish Prodduturi — Portfolio (PRD)

## Original problem statement (summary of the owner's words)
Production-ready, award-worthy interactive portfolio for Nithish Prodduturi, multidisciplinary visual designer & video editor, Hyderabad. "From pixels to public spaces" editorial direction (ivory / near-black / orange). Real work only, secure single-owner admin, persistent media, PDF flipbooks, contact enquiries with real email alerts.

Refinement brief: refine, don't rebuild; Recruiter removed; gallery-first Work page with six groups; refined pages; fonts Space Grotesk / Manrope / Instrument Serif Italic.

Case-study brief (latest): integrate the owner's 39 case studies (matched by project URL) into existing project pages — new titles, brand, deliverable, overview, creative challenge, design approach, interactive colour palette (HEX from artwork, flagged for review when unsure), typography, layout & composition, design principles, design outcome; Mom's Mix palette marked client-specified; full admin editing (colours, picker, reorder, principles, section toggles, drafts/preview). No new pages, no changes to Home/About/Services/Contact.

## Architecture
React (CRA) + FastAPI + MongoDB. Emergent Object Storage (media), Emergent managed email. Single-owner email+password admin (JWT cookie). PDFs rendered server-side (PyMuPDF) → page-flip reader. Project `case` dict: category, challenge, approach, palette[{name,hex,purpose,review}], client_palette, typography, layout, fonts[], principles[], outcome, hidden[]. Brand = `client`, Deliverable = `deliverables` (string), Overview = `description`.

## Implemented
- Initial build, Wix import (21) + supplied assets (39 projects total).
- Refinement pass (Work page, nav, homepage type, Services, Contact, admin needs-details, flipbook pinch).
- 2026-12-16: Case studies — `backend/import_case_studies.py` (backup in `backend/backups/projects-20261216T195502.json`), all 39 populated; HEX sampled from artwork/PDF pages/video frames (review flags on ~17 uncertain colours, admin-only). New `components/project/CaseStudy.jsx` + `admin/CaseEditor.jsx`; project page reordered; Back to Work restores last gallery URL (Work & category pages); prev/next never duplicates; hidden blocks/sections and review flags stripped from public API.
- 2026-12-16: Added "Pink Saree" video (Motion Graphics, published) → 40 projects. import_assets.py now skips by title or slug (renamed titles previously caused duplicates; 17 accidental duplicates purged, Vedmantra Logo (artboard-2) restored from backup with same ID + case study).
- 2026-12-16: Admin "Forgot password" (emailed single-use 30-min reset link to owner via managed email, /admin/reset page); password changes revoke other sessions; admin password reset (see test_credentials.md).
- 2026-12-17: Hostinger migration package. /app/node-backend (server.js = Express port of all 46 FastAPI routes, same JSON; media on disk MEDIA_DIR with same key layout; SMTP via Hostinger mailbox; server-side private/draft media protection; chunked uploads; auto-import IMPORT_DATA_FILE; /api/admin/storage-check). Browser-side previews/posters/flipbook pages (frontend/src/admin/prepare.js, pdfjs-dist 3.11) enabled only when GET /api/ returns client_processing. Packaging: node-backend/scripts/package.sh → /root/np-deploy/out (app ZIP, PRIVATE data ZIP, 4 media ZIPs), downloadable in Admin → Settings → Security (Python /api/admin/migration/files, admin-only). Backups: /root/np-backup (mongodump + all 217 media files). Tests: backend/tests/test_node_parity.py (identical JSON, 133 files byte-identical), test_node_backend.py (72/72 on clean install). Docs: node-backend/HOSTINGER-SETUP.md.

## Backlog
- P0: Private/draft media served without access check; locked project metadata in public response; PDF download restriction on original route.
- P1: Session revocation, password recovery, CORS tightening; preview unsaved edits without affecting the live page; edit-conflict detection; unsaved-changes warning.
- P2: Drag-reorder for palette; immersive mode restore; category links when custom category label is set; résumé upload.
