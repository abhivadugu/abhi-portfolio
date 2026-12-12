# Portfolio Publisher (Cloudflare Worker)

Secure admin API: session login, PDF + JSON validation, GitHub Contents API publish.

## Endpoints

| Method | Path | Auth | Purpose |
|--------|------|------|---------|
| GET | `/api/health` | No | Health check |
| POST | `/api/login` | No | Admin login → HttpOnly cookie |
| GET | `/api/me` | Cookie | Session check |
| POST | `/api/logout` | Cookie | Logout |
| POST | `/api/publish` | Cookie | Multipart: `portfolio` (JSON string), `resume` (PDF) |

## Prerequisites

- [Cloudflare](https://dash.cloudflare.com/) account (Workers free tier may apply limits)
- GitHub repo with your portfolio site at repo root (`data/`, `assets/resume/`, etc.)
- [Fine-grained PAT](https://github.com/settings/tokens) or classic token with **Contents: Read and write** on that repo

## Password hash (recommended)

```bash
node -e "const c=require('crypto'); console.log(c.createHash('sha256').update('YOUR_STRONG_PASSWORD').digest('hex'))"
```

Store the hex output as Worker secret `ADMIN_PASSWORD_HASH` (do not commit).

## Local development

```bash
cd cloudflare-worker
npm install
copy .dev.vars.example .dev.vars
# Edit .dev.vars — never commit .dev.vars
npm run dev
```

Worker runs at http://127.0.0.1:8787

In site `js/admin-config.js`:

```javascript
window.PortfolioAdminConfig = {
  apiBase: "http://127.0.0.1:8787",
  maxUploadMb: 5,
};
```

Run portfolio static server on port 8080, open admin, log in, publish.

**Note:** `Secure` cookies on `127.0.0.1` — browsers treat localhost as secure. Use HTTPS in production.

## Deploy

```bash
npm run deploy
```

Set production secrets:

```bash
wrangler secret put SESSION_SECRET
wrangler secret put ADMIN_PASSWORD_HASH
wrangler secret put GITHUB_TOKEN
wrangler secret put GITHUB_OWNER
wrangler secret put GITHUB_REPO
wrangler secret put ALLOWED_ORIGIN
```

`ALLOWED_ORIGIN` must match your GitHub Pages URL exactly, e.g.:

`https://yourusername.github.io` (user site) or  
`https://yourusername.github.io/your-repo` (project site)

Multiple dev/prod origins: comma-separated (no spaces required, but trimmed).

Update `js/admin-config.js` `apiBase` to `https://portfolio-publisher.<subdomain>.workers.dev`.

## Publish behaviour

1. Backs up current `assets/resume/resume.pdf` to `backups/resumes/<timestamp>-resume.pdf` when a file exists.
2. Commits `data/portfolio-data.json` with new `publishedAt` (ISO UTC).
3. Commits `assets/resume/resume.pdf`.
4. GitHub Pages rebuilds from the new commit (Stage 7 adds Actions workflow if needed).

## Costs / limits

- Cloudflare Workers: free tier has daily request limits; see [Cloudflare pricing](https://www.cloudflare.com/plans/).
- GitHub API rate limits apply (authenticated: thousands/hour typically).
- Worker request body size limits depend on your plan.

## Security

- No GitHub token in the browser or public repo — only Worker secrets.
- CORS allows only `ALLOWED_ORIGIN` with credentials.
- Basic per-IP rate limiting (per isolate; not global across all edge nodes).