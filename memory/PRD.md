# Nithish Prodduturi — Portfolio (PRD)

## Original problem statement (summary of the owner's words)
Production-ready, award-worthy interactive portfolio for Nithish Prodduturi, multidisciplinary visual designer & video editor, Hyderabad. "From pixels to public spaces" editorial direction (ivory / near-black / orange). Real work only (Wix import + supplied assets), secure single-owner admin, persistent media, PDF flipbooks, contact enquiries with real email alerts.

Latest refinement brief: refine, don't rebuild. Remove Recruiter page (/recruiter → /about). Project-free homepage with refined type. Work page gallery-first with six primary groups (All, Branding, Advertising, Motion & Video, DOOH & 3D, Print & Packaging, Digital & Illustration), keep Grid/Index/Immersive. Better project pages, DOOH/3D, flipbook, video, About, six-service Services, Contact with conditional fields, admin upgrades. Fonts: Space Grotesk / Manrope / Instrument Serif Italic. No fake work, testimonials, showreel or 360 mockups.

## Architecture
React (CRA) + FastAPI + MongoDB. Emergent Object Storage (media), Emergent managed email (enquiry alerts). Single-owner email+password admin (JWT cookie). PDFs rendered server-side to page images (PyMuPDF) → page-flip reader.

## Implemented
- Initial build: public site, admin (projects, media, enquiries, settings), Wix import (21), supplied assets import, flipbooks, video player, compare slider.
- 2026: Refinement pass — Recruiter removed + redirect; nav renumbered; homepage typography/roles line; Work page rewritten (compact header, group filters + sub-chips, balanced masonry, no marquee/Surprise Me); project page (deliverables, screens/fullscreen templates, prev/next within category); About (no marquee, competencies); Services (six groups, related thumbnails, ?service= preselect); Contact (new heading, job-specific fields); flipbook pinch zoom + softer flip; admin "Needs details" filter, deliverables field, table alignment fix.
- Post-review fixes: sign-out returns to login; fast enquiries now get a clear message instead of silent drop; video controls always visible on touch; flipbook polling retries + fallback to standard PDF view.

## Backlog
- P0: Private/draft media originals served without access check; PDF download restriction not enforced on original route; hidden blocks/locked project metadata in public responses.
- P1: Session revocation on logout/password change; admin password recovery; CORS tightening; rate-limit IP source.
- P2: Edit-conflict detection in editor; slideshow placeholder for unrendered pages; per-page share images; résumé upload (currently none set).
