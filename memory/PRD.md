# PRD — Nithish Prodduturi Portfolio

## Original problem statement
Create an extraordinary, award-worthy interactive designer portfolio for Nithish Prodduturi (Multidisciplinary Visual Designer — graphic, motion, video editing, advertising; Hyderabad; ~5 yrs; Graphic Designer at Dynapix; BA). Concept "FROM PIXELS TO PUBLIC SPACES". Pages: / (typography-only hero, no projects), /work, /work/[category], /project/[slug], /about, /services, /recruiter, /contact, /admin/* (login, dashboard, projects, media, enquiries, settings), custom 404. Automatic PDF flipbooks (PDF.js/StPageFlip-class), DOOH/anamorphic showcases, motion library, before/after, modular case studies, full admin with bulk upload, media library, persistent storage, enquiries with email alerts, SEO, accessibility, responsive. Import public artwork from https://nithishprodduturi.wixsite.com/my-site/portfolio. Design system: ivory #F5F4F0, carbon #101010, orange #FF4D00, Space Grotesk / Manrope / Instrument Serif / IBM Plex Mono. (Full brief in first chat message.)

## User choices
- Admin sign-in: chose both "Emergent managed sign-in" and "Single admin password" → implemented single admin password (env-seeded, bcrypt, httpOnly JWT cookie).
- Enquiry email alerts: yes (Emergent managed email → Nithishprodduturi@gmail.com).
- Wix import: yes; user will add more later.

## Architecture
- FastAPI (`server.py`, `media_proc.py`, `storage.py`, `emailer.py`, `email_guard.py`, `seed_data.py`, `import_wix.py`) + MongoDB + Emergent Object Storage (all originals + WebP previews/thumbs + PDF page renders).
- PDFs: server-side PyMuPDF validation, page count/dimensions/orientation, cover, per-page md/hd WebP renders (background task); client flipbook via `page-flip` (StPageFlip) with progressive load/unload of nearby pages.
- Video: ffmpeg (imageio-ffmpeg) for dimensions/duration/poster.
- React (CRA) + Tailwind + framer-motion + Lenis; lazy routes; custom cursor (desktop only), curtain/expand transitions.

## Implemented (2026-12-16)
- Kinetic homepage (masked letter reveal, variable-weight cursor response, 3D tilt, interactive period → orange curtain transition to /work), availability, live HYD time, copy email.
- Work: category directory with floating previews (mobile inline thumbs), marquee, Grid/Index/Immersive modes, search + category/sub/client/year/software filters, sorting, Surprise me, URL-preserved filters, remembered view mode, scroll restore.
- Category presentations: logos (bg/mono toggles), posters/social exhibition + lightbox zoom/pan, publications library + reader modal, screens/cinema/motion (resolution labels, hover video).
- Project pages: modular blocks (heading, text, image, gallery, carousel, video, PDF, compare, palette w/ copy, typography, views/mockup switcher with screen/billboard/phone frames, process stages, timeline, divider, spacer), case sections, cinema template, password-protected projects, share/copy link, prev/next, related, progress bar, CreativeWork JSON-LD.
- Reader: flipbook / slideshow / standard PDF / single; spreads desktop, single page mobile, thumbnails, jump, first/last, keyboard, swipe, zoom (hd), fullscreen, optional sound, configurable download.
- About, Services (accordion directory), Recruiter (curated 10), Contact (validation, honeypot, timing + rate-limit spam protection, stored before email).
- Admin: overview stats, projects (bulk publish/unpublish/trash/restore/category/recruiter, duplicate, drag reorder, preview drafts), block editor (drag/duplicate/hide/remove), bulk upload (files/folder, progress, retry, duplicate detection, individual vs grouped), media library (folders, search, filters, rename, alt, replace, download original, associations, soft delete), enquiries inbox, settings (profile, homepage, about, recruiter, categories CRUD/reorder/merge/hide/subcategory/cover/presentation, services, brand/SEO/nav/accent/favicon/logo, notifications, password change, JSON backup).
- 21 Wix artworks imported & published.

## Update (2026-12-16) — client works + upgrades
- Imported via `backend/import_assets.py` (published): AWH Clinics Event Invitation (Posters, Invitations), Mark Elevate Logo (Logo, Brand Identity), Junun Film Poster (Posters), DataSwitch Puthandu Vazthukal (Social), Amazon Product Images (5 Parve images, one project, UI & Digital Design), Moms Mix Packaging (PDF flipbook, Packaging only), 4 brochures as flipbooks in Brochures & Catalogues (Hospital Case Study, Newsletter 2025, Evolve Print Brochure, YFI LCO Pamphlet), Vedmantra Visiting Card (PDF, Print Design), 6 videos in Motion Graphics (Dynapix Web Video, Octopus, Sleep Reel, Spider, Video 3781, Stop Motion).
- Pixel-assembly intro for the hero name (once per session), category chips with counts, keyboard shortcuts (G/I/M, /, R), row-ordered masonry with numbering + category, hover-play video cards with Motion badge, PDF render auto-resume after restarts, video sizing fix for vertical videos, descender clipping fix.

## Backlog
- P1: per-page Open Graph images need SSR/prerender (SPA serves one static OG image); Emergent-managed sign-in as an extra login option; media hard-delete from storage (API has no delete).
- P2: analytics charts over time; brand-identity case-study presets; PDF text search.

## Next tasks
- User to upload resume, portrait, socials, more projects/PDFs/videos.
