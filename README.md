# Portfolio (v2) — GitHub Pages + Serverless Admin

**Stage 6 (current):** Cloudflare Worker — login, validate, publish to GitHub API.

**Stage 5:** Editable draft, contact overrides, save/approve.

**Stage 4:** Resume PDF upload + PDF.js text extraction + browser parser (admin dashboard).

**Stage 3:** Private admin login UI + dashboard shell (auth via Cloudflare Worker in Stage 6).

**Stage 2:** Public site loads `data/portfolio-data.json` via `fetch()` with cache busting.

## Preview locally

`fetch()` does not work when opening `index.html` directly (`file://`). Use a local server:

```powershell
cd my-portfolio-v2
python -m http.server 8080
```

Open http://127.0.0.1:8080/

## Test with sample data (optional)

Copy the example file over the live data file (replace with your real data before publishing):

```powershell
copy data\portfolio-data.example.json data\portfolio-data.json
```

Refresh the browser. Change `publishedAt` when you publish so visitors fetch fresh JSON and resume PDF.

## GitHub Pages paths

- **User/org site** (`username.github.io`): leave `<meta name="site-base" content="">` empty.
- **Project site** (`username.github.io/repo-name/`): usually no change needed — URLs resolve from the current page.
- If JSON fails to load on Pages, set: `<meta name="site-base" content="/repo-name/">`

## Cache handling

| Mechanism | Purpose |
|-----------|---------|
| `fetch(..., { cache: 'no-store' })` | Avoid stale JSON in browser cache |
| `?cb=<timestamp>` on JSON URL | New request each visit |
| `publishedAt` in JSON | Worker sets on publish; appended to resume PDF as `?v=` |

## Admin (Stage 3)

Admin pages are static files on GitHub Pages (same repo). **Security is not secrecy of the URL** — login is enforced by the Worker API with HttpOnly cookies.

| URL (local) | Purpose |
|-------------|---------|
| http://127.0.0.1:8080/admin/login.html | Login |
| http://127.0.0.1:8080/admin/dashboard.html | Dashboard |

1. Set `apiBase` in `js/admin-config.js` to your Worker URL (see **Cloudflare Worker** below).
2. Worker endpoints:

| Method | Path | Purpose |
|--------|------|---------|
| POST | `/api/login` | Body `{ "password": "..." }` → session cookie |
| GET | `/api/me` | Session check |
| POST | `/api/logout` | End session |
| POST | `/api/publish` | Multipart JSON + PDF → GitHub commit |

No passwords or GitHub tokens are stored in `localStorage` or committed to the repo.

## Resume extraction (Stage 4)

1. Open http://127.0.0.1:8080/admin/dashboard.html (local server required).
2. Choose a **text-based** resume PDF (not a scanned image).
3. Click **Upload & extract** — PDF.js runs entirely in your browser; nothing is uploaded to a server yet.
4. Review the JSON preview and use **Show raw PDF text** if parsing looks wrong.
5. Draft JSON is saved in `sessionStorage`; the PDF is stored in **IndexedDB** so refresh does not lose the file.

## Review & approve (Stage 5)

1. After extraction, edit the JSON and/or use **Email / LinkedIn / GitHub** overrides.
2. **Apply contact to JSON** merges the three contact fields into the draft.
3. **Save draft** stores changes locally (`extracted` → `edited`).
4. **Approve draft** marks the draft `approved` (requires the PDF still in IndexedDB). This does **not** publish to GitHub.
5. **Clear draft** removes JSON + PDF from browser storage.

**Approve & publish** (after login + approved draft) sends files to the Worker → GitHub.

**Limits:** `maxUploadMb` in `js/admin-config.js` (default 5). Image-only PDFs need OCR and are not supported.

**CDN:** PDF.js loads from cdnjs (requires internet while extracting).

## Cloudflare Worker (Stage 6)

See [`cloudflare-worker/README.md`](cloudflare-worker/README.md) for secrets, deploy, and `ALLOWED_ORIGIN`.

Local: `npm run dev` in `cloudflare-worker/` → `apiBase: "http://127.0.0.1:8787"` plus static site on port 8080.

## Files (Stage 2–6)

| File | Role |
|------|------|
| `js/script.js` | Loads JSON, nav, error banner |
| `js/portfolio.js` | Renders all sections |
| `admin/login.html`, `admin/dashboard.html` | Admin UI |
| `js/admin.js`, `js/admin-dashboard.js` | API client + dashboard |
| `js/admin-config.js` | Worker URL (public, no secrets) |
| `js/resume-parser.js` | Text → portfolio JSON |
| `js/admin-resume.js` | PDF.js upload & extract UI |
| `js/draft-store.js` | Draft JSON + PDF persistence |
| `js/admin-draft.js` | Edit, save, approve draft |
| `js/admin-publish.js` | Publish to Worker → GitHub |
| `cloudflare-worker/` | Publisher Worker + Wrangler config |
| `data/portfolio-data.json` | Live content (committed to GitHub) |
| `data/portfolio-data.example.json` | Shape reference only |

## Roadmap

| Stage | Scope |
|-------|--------|
| 1 | HTML + CSS ✓ |
| 2 | JSON + `fetch` ✓ |
| 3 | Admin login UI ✓ |
| 4 | PDF.js + parse ✓ |
| 5 | Editable preview + approve ✓ |
| 6 | Cloudflare Worker ✓ |
| 7 | GitHub API + Actions |
| 8 | End-to-end deploy test |

Flask v1: `../my-portfolio/`